/**
 * 표기 통일에서 고른 표기를 수정 리스트(수동 발견)로 옮긴다.
 * 찾기·미리보기 그룹을 다시 만들지 않는다.
 */

import {
  addManualFinding,
  canAddManualFinding,
} from './manuscriptWorkbench/addManualFinding.js';
import { unifyManualMemo } from './manuscriptWorkbench/types.js';
import { findPhraseInSpan } from './pdfHighlightRange.js';

/** 위치를 page.text로 옮기지 못한 줄에만 붙인다. */
export const UNIFY_POS_NEED_CONFIRM = '위치 확인 필요';

/**
 * 표기 통일 계열 헤더 — 화면 라벨과 같다 (`@업계`, `미국@`).
 * @param {{ type?: string, affixType?: string, affix?: string, label?: string, template?: string } | null | undefined} group
 */
export function unifySeriesLabelFromGroup(group) {
  if (group?.type !== 'series') return '';
  const affix = String(group.affix ?? '');
  if (group.affixType === 'suffix') {
    return String(group.label || group.template || (affix ? `@${affix}` : '')).trim();
  }
  if (group.affixType === 'prefix') {
    return String(group.label || group.template || (affix ? `${affix}@` : '')).trim();
  }
  return String(group.label || group.template || '').trim();
}

/**
 * 표기 통일 계열 그룹 → 클러스터 키 라벨. 나중에 온 그룹이 덮는다.
 * @param {readonly { type?: string, clusters?: readonly { key?: string }[] }[] | null | undefined} groups
 * @returns {Map<string, string>}
 */
export function seriesLabelByClusterKey(groups) {
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const group of groups ?? []) {
    const label = unifySeriesLabelFromGroup(group);
    if (!label) continue;
    for (const cluster of group.clusters ?? []) {
      const key = String(cluster?.key ?? '');
      if (key) map.set(key, label);
    }
  }
  return map;
}

/**
 * 1·2차 계열 세트에 들어 있거나, 그 접두/접미에 속하는 키에 라벨을 붙인다.
 * 접미 세트가 접두보다 나중(덮음).
 * @param {Iterable<string> | null | undefined} keys
 * @param {readonly { type?: string, affixType?: string, affix?: string, clusters?: readonly { key?: string }[] }[] | null | undefined} groups
 * @returns {Map<string, string>}
 */
export function fillUnifySeriesLabels(keys, groups) {
  const map = seriesLabelByClusterKey(groups);
  /** @type {{ affixType: 'prefix' | 'suffix', affix: string, label: string }[]} */
  const series = [];
  for (const group of groups ?? []) {
    const label = unifySeriesLabelFromGroup(group);
    const affix = String(group?.affix ?? '').trim();
    if (!label || !affix) continue;
    series.push({
      affixType: group.affixType === 'prefix' ? 'prefix' : 'suffix',
      affix,
      label,
    });
  }
  series.sort((a, b) => {
    if (a.affixType === b.affixType) return 0;
    return a.affixType === 'suffix' ? 1 : -1;
  });
  for (const key of keys ?? []) {
    const k = String(key ?? '');
    if (!k || map.has(k)) continue;
    for (const item of series) {
      if (k.length <= item.affix.length) continue;
      const hit =
        item.affixType === 'prefix'
          ? k.startsWith(item.affix)
          : k.endsWith(item.affix);
      if (hit) map.set(k, item.label);
    }
  }
  return map;
}

/**
 * page.text 기준 위치로만 돌려준다. visualText 위치는 page.text로 다시 옮긴다.
 * 「쪽 어디든」은 찾지 않는다.
 * @param {import('./manuscriptWorkbench/types.js').ManualFinding} manual
 * @param {{ pageNum?: number, text?: string, visualText?: string } | null | undefined} page
 * @returns {{
 *   manual: import('./manuscriptWorkbench/types.js').ManualFinding,
 *   page: { text?: string, visualText?: string } | null | undefined,
 * }}
 */
export function alignUnifyManualToPage(manual, page) {
  const matchedText = String(manual?.matchedText ?? '');
  const start = Number(manual?.start);
  const end = Number(manual?.end);
  const text = String(page?.text ?? '');

  const confirm = () => ({
    manual: { ...manual, tip: UNIFY_POS_NEED_CONFIRM },
    page,
  });

  if (!matchedText || !text || !Number.isFinite(start) || start < 0) {
    return confirm();
  }

  if (
    Number.isFinite(end) &&
    end > start &&
    text.slice(start, end) === matchedText
  ) {
    return { manual, page };
  }
  if (text.slice(start, start + matchedText.length) === matchedText) {
    return {
      manual: {
        ...manual,
        start,
        end: start + matchedText.length,
        matchedText,
      },
      page,
    };
  }

  const from = Math.max(0, start);
  const atStart = findPhraseInSpan(text.slice(from), matchedText);
  if (atStart && atStart.start === 0) {
    const actualEnd = from + atStart.end;
    return {
      manual: {
        ...manual,
        start: from,
        end: actualEnd,
        matchedText: text.slice(from, actualEnd),
      },
      page,
    };
  }

  return confirm();
}

