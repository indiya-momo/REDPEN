import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearVisibilityForGroup,
  clearVisibilityForSource,
  countVisibleInstances,
  emptyResultVisibilityState,
  findActiveGroup,
  getGroupVisibilityMode,
  groupKey,
  isInstanceVisible,
  isResultGroupVisible,
  normalizeResultVisibilityState,
  pruneResultVisibilityForToc,
  toggleGroupVisibilityState,
  toggleInstanceVisibilityState,
} from '../../lib/checkResultUtils.js';
import { trackCheckRun, trackResultViewed } from '../../lib/analytics.js';
import {
  editorialSheetFoundItems,
  listEditorialSheet,
  mergeEditorialSheetItems,
} from '../lib/editorialSheet.js';
import { runHashiraCheck } from '../lib/hashiraCheck.js';
import { runTocBodyCheck } from '../lib/tocBodyCheck.js';
import {
  prepareTocBodyContext,
  readTocBodyInputs,
} from '../lib/tocBodyContext.js';
import { assertBetaDailyCheckOrAlert } from '../../lib/betaDailyQuota.js';

/** @type {'toc-body'} */
export const TOC_BODY_RESULT_SOURCE = 'toc-body';

/**
 * 목차 · 본문 일관성 검사 전용 상태 (규칙 엔진·useRuleCheck와 분리)
 * @param {{
 *   tocBodyText: string,
 *   tocBodyStartPage?: number | null,
 *   tocBodyExcludePages?: string,
 *   tocBodyTotalPages?: string,
 *   filePageToPrintLabel?: (pageNum: number) => string,
 *   printedPagesActive?: boolean,
 *   pageTexts: import('../../lib/pdfService.js').PageData[],
 *   currentPage: number,
 *   setCurrentPage: (page: number) => void,
 *   setIsProcessing: (v: boolean) => void,
 *   setProgress: (v: { current: number, total: number, phase: string } | null) => void,
 *   afterCheckRef: React.MutableRefObject<() => Promise<boolean>>,
 *   authUid?: string,
 *   authEmail?: string,
 *   onBetaQuotaConsumed?: () => void,
 * }} options
 */
