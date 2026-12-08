/**
 * 본조 2차 — 시트·regex로 후보를 잡은 뒤, 형태소로 **용언이 확인된 것만** 남긴다.
 * 1차 찾기는 그대로. 분석 실패·토큰 없음은 버린다(fail-closed).
 */

import {
  bonBojoDisplayLabelForItem,
  bonBojoItemIdForTail,
  bonBojoListItem,
} from './bonBojoRules.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { isJosaTag } from './kiwiMorph/tokens.js';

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
 * 매치가 들어 있는 어절. 줄바꿈으로 끊기면 앞 줄 조각을 붙인다.
 * @param {string} pageText
 * @param {{ index?: number, matchedText?: string }} inst
 */
export function auxiliaryAnalysisSurface(pageText, inst) {
  const matched = String(inst?.matchedText ?? '');
  const text = String(pageText ?? '');
  const start = Number(inst?.index);
  if (!text || !matched || !Number.isFinite(start) || start < 0) return matched;
  const end0 = start + matched.length;
  if (text.slice(start, end0) !== matched) return matched;

  let end = end0;
  while (end < text.length && !SURFACE_GAP.test(text[end])) end += 1;

  let left = start;
  while (left > 0 && !SURFACE_GAP.test(text[left - 1])) left -= 1;

  let prev = '';
  if (left > 0 && (text[left - 1] === '\n' || text[left - 1] === '\r')) {
    let nl = left - 1;
    if (text[nl] === '\n' && nl > 0 && text[nl - 1] === '\r') nl -= 1;
    let from = nl;
    while (from > 0 && !SURFACE_GAP.test(text[from - 1])) from -= 1;
    if (from < nl) prev = text.slice(from, nl);
  }
  return prev + text.slice(left, end);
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
 * 본조 후보 matchedText 수집 — prefetch용.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @returns {string[]}
 */
export function collectAuxiliaryMorphSurfaces(groups) {
  /** @type {string[]} */
  const out = [];
  for (const group of groups ?? []) {
    if (group?.patternKind !== 'auxiliary-verb') continue;
    for (const inst of group.instances ?? []) {
      const matched = String(inst?.matchedText ?? '').trim();
      if (matched) out.push(matched);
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
  const texts = collectAuxiliaryMorphSurfaces(groups);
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

export function pruneAuxiliaryFalseMorph(groups, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  const pageByNum = new Map(
    (opts.pageTexts ?? []).map((page) => [page?.pageNum, String(page?.text ?? '')]),
  );
  /** @type {{ laterLemma: string, inst: object }[]} */
  const pending = [];
  const next = (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    const lemma = auxiliaryLemmaFromGroup(group);
    const instances = (group.instances ?? []).filter((inst) => {
      const matched = String(inst?.matchedText ?? '');
      if (!matched) return false;
      const surface = auxiliaryAnalysisSurface(pageByNum.get(inst?.pageNum) ?? '', inst);
      const analyzed = analyze(surface || matched, opts);
      if (isConfirmedAuxiliaryMorph(analyzed, lemma, surface || matched) === true) {
        return true;
      }
      const laterLemma = laterAuxLemmaAfterGlued(analyzed?.tokens ?? [], lemma);
      if (
        laterLemma &&
        isConfirmedAuxiliaryMorph(analyzed, laterLemma, surface || matched) === true
      ) {
        pending.push({ laterLemma, inst });
      }
      return false;
    });
    return { ...group, instances };
  });

  /** @type {typeof next} */
  const out = [...next];
  for (const { laterLemma, inst } of pending) {
    let group = out.find(
      (row) =>
        row?.patternKind === 'auxiliary-verb' &&
        auxiliaryLemmaFromGroup(row) === laterLemma,
    );
    if (!group) {
      const itemId = bonBojoItemIdForTail(laterLemma);
      if (!itemId) continue;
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
