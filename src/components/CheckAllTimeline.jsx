import {
  ALL_CHECK_TIMELINE_STEPS,
  allCheckProgressCopy,
} from '../lib/allCheckEstimate.js';

/**
 * 검수 중 단계 타임라인. 문구는 소요 시간 한 줄과 진행 단계만.
 * @param {{
 *   estimatedMinutes: number,
 *   statuses: import('../lib/allCheckEstimate.js').AllCheckStepStatus[],
 *   runningIndex: number,
 * }} props
 */
export default function CheckAllTimeline({
  estimatedMinutes,
  statuses,
  runningIndex,
}) {
  const progress = allCheckProgressCopy(runningIndex);
  const barPercent = (progress.current / progress.total) * 100;

  return (
    <div className="check-all-timeline" role="status" aria-live="polite">
      <p className="check-all-timeline__title">검수 중입니다</p>
      <p className="check-all-timeline__eta">
        검수에는 약 [{estimatedMinutes}분] 정도가 소요될 것으로 예상됩니다.
      </p>
      <ol className="check-all-timeline__steps">
        {ALL_CHECK_TIMELINE_STEPS.map((step, index) => {
          const status = statuses[index] ?? (step.deferred ? 'deferred' : 'pending');
          const statusLabel =
            status === 'done'
              ? '완료'
              : status === 'running'
                ? '검수 중…'
                : status === 'deferred'
                  ? '따로 실행'
                  : '대기';
          return (
            <li
              key={step.id}
              className={`check-all-timeline__step check-all-timeline__step--${step.tone} check-all-timeline__step--${status} ${index % 2 === 1 ? 'check-all-timeline__step--down' : 'check-all-timeline__step--up'}`}
            >
              <span className="check-all-timeline__num" aria-hidden>
                {status === 'done' ? '✓' : step.number}
              </span>
              <span className="check-all-timeline__label">
                {step.number} {step.label}
              </span>
              <span className="check-all-timeline__state">{statusLabel}</span>
            </li>
          );
        })}
      </ol>
      <div
        className="check-all-timeline__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.current}
        aria-label={`${progress.current}/${progress.total} ${progress.label}`}
      >
        <span
          className="check-all-timeline__bar-fill"
          style={{ width: `${barPercent}%` }}
        />
      </div>
      <p className="check-all-timeline__progress">
        {progress.current}/{progress.total} {progress.label}
      </p>
    </div>
  );
}
