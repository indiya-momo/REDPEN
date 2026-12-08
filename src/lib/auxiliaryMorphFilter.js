/**
 * 본조 2차 — 시트·regex로 후보를 잡은 뒤, 형태소로 **용언이 확인된 것만** 남긴다.
 * 1차 찾기는 그대로. 분석 실패·토큰 없음은 버린다(fail-closed).
 */

import { bonBojoListItem } from './bonBojoRules.js';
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

/**
 * 앞말 연결어미(EC) 바로 다음 용언 토큰.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 */
function auxiliaryHeadAfterLink(tokens) {
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (tagBase(tokens[i]?.tag) !== 'EC') continue;
    const next = tokens[i + 1];
    if (isAuxiliaryPredicateTag(next?.tag)) return i + 1;
  }
  return -1;
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} lemma
 * @param {number} index
 */
function tokenIsLemma(tokens, lemma, index) {
  const token = tokens[index];
  if (!isAuxiliaryPredicateTag(token?.tag)) return false;
  const str = String(token?.str ?? '');
  if (!str) return false;
  const exact = str === lemma;
  const fused = str.length > lemma.length && str.endsWith(lemma);
  // 위치 없는 대역 분석은 어미가 붙은 표면(보다·가다)을 한 토큰으로 둔다.
  const surface = !hasCharPos(token) && str.startsWith(lemma);
  if (!exact && !fused && !surface) return false;
  if (exact && laterVerbInSameEojeol(tokens, index)) return false;
  return true;
}

/**
 * 기본형을 받으면, 연결어미 다음 토큰이 그 기본형(VV·VX·XSV)일 때만 인정.
 * 기본형이 없으면 품사만 본다.
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} [lemma]
 * @returns {boolean | null} true=인정, false=비용언, null=판단 불가
 */
export function isConfirmedAuxiliaryMorph(analyzed, lemma) {
  if (!analyzed) return null;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length) return null;
  const stem = String(lemma ?? '').trim();
  if (!stem) return tokens.some((t) => isAuxiliaryPredicateTag(t.tag));

  const linked = auxiliaryHeadAfterLink(tokens);
  if (linked >= 0) return tokenIsLemma(tokens, stem, linked);

  for (let i = 0; i < tokens.length; i += 1) {
    if (tokenIsLemma(tokens, stem, i)) return true;
  }
  const whole = tokens.filter((t) => isAuxiliaryPredicateTag(t.tag));
  if (
    whole.length === 1 &&
    !hasCharPos(whole[0]) &&
    String(whole[0]?.str ?? '').includes(stem)
  ) {
    return true;
  }
  return false;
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
 * @param {{ analyze?: typeof analyzeLine, kiwi?: unknown }} [opts]
 */
export function pruneAuxiliaryFalseMorph(groups, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  return (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    const instances = (group.instances ?? []).filter((inst) => {
      const matched = String(inst?.matchedText ?? '');
      if (!matched) return false;
      const analyzed = analyze(matched, opts);
      const lemma = auxiliaryLemmaFromGroup(group);
      return isConfirmedAuxiliaryMorph(analyzed, lemma) === true;
    });
    return { ...group, instances };
  });
}
