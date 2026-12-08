/**
 * 가입 7일 무제한·7일 쿠폰 목록 저장(Firestore betaDailyUsage/{uid} + 이 기기 캐시).
 * 날짜 계산은 trialCoupon.js, 동기 판단용 캐시는 trialCouponLocal.js.
 *
 * Firestore 칸(문서 betaDailyUsage/{uid}):
 *   trialFreePassStartedAtMs  가입 무제한 시작 시각(ms)
 *   trialCoupons              쿠폰 목록 [{ id, grantedDayId, activatedDayId }]
 *   trialCouponGrantedDayId   (옛 한 장) 쿠폰 받은 날
 *   trialCouponActivatedDayId (옛 한 장) 쿠폰 실행한 날
 */
import {
  doc,
  getFirestore,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { firebaseApp, isFirebaseAuthConfigured } from './firebaseAuth.js';
import {
  decideDecemberPromoClientRegister,
  decemberPromoRuleWrite,
  timestampToMs,
} from './decemberPromoRegister.js';
import {
  activateTrialCouponInState,
  alreadyHasEventListCode,
  appendTrialCoupon,
  canActivateCouponItem,
  firstActivatableCouponId,
  normalizeTrialState,
  planTrialGrant,
  registerEventListCouponInState,
} from './trialCoupon.js';
import { readLocalTrialState, writeLocalTrialState } from './trialCouponLocal.js';
import {
  isDecemberCampaignOpen,
  isDecemberPromoCode,
  isTrialGrantOpen,
  normalizeDecemberPromoCode,
} from './quotaPolicy.js';

let ensureTrialGrantFailCount = 0;

function noteEnsureTrialGrantFailure(err) {
  ensureTrialGrantFailCount += 1;
  if (import.meta.env.DEV) {
    console.warn(
      '[trial] ensureTrialGranted 실패',
      ensureTrialGrantFailCount,
      err,
    );
  }
}

export function getEnsureTrialGrantFailCount() {
  return ensureTrialGrantFailCount;
}

function isAuthConfigured() {
  return Boolean(isFirebaseAuthConfigured);
}

export const TRIAL_FIELD_FREE_PASS_STARTED_AT = 'trialFreePassStartedAtMs';
export const TRIAL_FIELD_COUPONS = 'trialCoupons';
export const TRIAL_FIELD_COUPON_GRANTED_DAY = 'trialCouponGrantedDayId';
export const TRIAL_FIELD_COUPON_ACTIVATED_DAY = 'trialCouponActivatedDayId';
export const TRIAL_FIELD_USAGE_ELIGIBLE_AT = 'codeCouponEligibleAtMs';
export const TRIAL_FIELD_USAGE_REGISTERED_AT = 'codeCouponRegisteredAtMs';
export const TRIAL_FIELD_USAGE_END_DAY = 'codeCouponEndDayId';
export const TRIAL_FIELD_DEC_PROMO_REGISTERED_AT = 'decPromoRegisteredAtMs';
export const TRIAL_FIELD_DEC_PROMO_END_DAY = 'decPromoEndDayId';
/** 난수 쿠폰. 문서 id = 정규화한 코드. 발급은 콘솔·Admin. */
export const EVENT_LIST_CODES_COLLECTION = 'eventListCodes';

/** 같은 로드 안에서 로그인 동기화가 겹쳐 돌지 않게 */
const inflightEnsure = new Map();

/** @param {string} uid */
function userDocRef(uid) {
  return doc(getFirestore(firebaseApp), 'betaDailyUsage', uid.trim());
}

/**
 * @param {Record<string, unknown> | undefined} data
 */
function stateFromDoc(data) {
  return normalizeTrialState({
    freePassStartedAtMs: data?.[TRIAL_FIELD_FREE_PASS_STARTED_AT],
    coupons: data?.[TRIAL_FIELD_COUPONS],
    codeCouponEligibleAtMs: data?.[TRIAL_FIELD_USAGE_ELIGIBLE_AT],
    codeCouponRegisteredAtMs: data?.[TRIAL_FIELD_USAGE_REGISTERED_AT],
    codeCouponEndDayId: data?.[TRIAL_FIELD_USAGE_END_DAY],
    decPromoRegisteredAtMs:
      data?.[TRIAL_FIELD_DEC_PROMO_REGISTERED_AT] ??
      timestampToMs(data?.decPromoRegisteredAt),
    decPromoEndDayId: data?.[TRIAL_FIELD_DEC_PROMO_END_DAY],
  });
}

/**
 * Firestore에서 칸을 읽고, 비어 있는 칸(무료권 시작 시각·쿠폰 받은 날)만 채운다.
 * 이미 있는 칸은 바꾸지 않는다 — 로그인할 때마다 불러도 재시작되지 않는다.
 * Firestore가 안 되면 이 기기 캐시로만 같은 규칙을 적용한다.
 * @param {string} uid
 * @param {number} [nowMs]
 * @returns {Promise<import('./trialCoupon.js').TrialState>}
 */
export async function ensureTrialGranted(uid, nowMs = Date.now()) {
  const id = String(uid ?? '').trim();
  if (!id) return readLocalTrialState('');
  const running = inflightEnsure.get(id);
  if (running) return running;

  const job = (async () => {
    if (!isTrialGrantOpen(nowMs)) {
      return readWithoutGrant(id, nowMs);
    }
    if (!isAuthConfigured()) {
      return grantLocalOnly(id, nowMs);
    }
    try {
      const ref = userDocRef(id);
      const next = await runTransaction(getFirestore(firebaseApp), async (tx) => {
        const snap = await tx.get(ref);
        const cloud = stateFromDoc(snap.exists() ? snap.data() : undefined);
        const patch = planTrialGrant(cloud, nowMs);
        if (Object.keys(patch).length === 0) return cloud;
        /** @type {Record<string, unknown>} */
        const fields = {};
        if (patch.freePassStartedAtMs != null) {
          fields[TRIAL_FIELD_FREE_PASS_STARTED_AT] = patch.freePassStartedAtMs;
        }
        tx.set(ref, fields, { merge: true });
        return normalizeTrialState({ ...cloud, ...patch });
      });
      writeLocalTrialState(id, next);
      return next;
    } catch (err) {
      noteEnsureTrialGrantFailure(err);
      const code = String(err?.code ?? '');
      if (code.includes('permission-denied')) {
        return readWithoutGrant(id, nowMs);
      }
      return grantLocalOnly(id, nowMs);
    }
  })();

  inflightEnsure.set(id, job);
  try {
    return await job;
  } finally {
    inflightEnsure.delete(id);
  }
}

/**
 * 이 기기 캐시에 두 칸이 이미 있으면 네트워크 없이 반환, 비어 있을 때만 ensureTrialGranted.
 * 로그인 직후 첫 검수가 지급보다 먼저 일어나지 않게 검수 직전에 부른다.
 * @param {string} uid
 */
export async function ensureTrialGrantedIfMissing(uid) {
  const local = readLocalTrialState(uid);
  if (local.freePassStartedAtMs != null) return local;
  return ensureTrialGranted(uid);
}

/**
 * 12월 프로모션 — 지급하지 않고 읽기만 (Q8).
 * @param {string} uid
 * @param {number} nowMs
 */
async function readWithoutGrant(uid, nowMs) {
  void nowMs;
  if (!isAuthConfigured()) {
    return readLocalTrialState(uid);
  }
  try {
    const ref = userDocRef(uid);
    const next = await runTransaction(getFirestore(firebaseApp), async (tx) => {
      const snap = await tx.get(ref);
      return stateFromDoc(snap.exists() ? snap.data() : undefined);
    });
    writeLocalTrialState(uid, next);
    return next;
  } catch {
    return readLocalTrialState(uid);
  }
}

function grantLocalOnly(uid, nowMs) {
  if (!isTrialGrantOpen(nowMs)) {
    return readLocalTrialState(uid);
  }
  const local = readLocalTrialState(uid);
  const patch = planTrialGrant(local, nowMs);
  if (Object.keys(patch).length === 0) return local;
  const next = normalizeTrialState({ ...local, ...patch });
  writeLocalTrialState(uid, next);
  return next;
}

/**
 * 쿠폰 [실행하기] — 지정한 장(없으면 실행 가능한 첫 장)의 실행일을 기록한다.
 * @param {string} uid
 * @param {number} [nowMs]
 * @param {string} [couponId]
 * @returns {Promise<{ ok: true, state: import('./trialCoupon.js').TrialState } | { ok: false, reason: 'not_claimable' | 'promo_unlimited' | 'error', state: import('./trialCoupon.js').TrialState }>}
 */
export async function activateTrialCoupon(uid, nowMs = Date.now(), couponId = '') {
  const id = String(uid ?? '').trim();
  const local = readLocalTrialState(id);
  if (!id) return { ok: false, reason: 'error', state: local };
  if (isDecemberCampaignOpen(nowMs)) {
    return { ok: false, reason: 'promo_unlimited', state: local };
  }

  const apply = (state) => {
    const targetId = String(couponId ?? '').trim() || firstActivatableCouponId(state, nowMs);
    if (!targetId || !canActivateCouponItem(state, targetId, nowMs)) {
      return { ok: false, state };
    }
    const patch = activateTrialCouponInState(state, targetId, nowMs);
    if (!patch) return { ok: false, state };
    return { ok: true, state: normalizeTrialState({ ...state, ...patch }) };
  };

  if (!isAuthConfigured()) {
    const result = apply(local);
    if (result.ok) writeLocalTrialState(id, result.state);
    return result.ok
      ? { ok: true, state: result.state }
      : { ok: false, reason: 'not_claimable', state: result.state };
  }

  try {
    const ref = userDocRef(id);
    /** @type {import('./trialCoupon.js').TrialState | null} */
    let blocked = null;
    const next = await runTransaction(getFirestore(firebaseApp), async (tx) => {
      const snap = await tx.get(ref);
      const cloud = stateFromDoc(snap.exists() ? snap.data() : undefined);
      const result = apply(cloud);
      if (!result.ok) {
        blocked = result.state;
        return result.state;
      }
      tx.set(ref, { [TRIAL_FIELD_COUPONS]: result.state.coupons }, { merge: true });
      return result.state;
    });
    writeLocalTrialState(id, next);
    if (blocked) return { ok: false, reason: 'not_claimable', state: blocked };
    return { ok: true, state: next };
  } catch {
    return { ok: false, reason: 'error', state: local };
  }
}

/**
 * 난수 쿠폰 — 발급 문서가 있고 미사용이면 목록에 7일 무제한 1장. 같은 코드는 한 번만.
 * @param {string} uid
 * @param {string} code
 * @param {number} [nowMs]
 * @returns {Promise<{ ok: true, already: boolean, state: import('./trialCoupon.js').TrialState } | { ok: false, reason: string, state: import('./trialCoupon.js').TrialState }>}
 */
export async function registerEventListCoupon(uid, code, nowMs = Date.now()) {
  const id = String(uid ?? '').trim();
  const local = readLocalTrialState(id);
  if (!id) return { ok: false, reason: 'error', state: local };

  const codeId = normalizeDecemberPromoCode(code);
  if (!codeId || isDecemberPromoCode(code)) {
    return { ok: false, reason: 'invalid_code', state: local };
  }

  if (!isAuthConfigured()) {
    return { ok: false, reason: 'invalid_code', state: local };
  }

  try {
    const db = getFirestore(firebaseApp);
    const userRef = userDocRef(id);
    const codeRef = doc(db, EVENT_LIST_CODES_COLLECTION, codeId);
    const result = await runTransaction(db, async (tx) => {
      const codeSnap = await tx.get(codeRef);
      const userSnap = await tx.get(userRef);
      const cloud = stateFromDoc(
        userSnap.exists() ? userSnap.data() : undefined,
      );
      if (!codeSnap.exists()) {
        return { ok: false, reason: 'invalid_code', state: cloud };
      }
      if (alreadyHasEventListCode(cloud, code)) {
        return { ok: true, already: true, state: cloud };
      }
      const usedBy = String(codeSnap.data()?.usedBy ?? '').trim();
      if (usedBy) {
        return { ok: false, reason: 'invalid_code', state: cloud };
      }
      const applied = registerEventListCouponInState(cloud, code, nowMs);
      if (!applied.ok) return applied;
      tx.update(codeRef, {
        usedBy: id,
        usedAt: serverTimestamp(),
      });
      tx.set(
        userRef,
        { [TRIAL_FIELD_COUPONS]: applied.state.coupons },
        { merge: true },
      );
      return applied;
    });
    if (result.ok) writeLocalTrialState(id, result.state);
    return result;
  } catch {
    return { ok: false, reason: 'error', state: local };
  }
}

/**
 * 피드백 — 7일 무제한 쿠폰 1매.
 * @param {string} uid
 * @param {number} [nowMs]
 * @returns {Promise<{ ok: boolean, state: import('./trialCoupon.js').TrialState }>}
 */
export async function grantTrialCoupon(uid, nowMs = Date.now()) {
  const id = String(uid ?? '').trim();
  const local = readLocalTrialState(id);
  if (!id) return { ok: false, state: local };

  const apply = (state) => {
    const patch = appendTrialCoupon(state, nowMs);
    if (!patch.coupons) return { ok: false, state };
    return { ok: true, state: normalizeTrialState({ ...state, ...patch }) };
  };

  if (!isAuthConfigured()) {
    const result = apply(local);
    if (result.ok) writeLocalTrialState(id, result.state);
    return result;
  }

  try {
    const ref = userDocRef(id);
    const result = await runTransaction(getFirestore(firebaseApp), async (tx) => {
      const snap = await tx.get(ref);
      const cloud = stateFromDoc(snap.exists() ? snap.data() : undefined);
      const applied = apply(cloud);
      if (!applied.ok) return applied;
      tx.set(ref, { [TRIAL_FIELD_COUPONS]: applied.state.coupons }, { merge: true });
      return applied;
    });
    if (result.ok) writeLocalTrialState(id, result.state);
    return result;
  } catch {
    const result = apply(local);
    if (result.ok) writeLocalTrialState(id, result.state);
    return result;
  }
}

/**
 * 마이페이지용 — 서버 값을 읽어 캐시에 맞춘다(비어 있으면 채움).
 * @param {string} uid
 */
export async function refreshTrialState(uid) {
  return ensureTrialGranted(uid);
}

/**
 * 12월 쿠폰 — Functions가 없을 때 규칙이 허용하는 두 칸만 서버 시각으로 쓴다.
 * @param {string} uid
 * @param {string} code
 * @param {number} [nowMs]
 * @returns {Promise<{ ok: true, already: boolean, registeredAtMs: number, endDayId: string } | { ok: false, reason: string }>}
 */
export async function registerDecemberPromoInFirestore(
  uid,
  code,
  nowMs = Date.now(),
) {
  const id = String(uid ?? '').trim();
  if (!id) return { ok: false, reason: 'error' };
  if (!isAuthConfigured()) return { ok: false, reason: 'unavailable' };

  try {
    const ref = userDocRef(id);
    return await runTransaction(getFirestore(firebaseApp), async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists() ? snap.data() : undefined;
      const decided = decideDecemberPromoClientRegister(data, code, nowMs);
      if (!decided.ok) {
        return { ok: false, reason: decided.reason };
      }
      if (decided.already) {
        return {
          ok: true,
          already: true,
          registeredAtMs: decided.registeredAtMs || nowMs,
          endDayId: decided.endDayId,
        };
      }
      const write = decemberPromoRuleWrite(decided.fields, serverTimestamp());
      if (snap.exists()) {
        tx.set(ref, write, { merge: true });
      } else {
        tx.set(ref, write);
      }
      return {
        ok: true,
        already: false,
        registeredAtMs: nowMs,
        endDayId: decided.endDayId,
      };
    });
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
