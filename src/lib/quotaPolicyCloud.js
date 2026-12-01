/**
 * 서버(Callable)에서 mode를 받는다.
 * 캐시가 만료되면 이전 mode를 재사용하지 않는다(모름).
 * Callable 실패 시 마지막 서버 시각 + performance.now() 경과로 보정한다.
 * 경과가 다음 정책 경계(프로모션 시작·끝, 반개구간)를 넘기면 limited.
 */
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp, isFirebaseAuthConfigured } from './firebaseAuth.js';
import {
  getQuotaPolicy,
  msUntilNextPolicyBoundary,
  nextKstMidnightUtcMs,
} from './quotaPolicy.js';

const FUNCTIONS_REGION = 'us-central1';
const CACHE_MAX_MS = 30_000;

/** @type {{ expireAtPerf: number, policy: { mode: import('./quotaPolicy.js').QuotaMode, serverNowMs: number } } | null} */
let cache = null;

/** @type {{ serverNowMs: number, perfNow: number, maxElapsedMs: number } | null} */
let lastSample = null;

function readNowPerf() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : 0;
}

function rememberSample(serverNowMs) {
  lastSample = {
    serverNowMs,
    perfNow: readNowPerf(),
    maxElapsedMs: msUntilNextPolicyBoundary(serverNowMs),
  };
}

function rememberCache(policy) {
  const ttl = Math.min(
    CACHE_MAX_MS,
    Math.max(0, nextKstMidnightUtcMs(policy.serverNowMs) - policy.serverNowMs),
  );
  if (ttl <= 0) {
    cache = null;
    return;
  }
  cache = { expireAtPerf: readNowPerf() + ttl, policy };
}

function estimateFromSample() {
  if (!lastSample) return null;
  const elapsed = readNowPerf() - lastSample.perfNow;
  if (!(elapsed >= 0) || elapsed > lastSample.maxElapsedMs) return null;
  const serverNowMs = lastSample.serverNowMs + elapsed;
  return {
    mode: getQuotaPolicy(serverNowMs).mode,
    serverNowMs,
  };
}

function unknownLimited() {
  const estimated = estimateFromSample();
  if (estimated) return estimated;
  return {
    mode: 'limited',
    serverNowMs: lastSample?.serverNowMs ?? 0,
  };
}

/**
 * @returns {Promise<{ mode: import('./quotaPolicy.js').QuotaMode, serverNowMs: number }>}
 */
export async function fetchQuotaPolicy() {
  const perf = readNowPerf();
  if (cache && perf < cache.expireAtPerf) {
    return cache.policy;
  }
  cache = null;

  if (!isFirebaseAuthConfigured || !firebaseApp) {
    const now = Date.now();
    const policy = {
      mode: getQuotaPolicy(now).mode,
      serverNowMs: now,
    };
    rememberSample(now);
    rememberCache(policy);
    return policy;
  }

  try {
    const fn = httpsCallable(
      getFunctions(firebaseApp, FUNCTIONS_REGION),
      'getQuotaPolicy',
    );
    const result = await fn();
    const data = result?.data ?? {};
    const mode =
      data.mode === 'dev'
        ? 'dev'
        : data.mode === 'limited' || data.mode === 'promo_unlimited'
          ? 'limited'
          : unknownLimited().mode;
    const serverNowMs =
      typeof data.serverNowMs === 'number'
        ? data.serverNowMs
        : unknownLimited().serverNowMs;
    const policy = { mode, serverNowMs };
    rememberSample(serverNowMs);
    rememberCache(policy);
    return policy;
  } catch {
    return unknownLimited();
  }
}

export function clearQuotaPolicyCache() {
  cache = null;
  lastSample = null;
}
