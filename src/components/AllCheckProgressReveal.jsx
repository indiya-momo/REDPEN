import ResultsCategoryFolder from './ResultsCategoryFolder.jsx';

/**
 * 자동 검수 중 — 끝난 칸만 번호·이름 순으로 왼쪽 탭에 올린다.
 * (진행 중·대기 칸은 올리지 않는다.)
 * @param {{
 *   steps?: Array<{ id: string, number: number, label: string, tone?: string }>,
 *   statuses?: Array<'pending' | 'running' | 'done' | 'deferred'>,
 * }} props
 */
export default function AllCheckProgressReveal({
  steps = [],
  statuses = [],
}) {
  const doneSteps = (steps ?? []).filter((_, index) => statuses[index] === 'done');
  if (doneSteps.length === 0) return null;

  return (
    <div
      className="all-check-progress-reveal"
      role="status"
      aria-live="polite"
      aria-label="검수 진행"
    >
      {doneSteps.map((step) => (
        <ResultsCategoryFolder
          key={step.id}
          id={step.id}
          number={step.number}
          label={step.label}
          className={`all-check-progress-reveal__step all-check-progress-reveal__step--${step.tone ?? step.id}`}
        />
      ))}
    </div>
  );
}
