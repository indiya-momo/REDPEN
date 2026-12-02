import { emptyTrialState, isTrialUnlimitedNow, normalizeTrialState } from './trialCoupon.js';

const TRIAL_LOCAL_PREFIX = 'indiya-trial-coupon-v1--';
const TRIAL_STATE_CHANGED_EVENT = 'indiya-trial-state-changed';

function storageKey(uid) {
  return `${TRIAL_LOCAL_PREFIX}${String(uid ?? '').trim()}`;
}

/**
 * 이 기기에 캐시된 무료권·쿠폰 상태. 동기 판단용(Firestore는 trialCouponStore.js).
 * @param {string} uid
 */
export function readLocalTrialState(uid) {
  const id = String(uid ?? '').trim();
  if (!id || typeof localStorage === 'undefined') return emptyTrialState();
  try {
    const raw = localStorage.getItem(storageKey(id));
    return raw ? normalizeTrialState(JSON.parse(raw)) : emptyTrialState();
  } catch {
    return emptyTrialState();
  }
}

/**
 * @param {string} uid
 * @param {import('./trialCoupon.js').TrialState} state
 */
export function writeLocalTrialState(uid, state) {
  const id = String(uid ?? '').trim();
  if (!id || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(normalizeTrialState(state)));
  } catch {
    /* private mode */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TRIAL_STATE_CHANGED_EVENT));
    try {
      const opener = window.opener;
      if (opener && opener !== window && !opener.closed) {
        opener.dispatchEvent(new Event(TRIAL_STATE_CHANGED_EVENT));
      }
    } catch {
      /* 다른 주소 창이면 알리지 못함 */
    }
  }
}

/**
 * 무료권·쿠폰 상태가 바뀌었을 때(같은 창 CustomEvent, 다른 창은 storage 이벤트).
 * @param {() => void} onChange
 * @returns {() => void} 해제 함수
 */
export function subscribeTrialStateChange(onChange) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e) => {
    if (e.key && e.key.startsWith(TRIAL_LOCAL_PREFIX)) onChange();
  };
  window.addEventListener(TRIAL_STATE_CHANGED_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(TRIAL_STATE_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * 지금 무료권 또는 쿠폰으로 검수 무제한인가 — 로컬 캐시만 보는 동기 판단.
 * @param {string} uid
 * @param {number} [nowMs]
 */
export function isTrialUnlimitedNowLocal(uid, nowMs = Date.now()) {
  return isTrialUnlimitedNow(readLocalTrialState(uid), nowMs);
}
