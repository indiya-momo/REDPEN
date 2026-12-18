/**
 * 주의 키위 2차 — 1차 글자 후보 뒤, 품사·앞 토큰으로 남긴다.
 * kiwi-bakke: 밖에/JX (밖+에 는 버림)
 * kiwi-keonyeong: 커녕·은커녕·는커녕/JX, 그 외 줄기(에서부터)는 J*
 * kiwi-majeo: 체언 뒤 띄운 마저, 체언이 아닌 말 뒤에 붙은 마저
 * kiwi-tuseongi: 투성이/XSN
 * kiwi-garyang: 띄어 쓴 가량·쯤. 토큰이 없으면 1차를 유지(일 년 쯤).
 * kiwi-jungdo: 앞말에 붙은 정도/NNG
 * kiwi-depend: 체언 뒤 띄어 쓴 만큼·뿐·대로, 관형형 뒤 붙여 쓴 것
 * kiwi-gatda: 체언 뒤 붙여 쓴 같/VA (사전형 X같다·같이/MAG는 버림)
 * kiwi-aniyo: 아니오/IC, 또는 따옴표 안에 홀로 쓴 대답 「“아니오.”」(마침표가 붙으면 Kiwi가 아니/VCN으로 봄)
 * kiwi-verb: 겹치는 토큰이 용언
 * kiwi-nnb: 주기/NNB · 주년/NNB
 * 분석이 없으면 그 후보는 버린다.
 */

