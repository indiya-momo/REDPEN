import PageMatchIcon from '../../components/PageMatchIcon.jsx';
import PanelSectionRunButton from '../../components/PanelSectionRunButton.jsx';

/**
 * 저장된 「처음-끝」 문자열을 칸 둘로 나눈다. 칸에는 숫자만 둔다.
 * @param {string} value
 */
function splitTocPageRange(value) {
  const raw = String(value ?? '').trim();
  const range = raw.match(/^(\d+)\s*[-–—~～]\s*(\d+)$/);
  if (range) return { from: range[1], to: range[2] };
  const one = raw.match(/^(\d+)$/);
  if (one) return { from: one[1], to: '' };
  return { from: '', to: '' };
}

/**
 * @param {string} from
 * @param {string} to
 */
function joinTocPageRange(from, to) {
  if (from && to) return `${from}-${to}`;
  return from || to;
}

/**
 * @param {string} value
 */
function digitsOnly(value) {
  return String(value).replace(/\D/g, '');
}

/**
 * 일관성 패널에 embedded 되는 목차 · 본문 설정 (standalone 탭 UI는 사용하지 않음)
 * @param {{
 *   tocBodyExcludePages?: string,
 *   onTocBodyExcludePagesChange?: (value: string) => void,
 *   tocBodyTotalPages?: string,
 *   onTocBodyTotalPagesChange?: (value: string) => void,
 *   tocBodyStartPage?: string,
 *   onTocBodyStartPageChange?: (value: string) => void,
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
  tocBodyStartPage = '',
  onTocBodyStartPageChange = () => {},
  onRunCheck,
  hasPdf = false,
  isProcessing = false,
  checkQuotaBlocked = false,
  children = null,
}) {
  const canRunCheck = hasPdf && !isProcessing && !checkQuotaBlocked;
  const tocRange = splitTocPageRange(tocBodyExcludePages);
  const setTocRange = (from, to) => {
    onTocBodyExcludePagesChange(joinTocPageRange(digitsOnly(from), digitsOnly(to)));
  };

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
          편집배열표 & 목차 - 본문 일치 확인
          <span className="consistency-toc-section__dev-badge">개발중</span>
        </p>
        <PanelSectionRunButton
          label="확인"
          className="panel-section-run-btn--primary"
          processingLabel="확인중"
          onClick={onRunCheck}
          disabled={!canRunCheck}
          isProcessing={isProcessing}
        />
      </div>

      <p className="hint consistency-toc-section__hint">
        편집배열표 작성 후 목차 - 본문 일치를 확인합니다. 원고창 하단{' '}
        <span className="pdf-work-pane__aux-btn printed-page-match__trigger">
          <PageMatchIcon size={16} className="printed-page-match__icon" />
          <span>페이지 맞추기</span>
        </span>
        를 진행 후 <span className="consistency-toc-section__same">동일한</span> 페이지를 입력하세요. ※이미지로 제작된 폰트는 인식 불가
      </p>

      <div className="consistency-toc-section__page-fields">
        <label className="consistency-toc-section__page-field">
          시작 페이지
          <input
            type="text"
            className="consistency-toc-section__exclude-pages-input consistency-toc-section__exclude-pages-input--half"
            value={tocBodyStartPage}
            onChange={(e) => onTocBodyStartPageChange(e.target.value)}
            aria-label="시작 페이지"
            autoComplete="off"
          />
        </label>
        <div className="consistency-toc-section__page-field">
          <span>목차 페이지(처음-끝)</span>
          <span className="consistency-toc-section__page-range">
            <input
              type="text"
              inputMode="numeric"
              className="consistency-toc-section__exclude-pages-input consistency-toc-section__exclude-pages-input--half"
              value={tocRange.from}
              onChange={(e) => setTocRange(e.target.value, tocRange.to)}
              aria-label="목차 페이지 처음"
              autoComplete="off"
            />
            <span className="consistency-toc-section__page-range-dash" aria-hidden="true">
              -
            </span>
            <input
              type="text"
              inputMode="numeric"
              className="consistency-toc-section__exclude-pages-input consistency-toc-section__exclude-pages-input--half"
              value={tocRange.to}
              onChange={(e) => setTocRange(tocRange.from, e.target.value)}
              aria-label="목차 페이지 끝"
              autoComplete="off"
            />
          </span>
        </div>
        <label className="consistency-toc-section__page-field">
          끝 페이지
          <input
            type="text"
            className="consistency-toc-section__exclude-pages-input consistency-toc-section__exclude-pages-input--half"
            value={tocBodyTotalPages}
            onChange={(e) => onTocBodyTotalPagesChange(e.target.value)}
            aria-label="끝 페이지"
            autoComplete="off"
          />
        </label>
      </div>
      {children}
    </section>
  );
}
