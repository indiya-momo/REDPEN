import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import CurrentPageStatus from './CurrentPageStatus.jsx';
import FaqFabButton from './FaqFabButton.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import PdfThumbnailStrip from './PdfThumbnailStrip.jsx';
import PrintedPageMatchControl from './PrintedPageMatchControl.jsx';

/**
 * @param {{
 *   currentPage: number,
 *   numPages: number,
 *   onGoToPage: (page: number) => void,
 *   onGoPrevPage?: () => void,
 *   onGoNextPage?: () => void,
 *   canGoPrevPage?: boolean,
 *   canGoNextPage?: boolean,
 *   spreadNav?: boolean,
 *   pdf?: import('pdfjs-dist').PDFDocumentProxy | null,
 *   formatPageLabel?: (systemPage: number) => string,
 *   thumbStripOpen?: boolean,
 *   onToggleThumbStrip?: () => void,
 *   printedPagesEnabled?: boolean,
 *   printedPagesActive?: boolean,
 *   formatPageText?: (systemPage: number) => string,
 *   toSystemPageFromInput?: (raw: string) => number | null,
 *   pageMatch?: {
 *     currentSystemPage: number,
 *     active: boolean,
 *     currentPrintedLabel: string,
 *     previewPrintedLabel?: string,
 *     firstPageSingle: boolean,
 *     onFirstPageSingleChange: (v: boolean) => void,
 *     onCalibrateFromInput: (raw: string, isSpread: boolean) => void,
 *     onCalibratePress?: () => void,
 *     twoPageViewEnabled?: boolean,
 *     onTwoPageViewChange?: (v: boolean) => void,
 *     twoPageLayout?: string,
 *     twoPageLayoutOverride?: string,
 *     onTwoPageLayoutOverrideChange?: (v: string) => void,
 *     guideSpotlight?: boolean,
 *   } | null,
 *   pageStatus?: {
 *     currentPage: number,
 *     visibleOnCurrentPage: number,
 *     formatPageLabel?: (systemPage: number) => string,
 *     tone?: 'builtin' | 'caution' | 'consistency',
 *     mode?: 'criteria' | 'toc',
 *     printedPagesActive?: boolean,
 *   } | null,
 *   showHighlightLegend?: boolean,
 * }} props
 */
const HIGHLIGHT_LEGEND_ITEMS = [
  ['spelling', '맞춤법'],
  ['loanword', '외래어'],
  ['caution', '편집자 검토'],
  ['auxiliary', '본·보조용언'],
  ['consistency', '표기 통일'],
];

