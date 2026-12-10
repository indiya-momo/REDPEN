/**
 * 본조 2차 — 시트·regex로 후보를 잡은 뒤, 형태소로 **용언이 확인된 것만** 남긴다.
 * 1차 찾기는 그대로. 분석이 있으면 용언이 아닌 것만 버린다.
 * 분석이 없으면 1차를 유지한다(없으면 ④가 통째로 0이 된다).
 */

import {
  bonBojoDisplayLabelForItem,
  bonBojoItemIdForTail,
  bonBojoListItem,
} from './bonBojoRules.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { isJosaTag } from './kiwiMorph/tokens.js';
import { isAuxiliaryFragmentMatch } from './auxiliaryVerbPattern.js';
import {
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';
import { isSpaceRequiredCompoundLemma } from './stdictVerbForms.js';

const HANGUL_SYLLABLE = /[\uAC00-\uD7A3]/;
const SPACE_NOT_BREAK = /[ \t\u00A0\u3000]/;
const STDICT_VERB_POS = new Set(['동사', '형용사', '보조 동사', '보조 형용사']);

/** @param {string | undefined} tag */
function tagBase(tag) {
  return String(tag ?? '').split('-')[0];
}

/** @param {string | undefined} tag */
function isNounTag(tag) {
  const base = tagBase(tag);
  return base === 'NNG' || base === 'NNP' || base === 'NNB';
}

/**
 * 본용언·보조용언 — 보조 결합 후보로 인정.
 * VA만(어두운)·VCP만(아들인)은 제외. VA/VCP 앞에 있어도 VV/VX/XSV가 있으면 통과.
 */
function isAuxiliaryPredicateTag(tag) {
  const base = tagBase(tag);
  return base === 'VV' || base === 'VX' || base === 'XSV';
}

/**
 * @param {{ bonBojoItemId?: string, label?: string, groupDisplayLabel?: string } | null | undefined} group
 */
export function isDeuldaAuxiliaryGroup(group) {
  if (group?.bonBojoItemId === 'verb-delda') return true;
  const label = `${group?.groupDisplayLabel ?? ''} ${group?.label ?? ''}`;
  return /\+\s*들다/.test(label);
}

/**
 * 행의 보조용언 기본형. 시트 label(가·들·버리·보…).
 * @param {{ bonBojoItemId?: string } | null | undefined} group
 */
export function auxiliaryLemmaFromGroup(group) {
  if (group?.auxSplitLongCompound) return '';
  const id = String(group?.bonBojoItemId ?? '').trim();
  if (!id) return '';
  return String(bonBojoListItem(id)?.primaryTail ?? '').trim();
}

/**
 * @param {{ position?: number, length?: number } | null | undefined} token
 */
function hasCharPos(token) {
  const pos = Number(token?.position);
  const len = Number(token?.length);
  return Number.isFinite(pos) && Number.isFinite(len) && len > 0;
}

/**
 * 기본형 토큰 뒤에, 같은 어절 안에서 또 용언이 시작하면 더 긴 말이다(가진 → 가+지).
 * 공백 다음 어절의 용언(가 버렸다, 가지 않는다)은 여기 넣지 않는다.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} headIdx
 */
function laterVerbInSameEojeol(tokens, headIdx) {
  const head = tokens[headIdx];
  if (!hasCharPos(head)) return false;
  let cursor = Number(head.position) + Number(head.length);
  for (let i = headIdx + 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!hasCharPos(token)) continue;
    const pos = Number(token.position);
    if (pos > cursor) return false;
    if (isAuxiliaryPredicateTag(token.tag)) return true;
    cursor = Math.max(cursor, pos + Number(token.length));
  }
  return false;
}

const AEO_ENDING = new Set(['아', '어', '여']);
const SURFACE_GAP = /[\s\u00A0\u200B\uFEFF]/u;

/**
 * 아·어·여 연결어미 바로 다음 토큰이 그 기본형(VV·VX·XSV)인가.
 * 같은 어절에 용언이 더 있으면 기본형이 아니다(가진 → 가+지).
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} lemma
 */
function aeoLinkedLemma(tokens, lemma) {
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const token = tokens[i];
    if (tagBase(token?.tag) !== 'EC') continue;
    if (!AEO_ENDING.has(String(token?.str ?? ''))) continue;
    const next = tokens[i + 1];
    if (!isAuxiliaryPredicateTag(next?.tag)) continue;
    if (String(next?.str ?? '') !== lemma) continue;
    if (laterVerbInSameEojeol(tokens, i + 1)) continue;
    return true;
  }
  return false;
}

