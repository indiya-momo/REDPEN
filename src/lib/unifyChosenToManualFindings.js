/**
 * 표기 통일에서 고른 표기를 수정 리스트(수동 발견)로 옮긴다.
 * 찾기·미리보기 그룹을 다시 만들지 않는다.
 */

import {
  addManualFinding,
  canAddManualFinding,
} from './manuscriptWorkbench/addManualFinding.js';
import { unifyManualMemo } from './manuscriptWorkbench/types.js';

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
 * @returns {import('./manuscriptWorkbench/types.js').ManualFinding[]}
 */
export function collectUnifyChosenManualFindings(
  clusters,
  chosenByKey,
  pageTexts = [],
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
        const dup = `${pageNum}:${start}:${matchedText}`;
        if (seen.has(dup)) continue;
        const manual = {
          pageNum,
          start,
          end,
          matchedText,
          replace: chosen,
          fromUnify: true,
          unifyGroupCount,
        };
        const page = pageByNum.get(pageNum);
        if (!canAddManualFinding(manual, page)) continue;
        seen.add(dup);
        clusterRows.push(manual);
      }
    }
    clusterRows.sort((a, b) => {
      if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
      return a.start - b.start;
    });
    const firstChange = clusterRows.find((row) => row.matchedText !== row.replace);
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
 * @returns {import('./ruleEngine.js').GroupedResult[]}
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
  for (const manual of manuals ?? []) {
    next = addManualFinding(next, manual, pageByNum.get(Number(manual.pageNum)));
  }
  return next;
}
