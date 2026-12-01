import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, isFirebaseAuthConfigured: true, firebaseApp: {} };
});

vi.mock('./betaDecemberUnlimited.js', () => ({
  isBetaUnlimitedPeriodNow: () => false,
}));

const HOUR = 60 * 60 * 1000;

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

describe('무료권·쿠폰과 일일 한도 판정', () => {
  const prevRelax = import.meta.env.VITE_BETA_QUOTA_RELAX_LOCAL;
  const prevQuota = import.meta.env.VITE_BETA_DAILY_QUOTA;

  beforeEach(() => {
    import.meta.env.VITE_BETA_QUOTA_RELAX_LOCAL = 'false';
    import.meta.env.VITE_BETA_DAILY_QUOTA = 'true';
    stubLocalStorage();
    vi.resetModules();
  });

  afterEach(() => {
    import.meta.env.VITE_BETA_QUOTA_RELAX_LOCAL = prevRelax;
    import.meta.env.VITE_BETA_DAILY_QUOTA = prevQuota;
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('무료권 진행 중이면 검수 한도는 적용되지 않지만 내보내기 한도는 그대로', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-trial';
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(true);

    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - HOUR,
      couponGrantedDayId: null,
      couponActivatedDayId: null,
    });
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(false);
    expect(quota.isBetaQuotaBaseEnforcedForUser(uid, '', 'free')).toBe(true);
  });

  it('무료권이 24시간 지나면 다시 적용된다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-trial-end';
    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - 24 * HOUR - 1000,
      couponGrantedDayId: null,
      couponActivatedDayId: null,
    });
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(true);
  });

  it('쿠폰은 받기만 하면 적용되고 실행한 날부터 풀린다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const coupon = await import('./trialCoupon.js');
    const uid = 'uid-coupon';
    const today = coupon.kstDayIdFromMs();
    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - 48 * HOUR,
      couponGrantedDayId: today,
      couponActivatedDayId: null,
    });
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(true);

    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - 48 * HOUR,
      couponGrantedDayId: today,
      couponActivatedDayId: today,
    });
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(false);
  });

  it('무제한 기간의 consumeBetaDailyQuota는 횟수를 쓰지 않고 바로 통과한다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-consume';
    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - HOUR,
      couponGrantedDayId: null,
      couponActivatedDayId: null,
    });
    const result = await quota.consumeBetaDailyQuota(uid, '', 'spelling');
    expect(result.ok).toBe(true);
    expect(result.tabCount).toBeUndefined();
  });
});
