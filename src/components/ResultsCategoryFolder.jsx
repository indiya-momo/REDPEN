import DetailsChevron, { detailsOpenOnceRef } from './DetailsChevron.jsx';

/**
 * 자동 검수 칸 껍데기 — 검수 후 결과창 마크업이 기준.
 * 검수 전·후 모두 이 컴포넌트를 쓰고, 헤더 오른쪽·안쪽만 바꿔 넣는다.
 *
 * @param {{
 *   id: string,
 *   number?: number,
 *   label: import('react').ReactNode,
 *   extraLabel?: import('react').ReactNode,
 *   selectAll?: import('react').ReactNode,
 *   meta?: import('react').ReactNode,
 *   defaultOpen?: boolean,
 *   detailsId?: string,
 *   className?: string,
 *   summaryProps?: import('react').HTMLAttributes<HTMLElement>,
 *   children?: import('react').ReactNode,
 * }} props
 */
export default function ResultsCategoryFolder({
  id,
  number,
  label,
  extraLabel = null,
  selectAll = null,
  meta = null,
  defaultOpen = false,
  detailsId,
  className = '',
  summaryProps,
  children,
}) {
  return (
    <details
      id={detailsId}
      className={['results-category', `results-category--${id}`, className]
        .filter(Boolean)
        .join(' ')}
      ref={detailsOpenOnceRef(defaultOpen)}
    >
      <summary
        className="results-category__summary panel-criteria-heading"
        {...summaryProps}
      >
        <DetailsChevron />
        {selectAll}
        {number ? (
          <span className="results-category__num" aria-hidden="true">
            {number}
          </span>
        ) : null}
        <span className="results-category__label">
          {label}
          {extraLabel}
        </span>
        {meta}
      </summary>
      {children}
    </details>
  );
}

/**
 * 결과창 헤더 오른쪽 — N기준 · 발견 원.
 *
 * @param {{
 *   criteriaCount: number | string,
 *   criteriaUnit?: string,
 *   findings?: import('react').ReactNode,
 * }} props
 */
export function ResultsCategoryMeta({
  criteriaCount,
  criteriaUnit = '기준',
  findings = null,
}) {
  return (
    <span className="results-category__meta results-findings-meta">
      <span className="results-findings-meta__label">
        <span className="results-category__criteria-num">{criteriaCount}</span>
        <span className="results-category__criteria-unit">{criteriaUnit}</span>
      </span>
      {findings}
    </span>
  );
}

/**
 * 검수 전 헤더 오른쪽 — 주 기준 링크 · 붙여쓰기 · 띄어쓰기.
 *
 * @param {{ children: import('react').ReactNode }} props
 */
export function ResultsCategoryWaitingMeta({ children }) {
  return (
    <span className="results-category__meta results-category__meta--waiting">
      {children}
    </span>
  );
}
