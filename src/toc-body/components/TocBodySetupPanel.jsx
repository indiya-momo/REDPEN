import PanelSectionRunButton from '../../components/PanelSectionRunButton.jsx';

/**
 * 일관성 패널에 embedded 되는 목차 · 본문 설정 (standalone 탭 UI는 사용하지 않음)
 * @param {{
 *   tocBodyExcludePages?: string,
 *   onTocBodyExcludePagesChange?: (value: string) => void,
 *   tocBodyTotalPages?: string,
 *   onTocBodyTotalPagesChange?: (value: string) => void,
 *   printedPagesActive?: boolean,
 *   onRunCheck: () => void | Promise<void>,
 *   hasPdf?: boolean,
 *   isProcessing?: boolean,
 *   checkQuotaBlocked?: boolean,
 *   children?: import('react').ReactNode,
 * }} props
 */
export default function TocBodySetupPanel({
  tocBodyExcludePages = '',
  onTocBodyExcludePagesChange = () => {},
  tocBodyTotalPages = '',
  onTocBodyTotalPagesChange = () => {},
  onRunCheck,
  hasPdf = false,
  isProcessing = false,
  checkQuotaBlocked = false,
  children = null,
}) {
  const canRunCheck = hasPdf && !isProcessing && !checkQuotaBlocked;

  return (
    <section
      className="consistency-section-box consistency-toc-section"
      aria-labelledby="consistency-toc-heading"
    >
      <div className="consistency-toc-section__header">
        <p
          id="consistency-toc-heading"
          className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading"
        >
          목차 · 본문 일치 확인(개발중)
        </p>
        <PanelSectionRunButton
          label="검수"
          className="panel-section-run-btn--primary"
          processingLabel="검수 중…"
          onClick={onRunCheck}
          disabled={!canRunCheck}
          isProcessing={isProcessing}
        />
      </div>

      <p className="hint consistency-toc-section__hint">
        「페이지 맞추기」 를 먼저 진행해 주세요. 이를 바탕으로 목차와 본문,페이지가 일치하는지 확인합니다.
      </p>

      <div className="consistency-toc-section__page-fields">
        <label className="consistency-toc-section__page-field">
          목차 페이지
          <input
            type="text"
            className="consistency-toc-section__exclude-pages-input"
            value={tocBodyExcludePages}
            onChange={(e) => onTocBodyExcludePagesChange(e.target.value)}
            aria-label="목차 페이지"
            autoComplete="off"
          />
        </label>
        <label className="consistency-toc-section__page-field">
          전체 페이지
          <input
            type="text"
            className="consistency-toc-section__exclude-pages-input"
            value={tocBodyTotalPages}
            onChange={(e) => onTocBodyTotalPagesChange(e.target.value)}
            aria-label="전체 페이지"
            autoComplete="off"
          />
        </label>
      </div>
      {children}
    </section>
  );
}
