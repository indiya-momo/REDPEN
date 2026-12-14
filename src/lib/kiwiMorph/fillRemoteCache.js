/**
 * 형태소 캐시 채우기 — 검수 1회 고정 엔진만 호출.
 * kiwi 도중 실패·시간 초과면 바른으로 채우지 않고 재시작 표시만 남긴다.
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
import { getKiwiInstance } from './runtime.js';
import { prefetchKiwiAnalyze } from './serverRunner.js';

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
        .filter(Boolean),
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
  if (missing.length && allowBareun) {
    stored += await prefetchBareun(missing, prefetchOpts).catch(() => 0);
    missing = unique.filter((t) => !hasTokens(t));
  }
  if (!localReady && missing.length > 0 && !isMorphEngineRestartNeeded()) {
    markMorphConnectionFailure();
  }
  return stored;
}