export function useTocBodyCheck({
  tocBodyText,
  tocBodyStartPage = null,
  tocBodyExcludePages = '',
  tocBodyTotalPages = '',
  filePageToPrintLabel,
  printedPagesActive = false,
  pageTexts,
  currentPage,
  setCurrentPage,
  setIsProcessing,
  setProgress,
  afterCheckRef,
  authUid = '',
  authEmail = '',
  onBetaQuotaConsumed,
}) {
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [resultVisibility, setResultVisibility] = useState(
    emptyResultVisibilityState,
  );
  const [checkDone, setCheckDone] = useState(false);
  const [editorialSheet, setEditorialSheet] = useState(null);

  /** 원고 준비 — 목차 글·쪽 대장·검사할 쪽을 한 번 만들어 표와 두 검사가 함께 쓴다 */
  const prepareRun = useCallback(() => {
    const { tocText, joinAcrossLines } = readTocBodyInputs(
      pageTexts,
      tocBodyText,
      tocBodyExcludePages,
      filePageToPrintLabel,
    );
    const context = prepareTocBodyContext(
      pageTexts,
      tocText,
      tocBodyStartPage,
      tocBodyExcludePages,
      filePageToPrintLabel,
      { joinAcrossLines },
    );
    return { tocText, joinAcrossLines, context };
  }, [
    pageTexts,
    tocBodyText,
    tocBodyStartPage,
    tocBodyExcludePages,
    filePageToPrintLabel,
  ]);

  const buildEditorialSheetNow = useCallback(
    (prepared = prepareRun()) => {
      const totalPrint = (() => {
        const n = Number.parseInt(String(tocBodyTotalPages ?? '').trim(), 10);
        return Number.isFinite(n) && n > 0 ? n : null;
      })();
      return listEditorialSheet(
        pageTexts,
        prepared.tocText,
        tocBodyStartPage,
        tocBodyExcludePages,
        filePageToPrintLabel,
        totalPrint,
        { joinAcrossLines: prepared.joinAcrossLines, context: prepared.context },
      );
    },
    [
      prepareRun,
      pageTexts,
      tocBodyStartPage,
      tocBodyExcludePages,
      tocBodyTotalPages,
      filePageToPrintLabel,
    ],
  );

  // 세션 복원은 결과 카드만 되돌리고 표는 비운다. 검사가 끝나 있으면 같은 입력으로 다시 그린다.
  useEffect(() => {
    if (!checkDone) {
      if (editorialSheet) setEditorialSheet(null);
      return;
    }
    if (pageTexts.length === 0) return;
    const hasBody = editorialSheet?.rows?.some((row) =>
      row.pages.some((page) => page > 0),
    );
    if (hasBody) return;
    const sheet = buildEditorialSheetNow();
    if (
      !sheet?.rows?.length ||
      (editorialSheet?.printPageCount === sheet.printPageCount &&
        editorialSheet?.rows?.length === sheet.rows.length)
    ) {
      return;
    }
    const foundItems = editorialSheetFoundItems(
      results,
      sheet.ranges,
      sheet.index,
      pageTexts,
    );
    setEditorialSheet(
      foundItems.length
        ? {
            ...sheet,
            items: mergeEditorialSheetItems(sheet.items, foundItems),
          }
        : sheet,
    );
  }, [
    checkDone,
    editorialSheet,
    results,
    pageTexts,
    buildEditorialSheetNow,
  ]);

  const activeGroup = useMemo(
    () => findActiveGroup(results, selected),
    [results, selected],
  );

  const totalFindings = useMemo(
    () => results.reduce((n, g) => n + g.instances.length, 0),
    [results],
  );

  const clearAllCheckState = useCallback(() => {
    setResults([]);
    setSelected(null);
    setResultVisibility(emptyResultVisibilityState());
    setCheckDone(false);
    setEditorialSheet(null);
  }, []);

  const clearTocCheckState = useCallback(() => {
    setResults((groups) => {
      setResultVisibility((prev) => {
        let next = normalizeResultVisibilityState(prev);
        for (const group of groups) {
          next = clearVisibilityForGroup(next, TOC_BODY_RESULT_SOURCE, group);
        }
        return next;
      });
      return [];
    });
    setSelected(null);
    setCheckDone(false);
    setEditorialSheet(null);
  }, []);

  const runCheck = useCallback(async () => {
    if (!pageTexts.length) {
      alert('먼저 PDF를 업로드하세요.');
      return;
    }
    if (
      !(await assertBetaDailyCheckOrAlert(authUid, {
        authEmail,
        checkTab: 'consistency',
        onConsumed: onBetaQuotaConsumed,
      }))
    ) {
      return;
    }

    setIsProcessing(true);
    setProgress({ current: 0, total: pageTexts.length, phase: 'check' });
    // 확인중·흐린 버튼이 먼저 그려지게 한 뒤 이어서 검사한다
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });

    try {
      const prepared = prepareRun();
      const { tocText, joinAcrossLines, context } = prepared;
      const sheet = buildEditorialSheetNow(prepared);
      setEditorialSheet(sheet);

      const titleGroups = runTocBodyCheck(
        pageTexts,
        tocText,
        tocBodyStartPage,
        tocBodyExcludePages,
        filePageToPrintLabel,
        { sheetRanges: sheet.ranges, joinAcrossLines, context },
      );
      const foundItems = editorialSheetFoundItems(
        titleGroups,
        sheet.ranges,
        sheet.index,
        pageTexts,
      );
      if (foundItems.length) {
        setEditorialSheet({
          ...sheet,
          items: mergeEditorialSheetItems(sheet.items, foundItems),
        });
      }
      const hashiraGroups = runHashiraCheck(
        pageTexts,
        tocText,
        tocBodyStartPage,
        tocBodyExcludePages,
        filePageToPrintLabel,
        { ranges: sheet.ranges, joinAcrossLines, context },
      );
      const groups = [...titleGroups, ...hashiraGroups];
      setResults(groups);
      setCheckDone(true);
      setResultVisibility((prev) =>
        clearVisibilityForSource(
          normalizeResultVisibilityState(prev),
          TOC_BODY_RESULT_SOURCE,
        ),
      );

      const inst =
        groups.find((g) => g.instances.length > 0)?.instances[0] ?? null;
      setSelected(inst);

      const findingCount = groups.reduce((n, g) => n + g.instances.length, 0);
      await trackCheckRun(
        {
          scope: 'toc-body',
          findingCount,
          activeRuleCount: 0,
        },
        { uid: authUid, email: authEmail },
      );
      trackResultViewed({ scope: 'toc-body', findingCount });

      if (inst) setCurrentPage(inst.pageNum);
      await afterCheckRef.current?.();
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [
    pageTexts,
    tocBodyStartPage,
    tocBodyExcludePages,
    filePageToPrintLabel,
    prepareRun,
    buildEditorialSheetNow,
    setCurrentPage,
    setIsProcessing,
    setProgress,
    afterCheckRef,
    authUid,
    authEmail,
    onBetaQuotaConsumed,
  ]);

  const backToSetup = useCallback(() => {
    clearTocCheckState();
  }, [clearTocCheckState]);

  const goToPage = useCallback(
    (pageNum) => {
      setCurrentPage(pageNum);
      if (!selected) return;
      const group = findActiveGroup(results, selected);
      const onPage = group?.instances.filter((i) => i.pageNum === pageNum) ?? [];
      setSelected(onPage[0] ?? null);
    },
    [results, selected, setCurrentPage],
  );

  const selectGroup = useCallback(
    (group) => {
      const onPage = group.instances.filter((i) => i.pageNum === currentPage);
      const inst = onPage[0] ?? group.instances[0] ?? null;
      if (!inst) return;
      setSelected(inst);
      setCurrentPage(inst.pageNum);
    },
    [currentPage, setCurrentPage],
  );

  const selectPageInGroup = useCallback(
    (pageNum, instances) => {
      const onPage = instances.find((i) => i.pageNum === pageNum);
      if (onPage) {
        setSelected(onPage);
        setCurrentPage(onPage.pageNum);
      } else {
        goToPage(pageNum);
      }
    },
    [goToPage, setCurrentPage],
  );

  const selectInstance = useCallback(
    (inst) => {
      setSelected(inst);
      setCurrentPage(inst.pageNum);
    },
    [setCurrentPage],
  );

  const isGroupVisible = useCallback(
    (group) =>
      isResultGroupVisible(resultVisibility, TOC_BODY_RESULT_SOURCE, group),
    [resultVisibility],
  );

  const toggleGroupVisibility = useCallback((group) => {
    setResultVisibility((prev) =>
      toggleGroupVisibilityState(
        normalizeResultVisibilityState(prev),
        TOC_BODY_RESULT_SOURCE,
        group,
      ),
    );
  }, []);

  const toggleInstanceVisibility = useCallback((group, inst) => {
    setResultVisibility((prev) =>
      toggleInstanceVisibilityState(
        normalizeResultVisibilityState(prev),
        TOC_BODY_RESULT_SOURCE,
        group,
        inst,
      ),
    );
  }, []);

  const isGroupSelected = useCallback(
    (group) =>
      activeGroup !== null && groupKey(activeGroup) === groupKey(group),
    [activeGroup],
  );

  const countVisibleOnPage = useCallback(
    (page) => {
      let n = 0;
      for (const group of results) {
        for (const inst of group.instances) {
          if (inst.pageNum !== page) continue;
          if (
            !isInstanceVisible(resultVisibility, TOC_BODY_RESULT_SOURCE, group, inst)
          ) {
            continue;
          }
          n += 1;
        }
      }
      return n;
    },
    [results, resultVisibility],
  );

  const checkInstanceVisible = useCallback(
    (group, inst) =>
      isInstanceVisible(resultVisibility, TOC_BODY_RESULT_SOURCE, group, inst),
    [resultVisibility],
  );

  const groupVisibilityMode = useCallback(
    (group) => getGroupVisibilityMode(resultVisibility, TOC_BODY_RESULT_SOURCE, group),
    [resultVisibility],
  );

  const visibleInstanceCount = useCallback(
    (group) =>
      countVisibleInstances(resultVisibility, TOC_BODY_RESULT_SOURCE, group),
    [resultVisibility],
  );

  const syncSelection = useCallback(() => {
    if (!checkDone) return;
    const inst = selected ?? results[0]?.instances[0] ?? null;
    setSelected(inst);
    if (inst) setCurrentPage(inst.pageNum);
  }, [checkDone, selected, results, setCurrentPage]);

  const restoreFromSession = useCallback(
    /**
     * @param {{
     *   results?: import('../lib/tocBodyCheck.js').TocBodyGroup[],
     *   resultVisibility?: import('../../lib/checkResultUtils.js').ResultVisibilityState,
     *   selected?: import('../../lib/ruleEngine.js').MatchInstance | null,
     *   checkDone?: boolean,
     * }} payload
     */
    (payload) => {
      const restoredResults = payload.results ?? [];
      setResults(restoredResults);
      setCheckDone(Boolean(payload.checkDone));
      setSelected(payload.selected ?? null);
      setResultVisibility(
        pruneResultVisibilityForToc(
          normalizeResultVisibilityState(payload.resultVisibility),
          restoredResults,
        ),
      );
    },
    [],
  );

  return {
    results,
    selected,
    activeGroup,
    resultVisibility,
    checkDone,
    editorialSheet,
    totalFindings,
    clearAllCheckState,
    restoreFromSession,
    clearTocCheckState,
    runCheck,
    goToPage,
    selectGroup,
    selectPageInGroup,
    selectInstance,
    isGroupVisible,
    toggleGroupVisibility,
    toggleInstanceVisibility,
    isInstanceVisible: checkInstanceVisible,
    groupVisibilityMode,
    visibleInstanceCount,
    isGroupSelected,
    countVisibleOnPage,
    syncSelection,
  };
}