import { analyzeLine } from './kiwiMorph/analyze.js';
import { isJosaTag } from './kiwiMorph/tokens.js';
import {
  bootKiwiIfNeeded,
  KIWI_BROWSER_LOAD_MAX_MS,
} from './kiwiMorph/bootLocal.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { noteEmptyMorphTokens } from './kiwiMorph/morphConnectionGate.js';
import {
  ensureStdictPosIndexLoaded,
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const KIWI_CAUTION_MODES = new Set([
  'kiwi-bakke',
  'kiwi-keonyeong',
  'kiwi-tuseongi',
  'kiwi-garyang',
  'kiwi-jungdo',
  'kiwi-depend',
  'kiwi-majeo',
  'kiwi-gatda',
  'kiwi-aniyo',
  'kiwi-verb',
  'kiwi-nnb',
]);

const VERB_TAGS = new Set(['VV', 'VA', 'VX']);
const NOUN_TAGS = new Set(['NNG', 'NNP', 'NP', 'NR']);
const DEPEND_FORMS = new Set(['만큼', '뿐', '대로']);

/** @param {string | undefined} tag */
function tagBase(tag) {
  return String(tag ?? '').split('+')[0].split('-')[0];
}

/**
 * @param {import('./ruleEngine.js').GroupedResult | null | undefined} group
 */
export function isKiwiCautionGroup(group) {
  return KIWI_CAUTION_MODES.has(String(group?.matchMode ?? ''));
}

/**
 * @param {string} pageText
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @param {string} stem
 * @returns {{ surface: string, stemPos: number }}
 */
export function kiwiCautionAnalyzeSurface(pageText, inst, stem) {
  const text = String(pageText ?? '');
  const highlightIndex = Number(inst?.highlightIndex);
  const matchIndex = Number(inst?.index);
  let start = Number.isFinite(highlightIndex)
    ? highlightIndex
    : Number.isFinite(matchIndex)
      ? matchIndex
      : text.indexOf(stem);
  if (!Number.isFinite(start) || start < 0) {
    const fallback = String(inst?.matchedText ?? stem).trim() || stem;
    return { surface: fallback, stemPos: Math.max(0, fallback.indexOf(stem)) };
  }
  if (stem && text.slice(start, start + stem.length) !== stem) {
    const found = text.indexOf(stem, Math.max(0, start - 2));
    if (found >= 0) start = found;
  }
  const stemEnd = start + Math.max(String(stem).length, 1);
  let from = start;
  while (from > 0 && /[^\s]/.test(text[from - 1] ?? '')) from -= 1;
  let to = stemEnd;
  while (to < text.length && /[^\s]/.test(text[to] ?? '')) to += 1;
  const afterGap = text.slice(to).match(/^[ \u00A0]+([^\s]+)/);
  if (afterGap) to += afterGap[0].length;
  const beforeGap = text.slice(0, from).match(/([^\s]+)[ \u00A0]+$/);
  if (beforeGap) from -= beforeGap[0].length;
  const surface = text.slice(from, to);
  return { surface, stemPos: start - from };
}

/**
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 * @param {string[]} [stems]
 */
function highlightStem(inst, stems) {
  const fromInst = String(inst?.highlightText ?? '').trim();
  if (fromInst) return fromInst;
  const matched = String(inst?.matchedText ?? '');
  const ordered = [...(stems ?? [])].sort((a, b) => b.length - a.length);
  for (const stem of ordered) {
    if (stem && matched.includes(stem)) return stem;
  }
  return '';
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} stemPos
 * @param {number} stemLen
 */
function overlapping(tokens, stemPos, stemLen) {
  const end = stemPos + stemLen;
  return tokens.filter((token) => {
    const pos = Number(token.position);
    const len = Math.max(Number(token.length) || 0, 1);
    return Number.isFinite(pos) && pos < end && pos + len > stemPos;
  });
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} atPos
 */
function tokenImmediatelyBefore(tokens, atPos) {
  let prev = null;
  for (const token of tokens) {
    const pos = Number(token.position);
    const len = Math.max(Number(token.length) || 0, 1);
    if (!Number.isFinite(pos) || pos + len > atPos) continue;
    if (!prev || pos > Number(prev.position)) prev = token;
  }
  return prev;
}

/**
 * 체언+같/VA 표제어(귀신같다). 색인이 비면 사전 예외를 적용하지 못한다.
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {number} stemPos
 * @param {string} stem
 */
function isRegisteredGatdaLemma(analyzed, stemPos, stem) {
  const tokens = analyzed?.tokens ?? [];
  const stemLen = Math.max(String(stem ?? '').length, 1);
  const gat = overlapping(tokens, stemPos, stemLen).find(
    (token) => token.str === '같' && tagBase(token.tag) === 'VA',
  );
  if (!gat) return false;
  const prev = tokenImmediatelyBefore(tokens, Number(gat.position));
  if (!prev || !NOUN_TAGS.has(tagBase(prev.tag))) return false;
  const lemma = `${String(prev.str ?? '')}같다`;
  return lookupStdictPosHits(lemma).length > 0;
}

/**
 * 따옴표 안에 홀로 쓴 대답 「“아니오.”」「‘아니오’」. 마침표가 붙으면 Kiwi가 「아니/VCN+오」로 나눠
 * IC 판정이 빠지므로, 여는 따옴표 바로 뒤 + (문장 부호) + 닫는 따옴표면 대답으로 본다(베이비 위스퍼 9757줄).
 * @param {string} surface
 * @param {number} stemPos
 * @param {string} stem
 */
function isQuotedAniyoAnswer(surface, stemPos, stem) {
  const before = String(surface ?? '').slice(0, stemPos);
  const after = String(surface ?? '').slice(stemPos + String(stem ?? '').length);
  return /[“‘"']$/.test(before) && /^[.?!…,]*[”’"']/.test(after);
}

/**
 * @param {string} mode
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} surface
 * @param {number} stemPos
 * @param {string} stem
 * @returns {boolean}
 */
export function isKiwiCautionHit(mode, analyzed, surface, stemPos, stem) {
  const tokens = analyzed?.tokens ?? [];
  if (!Number.isFinite(stemPos) || stemPos < 0) return false;
  if (!analyzed) noteEmptyMorphTokens();
  if (mode === 'kiwi-garyang' && !tokens.length) return true;
  if (!tokens.length) return false;
  const stemLen = Math.max(String(stem ?? '').length, 1);
  const hits = overlapping(tokens, stemPos, stemLen);
  if (!hits.length) return false;

  if (mode === 'kiwi-bakke') {
    return hits.some(
      (token) => token.str === '밖에' && tagBase(token.tag) === 'JX',
    );
  }
  if (mode === 'kiwi-keonyeong') {
    return hits.some((token) => {
      const form = String(token.str ?? '');
      if (form === '커녕' || form === '은커녕' || form === '는커녕') {
        return tagBase(token.tag) === 'JX';
      }
      return form === String(stem ?? '') && isJosaTag(token.tag);
    });
  }
  if (mode === 'kiwi-tuseongi') {
    return hits.some(
      (token) => token.str === '투성이' && tagBase(token.tag) === 'XSN',
    );
  }
  if (mode === 'kiwi-garyang') {
    const form = String(stem ?? '');
    if (form === '가량' || form === '쯤') {
      return hits.some((token) => token.str === form);
    }
    return false;
  }
  if (mode === 'kiwi-jungdo') {
    const noun = hits.find(
      (token) => token.str === '정도' && tagBase(token.tag) === 'NNG',
    );
    if (!noun) return false;
    const before = surface[stemPos - 1] ?? '';
    return before !== '' && !/\s/.test(before);
  }
  if (mode === 'kiwi-aniyo') {
    if (isQuotedAniyoAnswer(surface, stemPos, stem)) return true;
    return hits.some(
      (token) => token.str === '아니오' && tagBase(token.tag) === 'IC',
    );
  }
  if (mode === 'kiwi-verb') {
    // 용언 토큰이 찾은 말 앞에서 시작하면(덩그렇+니 안의 「그러니」) 다른 낱말이다.
    return hits.some(
      (token) =>
        VERB_TAGS.has(tagBase(token.tag)) && Number(token.position) >= stemPos,
    );
  }
  if (mode === 'kiwi-nnb') {
    return hits.some(
      (token) =>
        (token.str === '주기' || token.str === '주년') &&
        tagBase(token.tag) === 'NNB',
    );
  }
  if (mode === 'kiwi-depend') {
    const dep = hits.find((token) => DEPEND_FORMS.has(String(token.str ?? '')));
    if (!dep) return false;
    const depPos = Number(dep.position);
    let prev = null;
    for (const token of tokens) {
      const pos = Number(token.position);
      const len = Math.max(Number(token.length) || 0, 1);
      if (!Number.isFinite(pos) || pos + len > depPos) continue;
      if (!prev || pos > Number(prev.position)) prev = token;
    }
    if (!prev) return false;
    const prevEnd =
      Number(prev.position) + Math.max(Number(prev.length) || 0, 1);
    const gap = depPos - prevEnd > 0;
    const prevTag = tagBase(prev.tag);
    if (prevTag === 'ETM' && !gap) return true;
    if (NOUN_TAGS.has(prevTag) && gap) return true;
    return false;
  }
  if (mode === 'kiwi-majeo') {
    const tok = hits.find((token) => String(token.str ?? '') === '마저');
    if (!tok) return false;
    const prev = tokenImmediatelyBefore(tokens, Number(tok.position));
    if (!prev) return false;
    const prevEnd =
      Number(prev.position) + Math.max(Number(prev.length) || 0, 1);
    const gap = Number(tok.position) - prevEnd > 0;
    if (NOUN_TAGS.has(tagBase(prev.tag))) return gap;
    return !gap;
  }
  if (mode === 'kiwi-gatda') {
    if (stdictPosIndexBareKeyCount() === 0) return false;
    const gat = hits.find(
      (token) => token.str === '같' && tagBase(token.tag) === 'VA',
    );
    if (!gat) return false;
    const gatPos = Number(gat.position);
    const prev = tokenImmediatelyBefore(tokens, gatPos);
    if (!prev) return false;
    const prevEnd =
      Number(prev.position) + Math.max(Number(prev.length) || 0, 1);
    if (gatPos - prevEnd > 0) return false;
    return NOUN_TAGS.has(tagBase(prev.tag));
  }
  return false;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 */
function collectSurfaces(groups, pages) {
  /** @type {Map<number, string>} */
  const byPage = new Map();
  for (const page of pages ?? []) {
    const n = Number(page?.pageNum);
    if (Number.isFinite(n)) byPage.set(n, String(page.text ?? page.visualText ?? ''));
  }
  /** @type {string[]} */
  const out = [];
  for (const group of groups ?? []) {
    if (!isKiwiCautionGroup(group)) continue;
    for (const inst of group.instances ?? []) {
      const stem = highlightStem(inst, group.cautionStems);
      if (!stem) continue;
      const pageText = byPage.get(Number(inst.pageNum)) ?? '';
      const { surface } = kiwiCautionAnalyzeSurface(pageText, inst, stem);
      if (surface) out.push(surface);
    }
  }
  return out;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @param {{ analyze?: typeof analyzeLine }} [opts]
 */
export function pruneKiwiCautionMorph(groups, pages, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  /** @type {Map<number, string>} */
  const byPage = new Map();
  for (const page of pages ?? []) {
    const n = Number(page?.pageNum);
    if (!Number.isFinite(n)) continue;
    byPage.set(n, String(page.text ?? page.visualText ?? ''));
  }
  return (groups ?? []).flatMap((group) => {
    if (!isKiwiCautionGroup(group)) return [group];
    const mode = String(group.matchMode);
    const instances = (group.instances ?? []).filter((inst) => {
      const stem = highlightStem(inst, group.cautionStems);
      if (!stem) return false;
      const pageText = byPage.get(Number(inst.pageNum)) ?? '';
      // 줄 머리 조사(처럼) — soft-wrap으로 앞줄과 이어진 표기는 뺀다.
      if (mode === 'kiwi-keonyeong') {
        const idx = Number(inst?.highlightIndex ?? inst?.index);
        if (Number.isFinite(idx) && idx > 0) {
          const gap = pageText.slice(Math.max(0, idx - 12), idx);
          // 상황⏎처럼 · 와 ␠⏎처럼 — 한글과 줄바꿈 사이·뒤 공백 허용
          if (/[\uAC00-\uD7A3][ \t]*[\n\r]+[ \t]*$/.test(gap)) return false;
          // Secu-⏎처럼 — 앞줄 라틴·숫자(끝 하이픈 포함) + 줄바꿈
          if (/[A-Za-z0-9][A-Za-z0-9-]*[ \t]*[\n\r]+[ \t]*$/.test(gap)) {
            return false;
          }
        }
      }
      const { surface, stemPos } = kiwiCautionAnalyzeSurface(pageText, inst, stem);
      if (!surface || surface.indexOf(stem) < 0) return false;
      const analyzed = analyze(surface, opts);
      if (!isKiwiCautionHit(mode, analyzed, surface, stemPos, stem)) return false;
      if (mode === 'kiwi-gatda' && isRegisteredGatdaLemma(analyzed, stemPos, stem)) {
        return false;
      }
      return true;
    });
    if (instances.length === 0) return [];
    return [{ ...group, instances }];
  });
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @param {{ analyze?: typeof analyzeLine, morphPrefetchMaxMs?: number }} [opts]
 */
export async function enrichCautionKiwiMorph(groups, pages, opts = {}) {
  const has = (groups ?? []).some(isKiwiCautionGroup);
  if (!has) return groups;
  if ((groups ?? []).some((g) => String(g?.matchMode) === 'kiwi-gatda')) {
    try {
      await ensureStdictPosIndexLoaded(opts);
    } catch {
      /* 색인 없으면 kiwi-gatda는 내지 않는다 */
    }
  }
  if (typeof opts.analyze !== 'function') {
    try {
      await bootKiwiIfNeeded({
        auxMorph: true,
        maxWaitMs: opts.morphPrefetchMaxMs ?? KIWI_BROWSER_LOAD_MAX_MS,
      });
    } catch {
      /* 분석 실패는 prune에서 버림 */
    }
    await fillMorphRemoteCache(collectSurfaces(groups, pages), opts);
  }
  return pruneKiwiCautionMorph(groups, pages, opts);
}
