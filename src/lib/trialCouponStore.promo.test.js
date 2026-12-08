import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getQuotaPolicy } from './quotaPolicy.js';
import {
  activateTrialCoupon,
  ensureTrialGranted,
  registerEventListCoupon,
} from './trialCouponStore.js';
import { writeLocalTrialState } from './trialCouponLocal.js';

vi.mock('./firebaseAuth.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, isFirebaseAuthConfigured: false, firebaseApp: null };
});

const DEC_MS = Date.parse('2026-11-30T15:00:00.000Z');
const JUNE_MS = Date.parse('2026-06-15T03:00:00.000Z');

function stubLocalStorage() {
  const store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  });
  vi.stubGlobal('window', {
    location: { hostname: 'indiya.test' },
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
}

describe('12월 프로모션 — 지급 중단·쿠폰 차감 없음', () => {
  beforeEach(() => {
    stubLocalStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('프로모션 기간에는 빈 칸을 채우지 않는다', async () => {
    expect(getQuotaPolicy(DEC_MS).mode).toBe('limited');
    const state = await ensureTrialGranted('uid-promo-grant', DEC_MS);
    expect(state.freePassStartedAtMs).toBeNull();
    expect(state.couponGrantedDayId).toBeNull();
  });

  it('재개일이 없으면 limited여도 빈 칸을 채우지 않는다 (Q4-b)', async () => {
    expect(getQuotaPolicy(JUNE_MS).mode).toBe('limited');
    const state = await ensureTrialGranted('uid-june-grant', JUNE_MS);
    expect(state.freePassStartedAtMs).toBeNull();
    expect(state.couponGrantedDayId).toBeNull();
  });

  it('프로모션 기간에는 쿠폰을 실행해도 차감하지 않는다', async () => {
    writeLocalTrialState('uid-promo-act', {
      freePassStartedAtMs: JUNE_MS,
      couponGrantedDayId: '2026-06-15',
      couponActivatedDayId: null,
    });
    const result = await activateTrialCoupon('uid-promo-act', DEC_MS);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('promo_unlimited');
    expect(result.state.couponActivatedDayId).toBeNull();
  });

  it('Firebase가 없으면 난수 쿠폰을 이 기기에만 넣지 않는다', async () => {
    const result = await registerEventListCoupon(
      'uid-rand-code',
      'A1B2C3D4',
      JUNE_MS,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('invalid_code');
    expect(result.state.coupons ?? []).toEqual([]);
  });
});