/**
 * @param {string | undefined} surface
 * @param {{ str?: string, position?: number, length?: number }[]} tokens
 */
function surfaceHasSpace(surface, tokens) {
  if (surface != null && surface !== '') return SURFACE_GAP.test(String(surface));
  let prevEnd = null;
  let sawPos = false;
  for (const token of tokens) {
    if (!hasCharPos(token)) continue;
    sawPos = true;
    const pos = Number(token.position);
    if (prevEnd != null && pos > prevEnd) return true;
    prevEnd = Math.max(prevEnd ?? 0, pos + Number(token.length));
  }
  if (sawPos) return false;
  return tokens.some((token) => SURFACE_GAP.test(String(token?.str ?? '')));
}

/**
 * 붙임 기본형 토큰 바로 뒤에 다른 보조용언(EC + VX)이 이어지는 위치.
 * 「돌아가보자」의 가 뒤 어/EC+보/VX.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {number} index
 */
function linkedAuxIndexAfter(tokens, index) {
  const ec = tokens[index + 1];
  const vx = tokens[index + 2];
  if (tagBase(ec?.tag) !== 'EC') return -1;
  if (tagBase(vx?.tag) !== 'VX') return -1;
  return index + 2;
}

/**
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 * @param {number} index
 */
function tokenEndsWithLemma(tokens, lemma, index) {
  const token = tokens[index];
  const base = tagBase(token?.tag);
  if (base !== 'VV' && base !== 'VX') return false;
  const str = String(token?.str ?? '');
  return Boolean(str) && str.endsWith(lemma);
}

/**
 * 공백 없는 붙임에서, 기본형으로 끝나는 VV·VX.
 * 그 뒤에 EC+VX가 더 있으면 앞쪽 행이 아니다.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 */
function gluedLemmaToken(tokens, lemma) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (!tokenEndsWithLemma(tokens, lemma, i)) continue;
    if (linkedAuxIndexAfter(tokens, i) >= 0) continue;
    return true;
  }
  return false;
}

/**
 * (나)로 맞을 뻔한 앞쪽 행 뒤에 붙은 보조용언 기본형.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 */
function laterAuxLemmaAfterGlued(tokens, lemma) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (!tokenEndsWithLemma(tokens, lemma, i)) continue;
    const vx = linkedAuxIndexAfter(tokens, i);
    if (vx < 0) continue;
    return String(tokens[vx]?.str ?? '').trim();
  }
  return '';
}

/**
 * 뒤쪽 행으로 옮길 때 맞출 형태소 VV·VX 기본형.
 * 연결 EC가 앞 기본형과 글자 위치가 겹치면(가진→가+어+지) 앞·뒤를 이은 말(가지).
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} laterLemma
 */
function morphAuxiliaryLemmaForRemap(tokens, laterLemma) {
  const stem = String(laterLemma ?? '').trim();
  if (!stem) return '';
  for (let h = 0; h < tokens.length; h += 1) {
    const laterIdx = linkedAuxIndexAfter(tokens, h);
    if (laterIdx < 0) continue;
    if (String(tokens[laterIdx]?.str ?? '') !== stem) continue;
    const head = tokens[h];
    const ec = tokens[h + 1];
    // EC가 앞 기본형과 같은 글자 위치에서 시작하면(가진→가+어+지) 이어 붙인다.
    // 돌아가보자처럼 EC가 앞 말 안쪽에만 겹치는 경우는 뒤 기본형 그대로.
    if (
      hasCharPos(head) &&
      hasCharPos(ec) &&
      Number(ec.position) <= Number(head.position)
    ) {
      return `${String(head.str ?? '')}${stem}`;
    }
    return stem;
  }
  return stem;
}

/**
 * 다시 정한 본조 항목 기본형이 형태소 VV·VX 기본형과 같은지.
 * @param {string | undefined} itemId
 * @param {string} morphLemma
 */
function remappedItemMatchesMorphLemma(itemId, morphLemma) {
  const stem = String(morphLemma ?? '').trim();
  if (!stem || !itemId) return false;
  const item = bonBojoListItem(itemId);
  if (!item) return false;
  if (String(item.primaryTail ?? '').trim() === stem) return true;
  return (item.variantTails ?? []).some((t) => String(t ?? '').trim() === stem);
}

/**
 * 위치 없는 대역 분석. 실 Kiwi(위치 있음)에는 쓰지 않는다.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} lemma
 */