/**
 * 붙임·띄움 출현을 모두 센다. 고른 표기(이미 붙은 것)도 포함한다.
 * @param {import('./unifyCandidateDiscover.js').UnifySpacingCluster | null | undefined} cluster
 */
export function countUnifyClusterOccurrences(cluster) {
  const seen = new Set();
  let n = 0;
  for (const variant of cluster?.variants ?? []) {
    for (const occ of cluster?.occurrencesByVariant?.[variant] ?? []) {
      const pageNum = Number(occ?.pageNum);
      const start = Number(occ?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const dup = `${pageNum}:${start}`;
      if (seen.has(dup)) continue;
      seen.add(dup);
      n += 1;
    }
  }
  return n;
}

/**
 * @param {import('./unifyCandidateDiscover.js').UnifySpacingCluster[]} clusters
 * @param {Map<string, string> | null | undefined} chosenByKey
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} [pageTexts]
 * @param {Map<string, string> | null | undefined} [seriesByKey] 클러스터 키 → 계열 라벨
 * @returns {import('./manuscriptWorkbench/types.js').ManualFinding[]}
 */
export function collectUnifyChosenManualFindings(
  clusters,
  chosenByKey,
  pageTexts = [],
  seriesByKey,
) {
  const pageByNum = new Map(
    (pageTexts ?? []).map((p) => [Number(p.pageNum), p]),
  );
  /** @type {import('./manuscriptWorkbench/types.js').ManualFinding[]} */
  const out = [];
  const seen = new Set();

  for (const cluster of clusters ?? []) {
    const key = String(cluster?.key ?? '');
    const chosen = String(chosenByKey?.get(key) ?? '').trim();
    if (!key || !chosen) continue;
    const unifyGroupCount = countUnifyClusterOccurrences(cluster);
    const unifySeriesLabel = String(seriesByKey?.get(key) ?? '').trim();
    /** @type {import('./manuscriptWorkbench/types.js').ManualFinding[]} */
    const clusterRows = [];

    for (const variant of cluster.variants ?? []) {
      const occs = cluster.occurrencesByVariant?.[variant] ?? [];
      for (const occ of occs) {
        const pageNum = Number(occ?.pageNum);
        const start = Number(occ?.index);
        if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
        const matchedText = String(occ.matchedText ?? variant);
        if (!matchedText) continue;
        const end = start + matchedText.length;
        const page = pageByNum.get(pageNum);
        const aligned = alignUnifyManualToPage(
          {
            pageNum,
            start,
            end,
            matchedText,
            replace: chosen,
            fromUnify: true,
            checkId: 'unify',
            unifyGroupCount,
            ...(unifySeriesLabel ? { unifySeriesLabel } : {}),
          },
          page,
        );
        const row = aligned.manual;
        if (row.matchedText === row.replace) continue;
        const dup = `${row.pageNum}:${row.start}:${row.matchedText}`;
        if (seen.has(dup)) continue;
        seen.add(dup);
        clusterRows.push(row);
      }
    }
    clusterRows.sort((a, b) => {
      if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
      return a.start - b.start;
    });
    const firstChange = clusterRows.find(
      (row) =>
        row.matchedText !== row.replace &&
        row.tip !== UNIFY_POS_NEED_CONFIRM,
    );
    if (firstChange) {
      firstChange.tip = unifyManualMemo(unifyGroupCount);
    }
    out.push(...clusterRows);
  }
  return out;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./manuscriptWorkbench/types.js').ManualFinding[]} manuals
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} [pageTexts]
 * @returns {{ groups: import('./ruleEngine.js').GroupedResult[], skipped: number }}
 */
export function addUnifyChosenManualFindings(
  groups,
  manuals,
  pageTexts = [],
) {
  const pageByNum = new Map(
    (pageTexts ?? []).map((p) => [Number(p.pageNum), p]),
  );
  let next = groups ?? [];
  let skipped = 0;
  for (const manual of manuals ?? []) {
    const aligned = alignUnifyManualToPage(
      manual,
      pageByNum.get(Number(manual.pageNum)),
    );
    if (!canAddManualFinding(aligned.manual, aligned.page)) {
      skipped += 1;
      continue;
    }
    next = addManualFinding(next, aligned.manual, aligned.page);
  }
  return { groups: next, skipped };
}
