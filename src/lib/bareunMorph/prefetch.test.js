import { describe, expect, it, vi } from 'vitest';
import { BAREUN_ANALYZE_MAX_BATCH } from './contract.js';
import { prefetchBareunAnalyze } from './prefetch.js';
import {
  clearRemoteAnalyzeCache,
  putRemoteAnalyze,
} from '../kiwiMorph/remoteCache.js';

function surfaces(count) {
  return Array.from({ length: count }, (_, i) => `살펴${i}`);
}

describe('prefetchBareunAnalyze', () => {
  it('연속 3번 실패하면 남은 묶음을 보내지 않는다', async () => {
    clearRemoteAnalyzeCache();
    const fetchImpl = vi.fn(async () => ({ ok: false }));
    const count = BAREUN_ANALYZE_MAX_BATCH * 4;
    const stored = await prefetchBareunAnalyze(surfaces(count), {
      fetchImpl,
      getIdToken: async () => 'tok',
      timeoutMs: 50,
    });
    expect(stored).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  });

  it('성공이 끼면 연속 횟수를 다시 센다', async () => {
    clearRemoteAnalyzeCache();
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, results: [] }),
    }));
    fetchImpl
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: false });
    const count = BAREUN_ANALYZE_MAX_BATCH * 5;
    await prefetchBareunAnalyze(surfaces(count), {
      fetchImpl,
      getIdToken: async () => 'tok',
      timeoutMs: 50,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('401이면 getIdToken(true)로 갱신해 그 묶음을 한 번 재시도한다', async () => {
    clearRemoteAnalyzeCache();
    const getIdToken = vi.fn(async (forceRefresh) =>
      forceRefresh ? 'fresh' : 'stale',
    );
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ status: 401, ok: false })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          ok: true,
          results: [
            {
              text: '살펴0',
              tokens: [{ str: '살펴', tag: 'VV', position: 0, length: 2 }],
              surface1to1: true,
            },
          ],
        }),
      });
    const stored = await prefetchBareunAnalyze(['살펴0'], {
      fetchImpl,
      getIdToken,
      timeoutMs: 50,
    });
    expect(stored).toBe(1);
    expect(getIdToken).toHaveBeenCalledWith(false);
    expect(getIdToken).toHaveBeenCalledWith(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer stale',
    );
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer fresh',
    );
  });

  it('캐시에 빈 토큰이 있으면 바른을 다시 부르지 않는다', async () => {
    clearRemoteAnalyzeCache();
    putRemoteAnalyze('……', { tokens: [], surface1to1: false });
    const fetchImpl = vi.fn(async () => ({ ok: false }));
    const stored = await prefetchBareunAnalyze(['……'], {
      fetchImpl,
      getIdToken: async () => 'tok',
      timeoutMs: 50,
    });
    expect(stored).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('묶음마다 getIdToken()을 다시 받는다', async () => {
    clearRemoteAnalyzeCache();
    const getIdToken = vi.fn(async () => 'tok');
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, results: [] }),
    }));
    const count = BAREUN_ANALYZE_MAX_BATCH + 1;
    await prefetchBareunAnalyze(surfaces(count), {
      fetchImpl,
      getIdToken,
      timeoutMs: 50,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(getIdToken.mock.calls.filter((c) => c[0] === false)).toHaveLength(2);
  });
});