function positionlessLemma(tokens, lemma) {
  if (tokens.some((token) => hasCharPos(token))) return false;
  const preds = tokens.filter((token) => isAuxiliaryPredicateTag(token?.tag));
  if (preds.length === 1 && String(preds[0]?.str ?? '').includes(lemma)) return true;
  return preds.some((token) => {
    const str = String(token?.str ?? '');
    return str === lemma || str.startsWith(lemma) || str.endsWith(lemma);
  });
}

/**
 * (가) 아·어·여 바로 다음이 그 기본형(VV·VX·XSV)이거나
 * (나) 공백 없는 붙임이고 그 기본형으로 끝나는 VV·VX가 있으면 인정.
 * 기본형이 없으면 품사만 본다. 둘 다 아니면 제외.
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} [lemma]
 * @param {string} [surface]
 * @returns {boolean | null} true=인정, false=비용언, null=판단 불가
 */
export function isConfirmedAuxiliaryMorph(analyzed, lemma, surface) {
  if (!analyzed) return null;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length) return null;
  const stem = String(lemma ?? '').trim();
  if (!stem) return tokens.some((t) => isAuxiliaryPredicateTag(t.tag));
  if (aeoLinkedLemma(tokens, stem)) return true;
  if (!surfaceHasSpace(surface, tokens) && gluedLemmaToken(tokens, stem)) return true;
  if (positionlessLemma(tokens, stem)) return true;
  return false;
}

/**
 * `start` 바로 앞이 줄바꿈이고 그 앞이 한글 어절이면 `{ prevStart, prev }` 반환.
 * 공백이 끼어 있거나 앞 어절 끝이 한글이 아니면 null.
 * @param {string} text
 * @param {number} start
 * @returns {{ prevStart: number, prev: string } | null}
 */
export function prevLineHangulWordBefore(text, start) {
  if (!text || start <= 0 || start > text.length) return null;
  if (text[start - 1] !== '\n' && text[start - 1] !== '\r') return null;
  let i = start - 1;
  while (i >= 0 && (text[i] === '\n' || text[i] === '\r')) i -= 1;
  if (i < 0 || !HANGUL_SYLLABLE.test(text[i])) return null;
  if (SPACE_NOT_BREAK.test(text.slice(i + 1, start))) return null;
  let j = i;
  while (j >= 0 && HANGUL_SYLLABLE.test(text[j])) j -= 1;
  const prevStart = j + 1;
  if (prevStart > i) return null;
  return { prevStart, prev: text.slice(prevStart, i + 1) };
}

/** @param {string} lemma */
function isRegisteredStdictVerbLemma(lemma) {
  const q = String(lemma ?? '').trim();
  if (!q) return false;
  if (isSpaceRequiredCompoundLemma(q)) return true;
  if (stdictPosIndexBareKeyCount() > 0) {
    return lookupStdictPosHits(q).some((h) => STDICT_VERB_POS.has(h.pos));
  }
  // 사전 색인이 로드되지 않은 단위 테스트에서는 Kiwi 용언 경계 판정을 그대로 쓴다.
  return true;
}

/** @param {string | undefined} tag */
function isVerbOrAdjTag(tag) {
  const base = tagBase(tag);
  return (
    base === 'VV' ||
    base === 'VA' ||
    base === 'VX' ||
    base === 'XSV' ||
    base === 'XSA'
  );
}

