import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureTrialGranted } from './trialCouponStore.js';

vi.mock('./firebaseAuth.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, isFirebaseAuthConfigured: false, firebaseApp: null };
});

vi.mock('./quotaPolicy.js', async (importOriginal) => {
  const orig = await importOriginal();
  return {
    ...orig,
    TRIAL_GRANT_RESUME_DAY_ID: '2026-01-01',
    isTrialGrantOpen: (nowMs) => !orig.isDecemberCampaignOpen(nowMs),
  };
});

const JUNE_MS = Date.parse('2026-06-15T03:00:00.000Z');
const DEC_MS = Date.parse('2026-11-30T15:00:00.000Z');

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

describe('Q4 재개일이 열린 뒤 지급', () => {
  beforeEach(() => {
    stubLocalStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('limited이면 빈 칸을 채운다', async () => {
    const state = await ensureTrialGranted('uid-resume-grant', JUNE_MS);
    expect(state.freePassStartedAtMs).toBe(JUNE_MS);
    expect(state.couponGrantedDayId).toBe('2026-06-15');
  });

  it('프로모션이면 재개일이 있어도 채우지 않는다', async () => {
    const state = await ensureTrialGranted('uid-resume-promo', DEC_MS);
    expect(state.freePassStartedAtMs).toBeNull();
    expect(state.couponGrantedDayId).toBeNull();
  });
});
