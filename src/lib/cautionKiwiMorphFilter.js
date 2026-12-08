/**
 * 주의 키위 2차 — 1차 글자 후보 뒤, 품사·앞 토큰으로 남긴다.
 * kiwi-bakke: 밖에/JX (밖+에 는 버림)
 * kiwi-jungdo: 앞말에 붙은 정도/NNG
 * kiwi-depend: 체언 뒤 띄어 쓴 만큼·뿐·대로, 관형형 뒤 붙여 쓴 것
 * kiwi-aniyo: 아니오/IC
 * kiwi-verb: 겹치는 토큰이 용언
 * kiwi-nnb: 주기/NNB · 주년/NNB
 * 분석이 없으면 그 후보는 버린다.
 */

import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  bootKiwiIfNeeded,
  KIWI_BROWSER_LOAD_MAX_MS,
} from './kiwiMorph/bootLocal.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';

export const KIWI_CAUTION_MODES = new Set([
  'kiwi-bakke',
  'kiwi-jungdo',
  'kiwi-depend',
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
 * @param {string} mode
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} surface
 * @param {number} stemPos
 * @param {string} stem
 * @returns {boolean}
 */
export function isKiwiCautionHit(mode, analyzed, surface, stemPos, stem) {
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length || !Number.isFinite(stemPos) || stemPos < 0) return false;
  const stemLen = Math.max(String(stem ?? '').length, 1);
  const hits = overlapping(tokens, stemPos, stemLen);
  if (!hits.length) return false;

  if (mode === 'kiwi-bakke') {
    return hits.some(
      (token) => token.str === '밖에' && tagBase(token.tag) === 'JX',
    );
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
    return hits.some(
      (token) => token.str === '아니오' && tagBase(token.tag) === 'IC',
    );
  }
  if (mode === 'kiwi-verb') {
    return hits.some((token) => VERB_TAGS.has(tagBase(token.tag)));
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
      const { surface, stemPos } = kiwiCautionAnalyzeSurface(pageText, inst, stem);
      if (!surface || surface.indexOf(stem) < 0) return false;
      const analyzed = analyze(surface, opts);
      return isKiwiCautionHit(mode, analyzed, surface, stemPos, stem);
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
