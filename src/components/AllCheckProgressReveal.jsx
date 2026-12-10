import ResultsCategoryFolder, {
  ResultsCategoryMeta,
} from './ResultsCategoryFolder.jsx';
import { ResultFindingsCountCircle } from './CheckResultSummaryContent.jsx';

/**
 * 자동 검수 중 — ①~⑤ 탭은 처음부터 모두 두고, 끝난 칸만 건수(숫자)를 붙인다.
 * @param {{
 *   steps?: Array<{ id: string, number: number, label: string, tone?: string }>,
 *   statuses?: Array<'pending' | 'running' | 'done' | 'deferred'>,
 *   counts?: Partial<Record<string, number>>,
 * }} props
 */
export default function AllCheckProgressReveal({
  steps = [],
  statuses = [],
  counts = {},
}) {
  const list = steps ?? [];
  if (list.length === 0) return null;

  return (
    <div
      className="all-check-progress-reveal"
      role="status"
      aria-live="polite"
      aria-label="검수 진행"
    >
      {list.map((step, index) => {
        const status = statuses[index] ?? 'pending';
        const done = status === 'done';
        const count = counts?.[step.id];
        const showCount = done && typeof count === 'number';
        return (
          <ResultsCategoryFolder
            key={step.id}
            id={step.id}
            number={step.number}
            label={step.label}
            className={[
              'all-check-progress-reveal__step',
              `all-check-progress-reveal__step--${step.tone ?? step.id}`,
              `all-check-progress-reveal__step--${status}`,
            ].join(' ')}
            meta={
              showCount ? (
                <ResultsCategoryMeta
                  findings={
                    <ResultFindingsCountCircle
                      count={count}
                      className="results-category__findings"
                      ariaLabel={`${count}건`}
                    />
                  }
                />
              ) : null
            }
          />
        );
      })}
    </div>
  );
}
