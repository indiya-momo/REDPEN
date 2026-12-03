/**
 * 수정 리스트 텍스트 교체 — 표기 통일과 같이 접두(○○@)·접미(@○○) 계열로 묶는다.
 * 1차 discover와 무관. 이미 있는 카드만 본다.
 */

import {
  SERIES_MIN_CLUSTER_COUNT,
  isExcludedSeriesAffix,
} from '../unifyCandidateSeriesTrend.js';

/**
 * @typedef {import('../ruleEngine.js').GroupedResult} GroupedResult
 *
 * @typedef {{
 *   type: 'series',
 *   affix: string,
 *   affixType: 'prefix' | 'suffix',
 *   label: string,
 *   groups: GroupedResult[],
 * } | {
 *   type: 'single',
 *   group: GroupedResult,
 * }} ManualListSection
 */

/**
 * @param {string} affix
 * @param {'prefix' | 'suffix'} affixType
 */
export function formatManualSeriesLabel(affix, affixType) {
  const a = String(affix ?? '');
  return affixType === 'suffix' ? `@${a}` : `${a}@`;
}

/**
 * @param {GroupedResult} group
 */
export function manualListCardPair(group) {
  const inst = group?.instances?.[0];
  const find = String(inst?.matchedText ?? group?.find ?? '');
  const replace = String(
    inst?.suggestedText ?? inst?.replace ?? group?.replace ?? '',
  );
  return {
    find,
    replace,
    variants: [find, replace].filter(Boolean),
  };
}

/**
 * @param {string[]} variants
 * @returns {string}
 */
function exactSpacedPrefix(variants) {
  const spaced = (variants ?? []).find((v) => /\s/.test(v));
  if (!spaced) return '';
  const words = spaced.trim().split(/\s+/);
  if (words.length < 2) return '';
  const first = words[0];
  return isExcludedSeriesAffix(first) ? '' : first;
}

/**
 * @param {string[]} variants
 * @returns {string}
 */
function exactSpacedSuffix(variants) {
  const spaced = (variants ?? []).find((v) => /\s/.test(v));
  if (!spaced) return '';
  const words = spaced.trim().split(/\s+/);
  if (words.length < 2) return '';
  const last = words[words.length - 1];
  return isExcludedSeriesAffix(last) ? '' : last;
}

/**
 * @param {GroupedResult} group
 */
function instanceCount(group) {
  return group?.instances?.length ?? 0;
}

/**
 * @param {GroupedResult[]} groups
 * @param {{ minSeriesMembers?: number }} [opts]
 * @returns {ManualListSection[]}
 */
export function groupManualListBySeries(groups, opts = {}) {
  const minSeriesMembers = opts.minSeriesMembers ?? SERIES_MIN_CLUSTER_COUNT;
  const cards = (groups ?? []).filter((g) => instanceCount(g) > 0);
  if (cards.length === 0) return [];

  /** @type {Map<string, Set<number>>} */
  const prefixMembers = new Map();
  /** @type {Map<string, Set<number>>} */
  const suffixMembers = new Map();

  for (let i = 0; i < cards.length; i++) {
    const { variants } = manualListCardPair(cards[i]);
    const prefix = exactSpacedPrefix(variants);
    const suffix = exactSpacedSuffix(variants);
    if (prefix) {
      if (!prefixMembers.has(prefix)) prefixMembers.set(prefix, new Set());
      prefixMembers.get(prefix).add(i);
    }
    if (suffix) {
      if (!suffixMembers.has(suffix)) suffixMembers.set(suffix, new Set());
      suffixMembers.get(suffix).add(i);
    }
  }

  /** @type {{ affix: string, affixType: 'prefix' | 'suffix', members: number[] }[]} */
  const candidates = [];
  for (const [affix, set] of prefixMembers) {
    const members = [...set];
    if (members.length < minSeriesMembers) continue;
    candidates.push({ affix, affixType: 'prefix', members });
  }
  for (const [affix, set] of suffixMembers) {
    const members = [...set];
    if (members.length < minSeriesMembers) continue;
    candidates.push({ affix, affixType: 'suffix', members });
  }

  candidates.sort((a, b) => {
    if (b.members.length !== a.members.length) {
      return b.members.length - a.members.length;
    }
    const aFind = a.members.reduce((n, i) => n + instanceCount(cards[i]), 0);
    const bFind = b.members.reduce((n, i) => n + instanceCount(cards[i]), 0);
    if (bFind !== aFind) return bFind - aFind;
    if (a.affixType !== b.affixType) {
      return a.affixType === 'prefix' ? -1 : 1;
    }
    return a.affix.localeCompare(b.affix, 'ko');
  });

  const assigned = new Set();
  /** @type {ManualListSection[]} */
  const series = [];

  for (const cand of candidates) {
    const free = cand.members.filter((i) => !assigned.has(i));
    if (free.length < minSeriesMembers) continue;
    for (const i of free) assigned.add(i);
    const memberGroups = free
      .map((i) => cards[i])
      .sort((a, b) => {
        const d = instanceCount(b) - instanceCount(a);
        if (d !== 0) return d;
        const pa = manualListCardPair(a);
        const pb = manualListCardPair(b);
        return pa.find.localeCompare(pb.find, 'ko');
      });
    series.push({
      type: 'series',
      affix: cand.affix,
      affixType: cand.affixType,
      label: formatManualSeriesLabel(cand.affix, cand.affixType),
      groups: memberGroups,
    });
  }

  series.sort((a, b) => {
    const aN = a.groups.reduce((n, g) => n + instanceCount(g), 0);
    const bN = b.groups.reduce((n, g) => n + instanceCount(g), 0);
    if (bN !== aN) return bN - aN;
    return a.label.localeCompare(b.label, 'ko');
  });

  /** @type {ManualListSection[]} */
  const singles = [];
  for (let i = 0; i < cards.length; i++) {
    if (!assigned.has(i)) singles.push({ type: 'single', group: cards[i] });
  }

  return [...series, ...singles];
}

/**
 * @param {GroupedResult[]} groups
 */
export function countManualSectionInstances(groups) {
  let n = 0;
  for (const group of groups ?? []) n += instanceCount(group);
  return n;
}
