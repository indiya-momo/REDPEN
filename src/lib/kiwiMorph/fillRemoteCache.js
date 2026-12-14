/**
 * 형태소 캐시 채우기 — 검수 1회 고정 엔진만 호출.
 * kiwi 도중 실패·시간 초과면 바른으로 채우지 않고 재시작 표시만 남긴다.
 * kiwi 고정인데 응답 토큰이 빈 줄만 바른으로 한 번 더 채운다.
 * 고정이 없으면 예전처럼 Kiwi 서버 다음 바른.
 */
import { prefetchBareunAnalyze } from '../bareunMorph/prefetch.js';
import { analyzeLine } from './analyze.js';
import {
  getMorphEngineLock,
  isMorphEngineRestartNeeded,
  markMorphEngineRestart,
  setMorphEngineLock,
} from './morphEngineLock.js';
import { markMorphConnectionFailure } from './morphConnectionGate.js';
import { deleteRemoteAnalyze, getRemoteAnalyze } from './remoteCache.js';
import { getKiwiInstance } from './runtime.js';
import { prefetchKiwiAnalyze } from './serverRunner.js';
import { shouldAnalyzeWithKiwi } from './shouldAnalyze.js';

/**
 * @param {unknown} out
 * @returns {{ stored: number, abort: boolean }}
 */
function readPrefetchOut(out) {
  if (out && typeof out === 'object' && !Array.isArray(out)) {
    const o = /** @type {{ stored?: unknown, abort?: unknown }} */ (out);
    return {
      stored: Number(o.stored) || 0,
      abort: o.abort === true,
    };
  }
  return { stored: Number(out) || 0, abort: false };
}

/**
 * @param {string[]} texts
 * @param {{
 *   analyze?: typeof analyzeLine,
 *   maxMs?: number,
 *   morphPrefetchMaxMs?: number,
 *   prefetchKiwi?: typeof prefetchKiwiAnalyze,
 *   prefetchBareun?: typeof prefetchBareunAnalyze,
 * }} [opts]
 * @returns {Promise<number>}
 */
export async function fillMorphRemoteCache(texts, opts = {}) {
  if (isMorphEngineRestartNeeded()) return 0;

  const unique = [
    ...new Set(
      (texts ?? [])
        .map((t) => String(t ?? '').trim())
        .filter((t) => t && shouldAnalyzeWithKiwi(t)),
    ),
  ];
  if (!unique.length) return 0;

  const probe = opts.analyze ?? analyzeLine;
  /** @param {string} t */
  const hasTokens = (t) => {
    const r = probe(t);
    return Boolean(r && Array.isArray(r.tokens) && r.tokens.length > 0);
  };

  let localReady = false;
  try {
    localReady = Boolean(getKiwiInstance()?.ready?.());
  } catch {
    localReady = false;
  }

  const maxMs = opts.maxMs ?? opts.morphPrefetchMaxMs;
  const prefetchOpts = Number.isFinite(maxMs) ? { maxMs } : {};
  const prefetchKiwi = opts.prefetchKiwi ?? prefetchKiwiAnalyze;
  const prefetchBareun = opts.prefetchBareun ?? prefetchBareunAnalyze;
  const engine = getMorphEngineLock();
  const allowKiwi = engine !== 'bareun';
  const allowBareun = engine !== 'kiwi';

  const cachedBefore = new Set(
    unique.filter((t) => getRemoteAnalyze(t) != null),
  );
  let missing = unique.filter((t) => !hasTokens(t));
  let stored = 0;
  if (missing.length && allowKiwi) {
    let abort = false;
    try {
      const out = readPrefetchOut(
        await prefetchKiwi(missing, prefetchOpts),
      );
      stored += out.stored;
      abort = out.abort;
    } catch {
      abort = true;
    }
    if (engine === 'kiwi' && abort) {
      setMorphEngineLock('bareun');
      markMorphEngineRestart();
      return stored;
    }
    missing = unique.filter((t) => !hasTokens(t));
  }
  // 이번 검수에서 Kiwi가 빈 응답을 준 줄만 바른으로 한 번 더. 캐시의 빈 토큰은 재요청하지 않는다.
  if (missing.length && (allowBareun || engine === 'kiwi')) {
    for (const t of missing) {
      if (getRemoteAnalyze(t) != null && !cachedBefore.has(t)) {
        deleteRemoteAnalyze(t);
      }
    }
    const needBareun = missing.filter((t) => getRemoteAnalyze(t) == null);
    if (needBareun.length) {
      stored += await prefetchBareun(needBareun, prefetchOpts).catch(() => 0);
    }
    missing = unique.filter((t) => !hasTokens(t));
  }
  const stillUnanswered = unique.some(
    (t) => !hasTokens(t) && getRemoteAnalyze(t) == null,
  );
  if (!localReady && stillUnanswered && !isMorphEngineRestartNeeded()) {
    markMorphConnectionFailure();
  }
  return stored;
}
