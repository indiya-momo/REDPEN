import { useEffect, useState } from 'react';
import {
  ALL_CHECK_TIMELINE_STEPS,
  allCheckBarSegmentMs,
  allCheckEtaCopy,
  allCheckProgressCopy,
} from '../lib/allCheckEstimate.js';
import pdfFullIcon from '../assets/momo/pdf-full.png';
import { UNIFY_FIND_LOADING_STEP_MS } from '../lib/unifyFindLoadingStepMs.js';

const PRIVACY_TEXT = '원고는 브라우저에 있으며, 서버로 전송되지 않습니다';

/** 칸이 끝나기 전에는 끝까지 채우지 않음 */
const SEGMENT_FILL_CAP = 0.96;

/**
 * 검수 중 단계 타임라인. 모모 로딩·제목·전송 안내·소요 시간·진행 단계.
 * @param {{
 *   estimatedMinutes: number,
 *   pageCount?: number,
 *   steps?: import('../lib/allCheckEstimate.js').AllCheckStepDef[],
 *   statuses: import('../lib/allCheckEstimate.js').AllCheckStepStatus[],
 *   runningIndex: number,
 * }} props
 */
export default function CheckAllTimeline({
  estimatedMinutes,
  pageCount = 0,
  steps = ALL_CHECK_TIMELINE_STEPS,
  statuses,
  runningIndex,
}) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  const progress = allCheckProgressCopy(runningIndex, list);
  const allDone = statuses.every(
    (status) => status === 'done' || status === 'deferred',
  );
  const [barPercent, setBarPercent] = useState(() =>
    progress.total > 0 ? (runningIndex / progress.total) * 100 : 0,
  );
  const privacyChars = Math.max(1, PRIVACY_TEXT.length);
  const privacyTypeMs = privacyChars * UNIFY_FIND_LOADING_STEP_MS;

  useEffect(() => {
    if (allDone) {
      setBarPercent(100);
      return;
    }
    const total = progress.total;
    if (!(total > 0)) {
      setBarPercent(0);
      return;
    }
    const start = (runningIndex / total) * 100;
    const end = ((runningIndex + 1) / total) * 100;
    const cap = start + (end - start) * SEGMENT_FILL_CAP;
    const duration = allCheckBarSegmentMs(runningIndex, pageCount, list);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setBarPercent(start);
    if (!(duration > 0) || reduced) {
      setBarPercent(cap);
      return;
    }

    let raf = 0;
    const started = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - started) / duration);
      setBarPercent(start + (cap - start) * t);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [allDone, list, pageCount, progress.total, runningIndex]);

  return (
    <div className="check-all-timeline" role="status" aria-live="polite">
      <div className="check-all-timeline__momo">
        <img src={pdfFullIcon} alt="" />
      </div>
      <p className="check-all-timeline__title">모모는 검수중</p>
      <p className="check-all-timeline__privacy" aria-label={PRIVACY_TEXT}>
        <span className="check-all-timeline__privacy-type" aria-hidden="true">
          {PRIVACY_TEXT}
          <span
            className="check-all-timeline__privacy-veil"
            style={{
              animationDuration: `${privacyTypeMs}ms`,
              animationTimingFunction: `steps(${privacyChars}, end)`,
            }}
          />
        </span>
      </p>
      <p className="check-all-timeline__eta">
        {allCheckEtaCopy(estimatedMinutes)}
      </p>
      <ol className="check-all-timeline__steps">
        {list.map((step, index) => {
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
        aria-valuemax={100}
        aria-valuenow={Math.round(barPercent)}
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
