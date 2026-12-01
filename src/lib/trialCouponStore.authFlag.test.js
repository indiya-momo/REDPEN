import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFirebaseAuthConfigured } from './firebaseAuth.js';
import { ensureTrialGranted } from './trialCouponStore.js';

vi.mock('./firebaseAuth.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, isFirebaseAuthConfigured: true, firebaseApp: null };
});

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

describe('ensureTrialGranted — isFirebaseAuthConfigured는 boolean', () => {
  beforeEach(() => {
    stubLocalStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('모듈 값은 함수가 아니다', () => {
    expect(typeof isFirebaseAuthConfigured).toBe('boolean');
  });

  it('true(boolean)여도 TypeError 없이 끝난다', async () => {
    await expect(ensureTrialGranted('uid-auth-flag', JUNE_MS)).resolves.toEqual(
      expect.objectContaining({
        freePassStartedAtMs: null,
        couponGrantedDayId: null,
      }),
    );
  });
});