/**
 * 앞줄 한글 어절 `prev`와 다음 줄 `surface`를 이어 분석했을 때,
 * 줄바꿈 경계(`prev.length`)를 가로질러 표준국어대사전 등재 용언이 되는지 판별한다.
 * - 용언 어간 토큰이 경계를 가로지름(가르+쳐준 → 가르치다, 얼+어붙어버렸다 → 얼어붙다)
 * - 경계 직전 용언 어간 + 경계 직후 EC(만들+어낸 → 만들다)
 * - 경계 직전 체언·어근(NNG/XR) + 경계 직후 XSV/XSA(참여+하는 → 참여하다)
 * @param {string} prev
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 */
export function shouldJoinPrevLineByMorph(prev, analyzed) {
  const boundary = String(prev ?? '').length;
  if (boundary <= 0) return false;
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return false;

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!hasCharPos(t)) continue;
    const pos = Number(t.position);
    const end = pos + Number(t.length);
    const base = tagBase(t.tag);

    // 1) 용언/형용사 토큰이 줄바꿈 경계를 가로지름
    if (isVerbOrAdjTag(t.tag) && pos < boundary && end > boundary) {
      if (isRegisteredStdictVerbLemma(`${String(t.str ?? '')}다`)) return true;
    }

    // 2) 경계 직전 용언 어간 + 경계 직후 연결어미(EC)
    if (isVerbOrAdjTag(t.tag) && end === boundary && i + 1 < tokens.length) {
      const next = tokens[i + 1];
      if (
        hasCharPos(next) &&
        Number(next.position) === boundary &&
        tagBase(next.tag) === 'EC'
      ) {
        if (isRegisteredStdictVerbLemma(`${String(t.str ?? '')}다`)) return true;
      }
    }

    // 3) 경계 직전 체언·어근 + 경계 직후 용언 파생 접미사(XSV/XSA)
    if (
      (base === 'NNG' || base === 'XR') &&
      end === boundary &&
      i + 1 < tokens.length
    ) {
      const next = tokens[i + 1];
      const nextBase = tagBase(next?.tag);
      if (
        hasCharPos(next) &&
        Number(next.position) === boundary &&
        (nextBase === 'XSV' || nextBase === 'XSA')
      ) {
        const lemma = `${String(t.str ?? '')}${String(next.str ?? '')}다`;
        if (isRegisteredStdictVerbLemma(lemma)) return true;
      }
    }
  }
  return false;
}

/**
 * 매치가 들어 있는 현재 줄 어절과, 줄바꿈 직전 한글 어절 정보를 뽑는다.
 * @param {string} pageText
 * @param {{ index?: number, matchedText?: string }} inst
 */
function lineWordContextForInst(pageText, inst) {
  const matched = String(inst?.matchedText ?? '');
  const text = String(pageText ?? '');
  const start = Number(inst?.index);
  if (!text || !matched || !Number.isFinite(start) || start < 0) {
    return { wordSurface: matched, prevInfo: null, nextSoftJoin: false };
  }
  const end0 = start + matched.length;
  if (text.slice(start, end0) !== matched) {
    return { wordSurface: matched, prevInfo: null, nextSoftJoin: false };
  }
  let end = end0;
  while (end < text.length && !SURFACE_GAP.test(text[end])) end += 1;
  // 끌어내⏎는 · 빌려주⏎는 — 다음 줄 어미 1음절만 이음(부풀어오르는⏎돌아 오접합 방지)
  let nextSoftJoin = false;
  if (end < text.length && /[\n\r]/.test(text[end])) {
    let j = end;
    while (j < text.length && /[\n\r]/.test(text[j])) j += 1;
    if (HANGUL_SYLLABLE.test(text[j] ?? '')) {
      const nextCh = text[j];
      // 관형·종결 등 짧은 어미. 돌아·해서 같은 다음 어절은 제외.
      if (/^[는은이가을를도만과와다가고며면]$/u.test(nextCh)) {
        end = j + 1;
        nextSoftJoin = true;
      }
    }
  }
  let left = start;
  while (left > 0 && !SURFACE_GAP.test(text[left - 1])) left -= 1;
  const wordSurface = text.slice(left, end).replace(/[\n\r]+/g, '');
  const prev =
    left === start ? prevLineHangulWordBefore(text, left) : null;
  // 붙임 조각은 기존처럼. 띄움·연결어미 조각(려 두라)은 앞줄 1~2음절 soft-wrap만.
  const prevInfo =
    prev &&
    (!/\s/.test(matched) ||
      isAuxiliaryFragmentMatch(matched) ||
      (prev.prev.length >= 1 && prev.prev.length <= 2))
      ? prev
      : null;
  return { wordSurface, prevInfo, nextSoftJoin };
}

/**
 * 매치가 들어 있는 어절. 줄바꿈으로 끊기면 앞 줄 조각을 붙인다.
 * @param {string} pageText
 * @param {{ index?: number, matchedText?: string }} inst
 */
export function auxiliaryAnalysisSurface(pageText, inst) {
  const { wordSurface, prevInfo } = lineWordContextForInst(pageText, inst);
  return prevInfo ? `${prevInfo.prev}${wordSurface}` : wordSurface;
}

/**
 * @deprecated 들다 전용 블랙리스트. 신규는 isConfirmedAuxiliaryMorph.
 * @param {string} matched
 * @param {{ tokens?: { str?: string, tag?: string }[], surface1to1?: boolean } | null | undefined} analyzed
 */
