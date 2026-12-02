/**
 * 서버(Callable)에서 mode를 받는다.
 * 캐시가 만료되면 이전 mode를 재사용하지 않는다(모름).
 * Callable 실패 시 마지막 서버 시각 + performance.now() 경과로 보정한다.
 * 경과가 다음 정책 경계(프로모션 시작·끝, 반개구간)를 넘기면 limited.
 * getQuotaPolicy 함수가 없으면 기기 시각으로 바로 받는다(다운로드가 기다리지 않게).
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
const CALLABLE_WAIT_MS = 2_500;

/** @type {{ expireAtPerf: number, policy: { mode: import('./quotaPolicy.js').QuotaMode, serverNowMs: number } } | null} */
let cache = null;

/** @type {{ serverNowMs: number, perfNow: number, maxElapsedMs: number } | null} */
let lastSample = null;

/** Callable이 없거나 시간 초과면 같은 세션에서 다시 기다리지 않는다. */
let callableUnavailable = false;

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

function deviceNowPolicy() {
  const now = Date.now();
  return {
    mode: getQuotaPolicy(now).mode,
    serverNowMs: now,
  };
}

function unknownLimited() {
  const estimated = estimateFromSample();
  if (estimated) return estimated;
  return deviceNowPolicy();
}

/**
 * @param {Promise<unknown>} promise
 * @param {number} ms
 */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('quota-policy-timeout'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function storePolicy(policy) {
  if (typeof policy.serverNowMs === 'number' && policy.serverNowMs > 0) {
    rememberSample(policy.serverNowMs);
    rememberCache(policy);
  }
  return policy;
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

  if (!isFirebaseAuthConfigured || !firebaseApp || callableUnavailable) {
    return storePolicy(deviceNowPolicy());
  }

  try {
    const fn = httpsCallable(
      getFunctions(firebaseApp, FUNCTIONS_REGION),
      'getQuotaPolicy',
    );
    const result = await withTimeout(fn(), CALLABLE_WAIT_MS);
    const data = result?.data ?? {};
    const fallback = unknownLimited();
    const mode =
      data.mode === 'dev'
        ? 'dev'
        : data.mode === 'limited' || data.mode === 'promo_unlimited'
          ? 'limited'
          : fallback.mode;
    const serverNowMs =
      typeof data.serverNowMs === 'number' && data.serverNowMs > 0
        ? data.serverNowMs
        : fallback.serverNowMs;
    return storePolicy({ mode, serverNowMs });
  } catch {
    callableUnavailable = true;
    return storePolicy(unknownLimited());
  }
}

export function clearQuotaPolicyCache() {
  cache = null;
  lastSample = null;
  callableUnavailable = false;
}
