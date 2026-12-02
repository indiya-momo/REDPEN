/**
 * 피드백 사용권 대기·등록 Callable.
 * 시각은 서버 Date.now()만 쓴다. 클라 nowMs는 보내지 않는다.
 */
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp, isFirebaseAuthConfigured } from './firebaseAuth.js';
import { registerDecemberPromoInFirestore } from './trialCouponStore.js';

const FUNCTIONS_REGION = 'us-central1';

function functionsClient() {
  if (!isFirebaseAuthConfigured || !firebaseApp) return null;
  return getFunctions(firebaseApp, FUNCTIONS_REGION);
}

function callableError(err, fallbackReason = 'error') {
  const code = String(err?.code ?? '');
  if (code.includes('unauthenticated')) {
    return { ok: false, reason: 'unauthenticated', message: err?.message };
  }
  const reason =
    typeof err?.details?.reason === 'string'
      ? err.details.reason
      : fallbackReason;
  return {
    ok: false,
    reason,
    message: typeof err?.message === 'string' ? err.message : '',
  };
}

function isCallableMissing(reason, message) {
  const blob = `${reason ?? ''} ${message ?? ''}`.toLowerCase();
  return /not-found|not_found|unavailable|internal/.test(blob);
}

/**
 * @param {string} uid
 * @returns {Promise<{ ok: true, already: boolean, eligibleAtMs: number } | { ok: false, reason: string, message?: string }>}
 */
export async function grantFeedbackUsageEligible(uid) {
  const id = String(uid ?? '').trim();
  if (!id) return { ok: false, reason: 'error' };
  const fns = functionsClient();
  if (!fns) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const fn = httpsCallable(fns, 'grantFeedbackUsageEligible');
    const result = await fn();
    const data = result?.data ?? {};
    if (data.ok !== true) return { ok: false, reason: 'error' };
    return {
      ok: true,
      already: data.already === true,
      eligibleAtMs: Number(data.eligibleAtMs) || 0,
    };
  } catch (err) {
    return callableError(err);
  }
}

/**
 * @param {string} uid
 * @returns {Promise<{ ok: true, already: boolean, registeredAtMs: number, endDayId: string | null } | { ok: false, reason: string, message?: string }>}
 */
/**
 * @param {string} uid
 * @param {string} code
 * @returns {Promise<{ ok: true, already: boolean, registeredAtMs: number, endDayId: string | null } | { ok: false, reason: string, message?: string }>}
 */
export async function registerDecemberPromo(uid, code) {
  const id = String(uid ?? '').trim();
  if (!id) return { ok: false, reason: 'error' };
  const fns = functionsClient();
  if (!fns) {
    return registerDecemberPromoInFirestore(id, code);
  }
  try {
    const fn = httpsCallable(fns, 'registerDecemberPromo');
    const result = await fn({ code: String(code ?? '') });
    const data = result?.data ?? {};
    if (data.ok !== true) return { ok: false, reason: 'error' };
    return {
      ok: true,
      already: data.already === true,
      registeredAtMs: Number(data.registeredAtMs) || 0,
      endDayId: typeof data.endDayId === 'string' ? data.endDayId : null,
    };
  } catch (err) {
    const failed = callableError(err);
    if (isCallableMissing(failed.reason, failed.message)) {
      return registerDecemberPromoInFirestore(id, code);
    }
    return failed;
  }
}

export async function registerFeedbackUsage(uid) {
  const id = String(uid ?? '').trim();
  if (!id) return { ok: false, reason: 'error' };
  const fns = functionsClient();
  if (!fns) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const fn = httpsCallable(fns, 'registerFeedbackUsage');
    const result = await fn();
    const data = result?.data ?? {};
    if (data.ok !== true) return { ok: false, reason: 'error' };
    return {
      ok: true,
      already: data.already === true,
      registeredAtMs: Number(data.registeredAtMs) || 0,
      endDayId: typeof data.endDayId === 'string' ? data.endDayId : null,
    };
  } catch (err) {
    return callableError(err);
  }
}
