/**
 * 표기 통일에서 고른 표기를 수정 리스트(수동 발견)로 옮긴다.
 * 찾기·미리보기 그룹을 다시 만들지 않는다.
 */

import {
  addManualFinding,
  canAddManualFinding,
} from './manuscriptWorkbench/addManualFinding.js';
import { countManualInstances } from './manuscriptWorkbench/findingsSink.js';
import { MAX_MANUAL_FINDINGS } from './manuscriptWorkbench/persistManualFindings.js';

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

    for (const variant of cluster.variants ?? []) {
      if (String(variant) === chosen) continue;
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
          tip: `「${chosen}」으로 통일`,
        };
        const page = pageByNum.get(pageNum);
        if (!canAddManualFinding(manual, page)) continue;
        seen.add(dup);
        out.push(manual);
      }
    }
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
    if (countManualInstances(next) >= MAX_MANUAL_FINDINGS) break;
    next = addManualFinding(next, manual, pageByNum.get(Number(manual.pageNum)));
  }
  return next;
}