export default function PdfPreviewBar({
  currentPage,
  numPages,
  onGoToPage,
  onGoPrevPage,
  onGoNextPage,
  canGoPrevPage,
  canGoNextPage,
  spreadNav = false,
  pdf = null,
  formatPageLabel = (n) => String(n),
  thumbStripOpen = true,
  onToggleThumbStrip,
  printedPagesEnabled = false,
  printedPagesActive = false,
  formatPageText = (n) => String(n),
  toSystemPageFromInput = () => null,
  pageMatch = null,
  pageStatus = null,
  toolbox = null,
  showHighlightLegend = false,
}) {
  const displayCurrent = formatPageText(currentPage);
  const displayTotal = formatPageText(numPages);
  const [value, setValue] = useState(displayCurrent);

  useEffect(() => {
    setValue(displayCurrent);
  }, [displayCurrent]);

  function submit() {
    const trimmed = value.trim();
    if (!trimmed) {
      setValue(displayCurrent);
      return;
    }

    if (printedPagesEnabled) {
      const systemPage = toSystemPageFromInput(trimmed);
      if (systemPage == null) {
        setValue(displayCurrent);
        return;
      }
      onGoToPage(systemPage);
      setValue(formatPageText(systemPage));
      return;
    }

    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed)) {
      setValue(displayCurrent);
      return;
    }
    const page = Math.min(numPages, Math.max(1, parsed));
    onGoToPage(page);
    setValue(formatPageText(page));
  }

  return (
    <div className="pdf-preview-dock">
      <FaqFabButton />

      <div
        className={`pdf-preview-bar${
          !thumbStripOpen ? ' pdf-preview-bar--chrome-only' : ''
        }`}
      >
        <div className="pdf-preview-bar__toolbar">
          {toolbox ? (
            <div className="pdf-preview-bar__status-col">{toolbox}</div>
          ) : showHighlightLegend ? (
            <div className="pdf-preview-bar__status-col">
              <nav className="pdf-highlight-legend" aria-label="원고 하이라이트 범례">
                {HIGHLIGHT_LEGEND_ITEMS.map(([tone, label]) => (
                  <span key={tone} className="pdf-highlight-legend__item">
                    <span
                      className={`pdf-highlight-legend__swatch pdf-highlight-legend__swatch--${tone}`}
                      aria-hidden="true"
                    />
                    {label}
                  </span>
                ))}
              </nav>
            </div>
          ) : null}

          <div
            className="pdf-preview-bar__jump-row"
            role="navigation"
            aria-label="페이지 이동"
          >
            <div className="pdf-preview-bar__jump-lead">
              <CriteriaHoverTip tip={spreadNav ? '이전 펼침면' : '이전 페이지'}>
                <button
                  type="button"
                  className="pdf-preview-bar__nav pdf-preview-bar__nav--prev"
                  disabled={
                    canGoPrevPage == null ? currentPage <= 1 : !canGoPrevPage
                  }
                  onClick={() =>
                    onGoPrevPage
                      ? onGoPrevPage()
                      : onGoToPage(currentPage - 1)
                  }
                  aria-label={spreadNav ? '이전 펼침면' : '이전 페이지'}
                >
                  ◀
                </button>
              </CriteriaHoverTip>
              <form
                className="pdf-preview-bar__jump"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <label className="sr-only" htmlFor="pdf-page-jump-input">
                  {printedPagesEnabled ? '현재 인쇄 쪽수' : '현재 페이지'}
                </label>
                <input
                  id="pdf-page-jump-input"
                  type={printedPagesEnabled ? 'text' : 'number'}
                  inputMode={printedPagesEnabled ? 'text' : 'numeric'}
                  className={`pdf-preview-bar__input pdf-preview-bar__jump-input${
                    printedPagesEnabled ? ' pdf-preview-bar__input--spread' : ''
                  }`}
                  min={printedPagesEnabled ? undefined : 1}
                  max={printedPagesEnabled ? undefined : numPages}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  aria-label={
                    printedPagesEnabled
                      ? printedPagesActive
                        ? '인쇄 쪽수 입력 (예: 6-7). 입력 후 엔터로 이동'
                        : '인쇄 쪽수 입력 (보정 전: 6-7 등으로 이동 가능). 입력 후 엔터로 이동'
                      : `페이지 1–${numPages}. 입력 후 엔터로 이동`
                  }
                />
              </form>
            </div>
            <span className="pdf-preview-bar__slash" aria-hidden="true">
              /
            </span>
            <div className="pdf-preview-bar__jump-trail">
              <span className="pdf-preview-bar__total">{displayTotal}</span>
              <CriteriaHoverTip tip={spreadNav ? '다음 펼침면' : '다음 페이지'}>
                <button
                  type="button"
                  className="pdf-preview-bar__nav pdf-preview-bar__nav--next"
                  disabled={
                    canGoNextPage == null
                      ? currentPage >= numPages
                      : !canGoNextPage
                  }
                  onClick={() =>
                    onGoNextPage
                      ? onGoNextPage()
                      : onGoToPage(currentPage + 1)
                  }
                  aria-label={spreadNav ? '다음 펼침면' : '다음 페이지'}
                >
                  ▶
                </button>
              </CriteriaHoverTip>
            </div>
          </div>

          <div className="pdf-preview-bar__actions-col">
            {pageStatus ? (
              <CurrentPageStatus
                {...pageStatus}
                className="current-page-status--in-preview-bar"
              />
            ) : null}
            {pageMatch ? <PrintedPageMatchControl {...pageMatch} /> : null}
            {onToggleThumbStrip ? (
              <CriteriaHoverTip
                tip={thumbStripOpen ? '미리보기 숨기기' : '썸네일 미리보기'}
              >
                <button
                  type="button"
                  className={`pdf-work-pane__aux-btn pdf-work-pane__aux-btn--icon pdf-preview-bar__toggle${
                    thumbStripOpen ? ' pdf-preview-bar__toggle--open' : ''
                  }`}
                  onClick={onToggleThumbStrip}
                  aria-expanded={thumbStripOpen}
                  aria-controls="pdf-thumb-strip"
                  aria-label={thumbStripOpen ? '미리보기 숨기기' : '썸네일 미리보기'}
                >
                  {thumbStripOpen ? (
                    <EyeOff size={16} aria-hidden />
                  ) : (
                    <Eye size={16} aria-hidden />
                  )}
                </button>
              </CriteriaHoverTip>
            ) : null}
          </div>
        </div>

        {toolbox && showHighlightLegend ? (
          <nav className="pdf-highlight-legend" aria-label="원고 하이라이트 범례">
            {HIGHLIGHT_LEGEND_ITEMS.map(([tone, label]) => (
              <span key={tone} className="pdf-highlight-legend__item">
                <span
                  className={`pdf-highlight-legend__swatch pdf-highlight-legend__swatch--${tone}`}
                  aria-hidden="true"
                />
                {label}
              </span>
            ))}
          </nav>
        ) : null}

        {pdf ? (
          <div
            className={`pdf-preview-bar__strip-shell${
              thumbStripOpen ? '' : ' pdf-preview-bar__strip-shell--collapsed'
            }`}
          >
            <PdfThumbnailStrip
              pdf={pdf}
              currentPage={currentPage}
              onSelectPage={onGoToPage}
              formatPageLabel={formatPageLabel}
              idle={!thumbStripOpen}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
