import { useCallback, useEffect, useMemo, useState } from 'react';
import { pdfPageDisplayKey } from '../lib/printedPageDisplay.js';
import {
  TWO_PAGE_LAYOUT_AUTO,
  loadTwoPageEnabled,
  loadTwoPageLayoutOverride,
  resolveLayoutMode,
  resolveVisibleSpread,
  saveTwoPageEnabled,
  saveTwoPageLayoutOverride,
  stepSpreadSystemPage,
} from '../lib/twoPageView.js';

/**
 * @param {{
 *   pdfFileName: string | null,
 *   numPages: number,
 *   currentPage: number,
 *   pageData?: import('../lib/pdfService.js').PageData | null,
 *   shift?: number | null,
 *   anchorPage?: number,
 *   firstPageSingle?: boolean,
 * }} options
 */
export function useTwoPageView({
  pdfFileName,
  numPages,
  currentPage,
  pageData = null,
  shift = null,
  anchorPage = 1,
  firstPageSingle = true,
}) {
  const [enabled, setEnabledState] = useState(() => loadTwoPageEnabled());
  const [layoutOverride, setLayoutOverrideState] = useState(
    TWO_PAGE_LAYOUT_AUTO,
  );

  const pdfKey = useMemo(
    () => (numPages > 0 ? pdfPageDisplayKey(pdfFileName, numPages) : null),
    [pdfFileName, numPages],
  );

  useEffect(() => {
    setLayoutOverrideState(loadTwoPageLayoutOverride(pdfKey));
  }, [pdfKey]);

  const setEnabled = useCallback((next) => {
    setEnabledState(next);
    saveTwoPageEnabled(next);
  }, []);

  const setLayoutOverride = useCallback(
    (next) => {
      setLayoutOverrideState(next);
      saveTwoPageLayoutOverride(pdfKey, next);
    },
    [pdfKey],
  );

  const spreadCtx = useMemo(
    () => ({
      enabled,
      systemPage: currentPage,
      numPages,
      layoutOverride,
      pageData,
      shift,
      anchorPage,
      firstPageSingle,
    }),
    [
      enabled,
      currentPage,
      numPages,
      layoutOverride,
      pageData,
      shift,
      anchorPage,
      firstPageSingle,
    ],
  );

  const visible = useMemo(
    () => resolveVisibleSpread(spreadCtx),
    [spreadCtx],
  );
  const layout = useMemo(
    () => resolveLayoutMode(layoutOverride, pageData),
    [layoutOverride, pageData],
  );

  const stepPage = useCallback(
    (delta) => stepSpreadSystemPage(currentPage, delta, spreadCtx),
    [currentPage, spreadCtx],
  );

  return {
    enabled,
    setEnabled,
    layoutOverride,
    setLayoutOverride,
    pair: visible.pair,
    layout,
    left: visible.left,
    right: visible.right,
    stepPage,
    canStepPrev: stepSpreadSystemPage(currentPage, -1, spreadCtx) !== currentPage,
    canStepNext: stepSpreadSystemPage(currentPage, 1, spreadCtx) !== currentPage,
  };
}