export function isFalseDeuldaAuxiliaryMorph(matched, analyzed) {
  if (!String(matched ?? '').trim()) return false;
  if (!analyzed || analyzed.surface1to1 !== true) return false;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length) return false;
  for (const t of tokens) {
    const str = String(t.str ?? '');
    const tag = String(t.tag ?? '');
    const base = tagBase(tag);
    if (str === '들' && (base === 'XSN' || tag.startsWith('XSN'))) return true;
    if (str === '아들' && isNounTag(tag)) return true;
    if (str === '딸' && isNounTag(tag)) return true;
    if (str === '아' && (isJosaTag(tag) || base === 'IC')) return true;
  }
  return false;
}

/**
 * 본조 2차가 보는 어절 — prefetch도 이 문자열만 보낸다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string }[]} [pageTexts]
 * @returns {string[]}
 */
export function collectAuxiliaryMorphSurfaces(groups, pageTexts = []) {
  const pageByNum = new Map(
    (pageTexts ?? []).map((page) => [page?.pageNum, String(page?.text ?? '')]),
  );
  /** @type {string[]} */
  const out = [];
  for (const group of groups ?? []) {
    if (group?.patternKind !== 'auxiliary-verb') continue;
    for (const inst of group.instances ?? []) {
      const matched = String(inst?.matchedText ?? '').trim();
      if (!matched) continue;
      const { wordSurface, prevInfo } = lineWordContextForInst(
        pageByNum.get(inst?.pageNum) ?? '',
        inst,
      );
      if (prevInfo) {
        out.push(`${prevInfo.prev}${wordSurface}`);
      }
      out.push(wordSurface || matched);
    }
  }
  return out;
}

/**
 * 본조 형태소 캐시 — 로컬 Kiwi → Kiwi 서버 → 바른 순.
 * 로컬이 ready여도 분석이 비면 바른으로 채운다(사전 자동검색과 동일).
 * 테스트가 `analyze`를 넘기면 생략.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{
 *   analyze?: typeof analyzeLine,
 *   morphPrefetchMaxMs?: number,
 *   prefetchKiwi?: Function,
 *   prefetchBareun?: Function,
 * }} [opts]
 */
export async function warmAuxiliaryMorphCache(groups, opts = {}) {
  if (typeof opts.analyze === 'function') return 0;
  const texts = collectAuxiliaryMorphSurfaces(groups, opts.pageTexts);
  if (!texts.length) return 0;
  return fillMorphRemoteCache(texts, opts);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ analyze?: typeof analyzeLine, kiwi?: unknown, pageTexts?: { pageNum?: number, text?: string }[] }} [opts]
 */
function hasNearbyAuxInstance(instances, inst) {
  const page = inst?.pageNum;
  const index = Number(inst?.index);
  const text = String(inst?.matchedText ?? '');
  return (instances ?? []).some((row) => {
    if (row?.pageNum !== page) return false;
    if (String(row?.matchedText ?? '') === text) return true;
    const at = Number(row?.index);
    return Number.isFinite(index) && Number.isFinite(at) && Math.abs(at - index) <= 4;
  });
}

function upgradeInstWithPrevLine(inst, prevInfo, opts = {}) {
  const matched = String(inst?.matchedText ?? '');
  const suggested = String(inst?.suggestedText ?? '');
  const nextMatched = `${prevInfo.prev}${matched}`;
  const nextSuggested =
    suggested && !suggested.startsWith(prevInfo.prev)
      ? `${prevInfo.prev}${suggested}`
      : suggested || nextMatched;
  const softWrapDisplay =
    opts.displaySoftWrap === true ||
    isAuxiliaryFragmentMatch(matched) ||
    (/\s/.test(matched) &&
      prevInfo.prev.length >= 1 &&
      prevInfo.prev.length <= 2);
  return {
    ...inst,
    index: prevInfo.prevStart,
    matchedText: nextMatched,
    suggestedText: nextSuggested,
    // 표시용 soft-wrap 이음 — dictSolid·합성어 head 가지치기는 원 조각 기준.
    ...(softWrapDisplay
      ? { auxSoftWrapDisplay: true, auxSoftWrapOrig: matched }
      : {}),
  };
}

