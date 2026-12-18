import { useMemo } from 'react';
import {
  findActiveGroup,
  groupKey,
  instancesMatch,
  isInstanceVisible,
} from '../../lib/checkResultUtils.js';
import { highlightRangeForInstance } from '../../lib/pdfService.js';
import { coveredByManualFinding } from '../../lib/manuscriptWorkbench/findingsSink.js';
import { TOC_BODY_RESULT_SOURCE } from './useTocBodyCheck.js';

/**
 * 수정 리스트에 넣은 목차 구간은 동그라미 대신 수정 표시만 남긴다.
 * @param {{ start?: number, end?: number, matchedText?: string, editPayload?: { pageNum?: number } } | null | undefined} highlight
 * @param {import('../../lib/ruleEngine.js').GroupedResult[] | null | undefined} manualGroups
 */
export function tocHighlightCoveredByManual(highlight, manualGroups) {
  const pageNum = Number(highlight?.editPayload?.pageNum);
  const start = Number(highlight?.start);
  if (!Number.isFinite(pageNum) || !Number.isFinite(start)) return false;
  return coveredByManualFinding(
    {
      pageNum,
      index: start,
      end: highlight?.end,
      matchedText: highlight?.matchedText,
    },
    manualGroups,
  );
}

export function buildTocPageHighlights({
  pageNum,
  pageData,
  results,
  resultVisibility,
  selectedInstance,
  activeGroupKey,
}) {
  if (!pageData || !Number.isFinite(pageNum)) return [];
  const onPage = [];
  for (const group of results) {
    const tipText = (group.tip || '').trim();
    const isActiveGroup =
      activeGroupKey != null && groupKey(group) === activeGroupKey;
    for (const inst of group.instances) {
      if (inst.pageNum !== pageNum) continue;
      if (
        !isInstanceVisible(resultVisibility, TOC_BODY_RESULT_SOURCE, group, inst)
      ) {
        continue;
      }
      onPage.push({ inst, tip: tipText, isActiveGroup });
    }
  }
  onPage.sort((a, b) => a.inst.index - b.inst.index);
  return onPage
    .map(({ inst, tip, isActiveGroup }) => {
      const visualIndexes = Array.isArray(inst.visualItemIndexes)
        ? inst.visualItemIndexes.filter((n) => Number.isInteger(n))
        : [];
      const range = highlightRangeForInstance(pageData, inst);
      const visualRefs = visualIndexes.length
        ? (pageData.itemRefs ?? []).filter((r) =>
            visualIndexes.includes(r.itemIndex),
          )
        : [];
      const visualRange = visualRefs.length
        ? {
            start: Math.min(...visualRefs.map((r) => r.start)),
            end: Math.max(...visualRefs.map((r) => r.end)),
          }
        : null;
      if (!range && !visualRange) return null;
      const span = visualRange ?? range;
      const primary = Boolean(
        isActiveGroup &&
          selectedInstance != null &&
          instancesMatch(inst, selectedInstance),
      );
      const matchedText = String(inst.matchedText ?? '');
      const replaceText = String(inst.suggestedText ?? inst.replace ?? '');
      return {
        ...span,
        ...(visualIndexes.length ? { itemIndexes: visualIndexes } : {}),
        primary,
        round: true,
        id: `${inst.pageNum}-${inst.index}-${inst.find}`,
        tip,
        matchedText,
        category: 'toc-body',
        patternKind: 'toc-body',
        highlightRound: true,
        pillarClass: 'pdf-highlight--round',
        editPayload: {
          pageNum: inst.pageNum,
          index: inst.index,
          start: span.start,
          end: span.end,
          matchedText,
          find: String(inst.find ?? matchedText),
          suggestedText: replaceText,
          replace: replaceText,
          tip,
          category: 'toc-body',
          patternKind: 'toc-body',
          highlightRound: true,
          ...(visualIndexes.length ? { itemIndexes: visualIndexes } : {}),
        },
      };
    })
    .filter(Boolean);
}

/**
 * 목차 · 본문 검사 PDF 하이라이트 (useHighlights와 분리)
 * @param {{
 *   currentPage: number,
 *   currentPageData: import('../../lib/pdfService.js').PageData | null,
 *   alsoPageNum?: number | null,
 *   alsoPageData?: import('../../lib/pdfService.js').PageData | null,
 *   results: import('../lib/tocBodyCheck.js').TocBodyGroup[],
 *   resultVisibility: Record<string, boolean>,
 *   selectedInstance: import('../../lib/ruleEngine.js').MatchInstance | null,
 * }} options
 */
export function useTocBodyHighlights({
  currentPage,
  currentPageData,
  alsoPageNum = null,
  alsoPageData = null,
  results,
  resultVisibility,
  selectedInstance,
}) {
  const activeGroup = findActiveGroup(results, selectedInstance);
  const activeGroupKey = activeGroup ? groupKey(activeGroup) : null;

  const pageHighlights = useMemo(
    () =>
      buildTocPageHighlights({
        pageNum: currentPage,
        pageData: currentPageData,
        results,
        resultVisibility,
        selectedInstance,
        activeGroupKey,
      }),
    [
      results,
      resultVisibility,
      currentPage,
      currentPageData,
      selectedInstance,
      activeGroupKey,
    ],
  );

  const alsoPageHighlights = useMemo(
    () =>
      alsoPageNum != null && alsoPageData
        ? buildTocPageHighlights({
            pageNum: alsoPageNum,
            pageData: alsoPageData,
            results,
            resultVisibility,
            selectedInstance,
            activeGroupKey,
          })
        : [],
    [
      alsoPageNum,
      alsoPageData,
      results,
      resultVisibility,
      selectedInstance,
      activeGroupKey,
    ],
  );

  return { pageHighlights, alsoPageHighlights };
}
