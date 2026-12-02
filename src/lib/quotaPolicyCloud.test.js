import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUOTA_PROMO_END_UTC_MS } from './quotaPolicy.js';

const DEC_MS = Date.parse('2026-12-15T03:00:00.000Z');
const callable = vi.fn();

vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: () => callable,
}));

vi.mock('./firebaseAuth.js', () => ({
  firebaseApp: {},
  isFirebaseAuthConfigured: true,
}));

describe('fetchQuotaPolicy 캐시·폴백', () => {
  let perf = 0;

  beforeEach(async () => {
    perf = 0;
    vi.stubGlobal('performance', { now: () => perf });
    callable.mockReset();
    const { clearQuotaPolicyCache } = await import('./quotaPolicyCloud.js');
    clearQuotaPolicyCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TTL이 끝나거나 다음 KST 자정이면 이전 mode를 재사용하지 않는다', async () => {
    callable.mockResolvedValue({
      data: { mode: 'promo_unlimited', serverNowMs: DEC_MS },
    });
    const { fetchQuotaPolicy } = await import('./quotaPolicyCloud.js');
    const first = await fetchQuotaPolicy();
    expect(first.mode).toBe('limited');
    expect(callable).toHaveBeenCalledTimes(1);

    callable.mockResolvedValue({
      data: { mode: 'limited', serverNowMs: QUOTA_PROMO_END_UTC_MS },
    });
    perf = 30_000;
    const second = await fetchQuotaPolicy();
    expect(callable).toHaveBeenCalledTimes(2);
    expect(second.mode).toBe('limited');
  });

  it('Callable 실패 시 Date.now()가 아니라 마지막 서버 시각+performance 경과로 보정한다', async () => {
    callable.mockResolvedValueOnce({
      data: { mode: 'promo_unlimited', serverNowMs: DEC_MS },
    });
    const { fetchQuotaPolicy } = await import('./quotaPolicyCloud.js');
    await fetchQuotaPolicy();

    callable.mockRejectedValueOnce(new Error('unavailable'));
    perf = 30_000;
    const fallback = await fetchQuotaPolicy();
    expect(fallback.mode).toBe('limited');
    expect(fallback.serverNowMs).toBe(DEC_MS + 30_000);
  });

  it('Callable이 처음부터 없으면 기기 시각을 쓰고 다시 기다리지 않는다', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(DEC_MS);
    callable.mockRejectedValue(new Error('not-found'));
    const { fetchQuotaPolicy } = await import('./quotaPolicyCloud.js');
    const first = await fetchQuotaPolicy();
    expect(first.mode).toBe('limited');
    expect(first.serverNowMs).toBe(DEC_MS);
    const second = await fetchQuotaPolicy();
    expect(second.serverNowMs).toBe(DEC_MS);
    expect(callable).toHaveBeenCalledTimes(1);
    nowSpy.mockRestore();
  });

  it('보정이 프로모션 끝(미만)을 넘기면 모름으로 limited', async () => {
    const justBeforeEnd = QUOTA_PROMO_END_UTC_MS - 2_000;
    callable.mockResolvedValueOnce({
      data: { mode: 'promo_unlimited', serverNowMs: justBeforeEnd },
    });
    const { fetchQuotaPolicy } = await import('./quotaPolicyCloud.js');
    await fetchQuotaPolicy();

    callable.mockRejectedValueOnce(new Error('unavailable'));
    perf = 3_000;
    const unknown = await fetchQuotaPolicy();
    expect(unknown.mode).toBe('limited');
  });
});
