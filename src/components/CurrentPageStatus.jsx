/**
 * @param {{ visibleOnCurrentPage: number }} props
 */
export function CurrentPageFindingText({ visibleOnCurrentPage }) {
  return (
    <span className="current-page-status__findings">
      <span className="current-page-status__findings-label">현재 페이지의 발견</span>{' '}
      <span
        className="result-findings-count-circle current-page-status__findings-count"
        aria-label={`${visibleOnCurrentPage}건`}
      >
        {visibleOnCurrentPage}
      </span>
    </span>
  );
}

/**
 * @param {{
 *   currentPage: number,
 *   visibleOnCurrentPage: number,
 *   formatPageLabel?: (systemPage: number) => string,
 *   tone?: 'builtin' | 'caution' | 'consistency',
 *   mode?: 'criteria' | 'toc',
 *   printedPagesActive?: boolean,
 *   className?: string,
 * }} props
 */
export default function CurrentPageStatus({
  visibleOnCurrentPage,
  tone = 'builtin',
  mode = 'criteria',
  className = '',
}) {
  const hasFindings = visibleOnCurrentPage > 0;

  return (
    <p
      className={[
        'current-page-status',
        hasFindings ? 'current-page-status--has-findings' : '',
        `current-page-status--tone-${tone}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {mode === 'toc' ? (
        visibleOnCurrentPage <= 0 ? (
          <>현재 페이지에는 목차 항목이 없습니다</>
        ) : (
          <>
            현재 페이지에 목차 항목{' '}
            <span className="current-page-status__criterion-hit-num">
              {visibleOnCurrentPage}
            </span>
            건
          </>
        )
      ) : (
        <CurrentPageFindingText visibleOnCurrentPage={visibleOnCurrentPage} />
      )}
    </p>
  );
}
