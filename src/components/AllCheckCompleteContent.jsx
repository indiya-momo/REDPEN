/**
 * 자동 검수 완료 팝업 — 결과창 「전체 발견」·묶음 칩과 같은 표시·css.
 */
import { ResultFindingsCountCircle } from './CheckResultSummaryContent.jsx';
import { formatResultBundleChipText } from '../lib/resultBundleChips.js';

/**
 * @param {{
 *   totalFindings: number,
 *   chips: Array<{ id: string, findingsCount: number }>,
 *   extraMessage?: string,
 * }} props
 */
export default function AllCheckCompleteContent({
  totalFindings,
  chips,
  extraMessage,
}) {
  return (
    <div className="app-dialog__all-check-summary">
      <div className="results-header results-header--total-only">
        <span className="results-header__total-findings results-findings-meta">
          <span className="results-findings-meta__label">전체 발견</span>
          <ResultFindingsCountCircle
            count={totalFindings}
            className="results-header__total-count"
            ariaLabel={`전체 발견 ${totalFindings}`}
          />
        </span>
      </div>
      {chips.length > 0 ? (
        <div className="results-bundle-chips" aria-label="결과 묶음">
          {chips.map((chip) => (
            <span
              key={chip.id}
              className={`results-bundle-chip results-bundle-chip--${chip.id}`}
            >
              {formatResultBundleChipText(chip.id, chip.findingsCount)}
            </span>
          ))}
        </div>
      ) : null}
      {extraMessage ? (
        <p className="app-dialog__all-check-note">{extraMessage}</p>
      ) : null}
    </div>
  );
}
