import { CHECK_BUSY_ELLIPSIS } from '../utils/main-screen-helpers.js';
import ResultsCategoryFolder, {
  ResultsCategoryWaitingMeta,
} from './ResultsCategoryFolder.jsx';

/**
 * 자동 검수 중 — 끝난 칸만 번호 순으로 왼쪽 탭에 올린다(결과 미리보기 전 궁금증).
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
  if (doneSteps.length === 0) {
    return (
      <p className="hint all-check-progress-reveal__empty" role="status">
        {CHECK_BUSY_ELLIPSIS}
      </p>
    );
  }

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
          meta={
            <ResultsCategoryWaitingMeta>
              {CHECK_BUSY_ELLIPSIS}
            </ResultsCategoryWaitingMeta>
          }
        >
          <p className="hint all-check-progress-reveal__tease">
            {CHECK_BUSY_ELLIPSIS}
          </p>
        </ResultsCategoryFolder>
      ))}
    </div>
  );
}
