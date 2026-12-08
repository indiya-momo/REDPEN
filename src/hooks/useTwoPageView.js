import { useCallback, useEffect, useMemo, useState } from 'react';
import { isGuestBrowseActive } from '../lib/guestBrowseSession.js';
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
 *   shift?: number | null,
 *   anchorPage?: number,
 *   firstPageSingle?: boolean,
 * }} options
 */
export function useTwoPageView({
  pdfFileName,
  numPages,
  currentPage,
  shift = null,
  anchorPage = 1,
  firstPageSingle = true,
}) {
  // 둘러보기: 양면 보기 기본 끔 (회원 localStorage '1'을 물려받지 않음)
  const [enabled, setEnabledState] = useState(() =>
    isGuestBrowseActive() ? false : loadTwoPageEnabled(),
  );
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
    // 둘러보기 토글은 세션만 — 회원 기본값(localStorage)을 덮지 않음
    if (!isGuestBrowseActive()) saveTwoPageEnabled(next);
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
      shift,
      anchorPage,
      firstPageSingle,
    }),
    [
      enabled,
      currentPage,
      numPages,
      layoutOverride,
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
    () => resolveLayoutMode(layoutOverride),
    [layoutOverride],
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
