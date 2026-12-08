import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, isFirebaseAuthConfigured: true, firebaseApp: {} };
});

const JUNE_MS = Date.parse('2026-06-15T03:00:00.000Z');

vi.mock('./quotaPolicyCloud.js', () => ({
  fetchQuotaPolicy: async () => ({
    mode: 'limited',
    serverNowMs: Date.parse('2026-06-15T03:00:00.000Z'),
  }),
  clearQuotaPolicyCache: () => {},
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

  it('무료권 진행 중이면 검수·내보내기 한도를 같이 푼다', { timeout: 15_000 }, async () => {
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
    const exported = await quota.consumeBetaDailyExport(uid, '', 'spelling');
    expect(exported.ok).toBe(true);
    expect(exported.exportCount).toBeUndefined();
  });

  it('가입 7일이 지나면 다시 적용된다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-trial-end';
    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - 8 * 24 * HOUR,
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
      freePassStartedAtMs: Date.now() - 8 * 24 * HOUR,
      coupons: [{ id: 'c1', grantedDayId: today, activatedDayId: null }],
    });
    expect(quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free')).toBe(true);

    local.writeLocalTrialState(uid, {
      freePassStartedAtMs: Date.now() - 8 * 24 * HOUR,
      coupons: [{ id: 'c1', grantedDayId: today, activatedDayId: today }],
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

  it('12월이어도 등록 전에는 검수 한도를 건다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const decStart = Date.parse('2026-11-30T15:00:00.000Z');
    expect(
      quota.isBetaQuotaBaseEnforcedForUser('uid-promo', '', 'free', decStart),
    ).toBe(true);
    expect(
      quota.isBetaDailyQuotaEnforcedForUser('uid-promo', '', 'free', decStart),
    ).toBe(true);
    expect(
      quota.isBetaQuotaBaseEnforcedForUser('uid-promo', '', 'free', JUNE_MS),
    ).toBe(true);
  });

  it('12월 캠페인을 등록한 계정만 한도를 푼다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-dec-promo';
    const decStart = Date.parse('2026-11-30T15:00:00.000Z');
    const janStart = Date.parse('2026-12-31T15:00:00.000Z');
    local.writeLocalTrialState(uid, {
      decPromoRegisteredAtMs: decStart,
      decPromoEndDayId: '2026-12-31',
    });
    expect(
      quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free', decStart),
    ).toBe(false);
    expect(
      quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free', janStart),
    ).toBe(true);
    const exported = await quota.consumeBetaDailyExport(
      uid,
      '',
      'spelling',
      decStart,
    );
    expect(exported.ok).toBe(true);
    expect(exported.exportCount).toBeUndefined();
  });

  it('등록 시각만 있고 종료일이 없으면 한도를 풀지 않는다', async () => {
    const quota = await import('./betaDailyQuota.js');
    const local = await import('./trialCouponLocal.js');
    const uid = 'uid-dec-local-only';
    const decStart = Date.parse('2026-11-30T15:00:00.000Z');
    local.writeLocalTrialState(uid, {
      decPromoRegisteredAtMs: decStart,
    });
    expect(
      quota.isBetaDailyQuotaEnforcedForUser(uid, '', 'free', decStart),
    ).toBe(true);
  });
});