export function pruneAuxiliaryFalseMorph(groups, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  const pageByNum = new Map(
    (opts.pageTexts ?? []).map((page) => [page?.pageNum, String(page?.text ?? '')]),
  );
  /** @type {{ laterLemma: string, inst: object, tokens: { str?: string, tag?: string, position?: number, length?: number }[] }[]} */
  const pending = [];
  const next = (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    const lemma = auxiliaryLemmaFromGroup(group);
    const instances = [];
    for (const inst of group.instances ?? []) {
      const matched = String(inst?.matchedText ?? '');
      if (!matched) continue;
      const pageText = pageByNum.get(inst?.pageNum) ?? '';
      const { wordSurface, prevInfo, nextSoftJoin } = lineWordContextForInst(
        pageText,
        inst,
      );

      let resolvedInst = inst;
      let surface = wordSurface || matched;
      let analyzed = null;
      if (
        nextSoftJoin &&
        wordSurface &&
        wordSurface !== matched &&
        !/\s/.test(matched)
      ) {
        resolvedInst = {
          ...inst,
          matchedText: wordSurface,
          suggestedText: wordSurface,
          auxSoftWrapDisplay: true,
          auxSoftWrapOrig: matched,
        };
        surface = wordSurface;
      }

      if (prevInfo) {
        const origSurface = wordSurface || matched;
        const joinedSurface = `${prevInfo.prev}${wordSurface}`;
        const displaySoftWrap =
          isAuxiliaryFragmentMatch(matched) ||
          (/\s/.test(matched) &&
            prevInfo.prev.length >= 1 &&
            prevInfo.prev.length <= 2);
        // soft-wrap 표시 이음: 원 조각이 보조면 이은 표기로 유지(이은 표면 재확인 금지).
        if (displaySoftWrap) {
          const analyzedOrig = analyze(origSurface, opts);
          if (
            analyzedOrig &&
            (analyzedOrig.tokens ?? []).length > 0 &&
            isConfirmedAuxiliaryMorph(analyzedOrig, lemma, origSurface) ===
              true
          ) {
            instances.push(
              upgradeInstWithPrevLine(inst, prevInfo, {
                displaySoftWrap: true,
              }),
            );
            continue;
          }
        }
        const analyzedJoined = analyze(joinedSurface, opts);
        if (analyzedJoined && (analyzedJoined.tokens ?? []).length > 0) {
          if (shouldJoinPrevLineByMorph(prevInfo.prev, analyzedJoined)) {
            resolvedInst = upgradeInstWithPrevLine(inst, prevInfo);
            surface = joinedSurface;
            analyzed = analyzedJoined;
          } else {
            analyzed = analyze(surface, opts);
          }
        } else {
          // 형태소 분석기가 없을 때는 1글자 연결어미 조각만 앞줄과 잇고 1차 유지
          if (isAuxiliaryFragmentMatch(matched)) {
            resolvedInst = upgradeInstWithPrevLine(inst, prevInfo);
          }
          instances.push(resolvedInst);
          continue;
        }
      } else {
        analyzed = analyze(surface, opts);
      }

      if (!analyzed || !(analyzed.tokens ?? []).length) {
        instances.push(resolvedInst);
        continue;
      }
      if (isConfirmedAuxiliaryMorph(analyzed, lemma, surface) === true) {
        instances.push(resolvedInst);
        continue;
      }
      const tokens = analyzed.tokens ?? [];
      const laterLemma = laterAuxLemmaAfterGlued(tokens, lemma);
      if (
        laterLemma &&
        isConfirmedAuxiliaryMorph(analyzed, laterLemma, surface) === true
      ) {
        pending.push({ laterLemma, inst: resolvedInst, tokens });
      }
    }
    return { ...group, instances };
  });

  /** @type {typeof next} */
  const out = [...next];
  for (const { laterLemma, inst, tokens } of pending) {
    const itemId = bonBojoItemIdForTail(laterLemma);
    if (!itemId) continue;
    const morphLemma = morphAuxiliaryLemmaForRemap(tokens, laterLemma);
    // 다시 정한 항목 기본형 ≠ 형태소 VV·VX 기본형이면 옮기지 않고 뺀다(나누어 가진→지다).
    if (!remappedItemMatchesMorphLemma(itemId, morphLemma)) continue;
    let group = out.find(
      (row) =>
        row?.patternKind === 'auxiliary-verb' &&
        auxiliaryLemmaFromGroup(row) === laterLemma,
    );
    if (!group) {
      const label = bonBojoDisplayLabelForItem(itemId) || laterLemma;
      group = {
        find: inst.find,
        replace: inst.replace ?? '',
        label,
        groupDisplayLabel: label,
        category: 'consistency',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: itemId,
        instances: [],
      };
      out.push(group);
    }
    if (hasNearbyAuxInstance(group.instances, inst)) continue;
    group.instances = [...(group.instances ?? []), inst];
  }
  return out;
}
