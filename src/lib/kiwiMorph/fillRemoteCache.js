/**
 * 형태소 캐시 채우기 — 로컬 Kiwi → Kiwi 서버 → 바른 순.
 * 로컬이 ready여도 토큰이 비면 바른으로 채운다.
 * 로컬 Kiwi 없이 채운 뒤에도 비는 어절이 있으면 전역 실패 표시.
 */
import { prefetchBareunAnalyze } from '../bareunMorph/prefetch.js';
import { analyzeLine } from './analyze.js';
import { markMorphConnectionFailure } from './morphConnectionGate.js';
import { getKiwiInstance } from './runtime.js';
import { prefetchKiwiAnalyze } from './serverRunner.js';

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

  let missing = unique.filter((t) => !hasTokens(t));
  let stored = 0;
  // 로컬 ready여도 토큰이 비는 어절은 서버 Kiwi로 채운다(붙임 표면 등).
  if (missing.length) {
    stored += await prefetchKiwi(missing, prefetchOpts).catch(() => 0);
    missing = unique.filter((t) => !hasTokens(t));
  }
  if (missing.length) {
    stored += await prefetchBareun(missing, prefetchOpts).catch(() => 0);
    missing = unique.filter((t) => !hasTokens(t));
  }
  // 로컬 Kiwi 없는데 채운 뒤에도 비면 — 일부만 채워진 경우 포함.
  if (!localReady && missing.length > 0) {
    markMorphConnectionFailure();
  }
  return stored;
}
