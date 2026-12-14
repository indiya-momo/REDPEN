import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { analyzeLine, clearKiwiAnalyzeCache } from './analyze.js';
import { fillMorphRemoteCache } from './fillRemoteCache.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './morphConnectionGate.js';
import {
  clearRemoteAnalyzeCache,
  getRemoteAnalyze,
  putRemoteAnalyze,
} from './remoteCache.js';
import { clearKiwiInstance, setKiwiInstance } from './runtime.js';
import { prefetchKiwiAnalyze } from './serverRunner.js';
import { KIWI_ANALYZE_MAX_BATCH } from './serverContract.js';

function manyEojeols(count) {
  return Array.from({ length: count }, (_, i) => `어절${i}`);
}

function putBareunTokens(texts) {
  for (const t of texts) {
    putRemoteAnalyze(t, {
      tokens: [{ str: t, tag: 'NNG', position: 0, length: t.length }],
      surface1to1: true,
    });
  }
  return texts.length;
}

describe('fillMorphRemoteCache', () => {
  beforeEach(() => {
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    clearKiwiInstance();
    clearMorphConnectionFailure();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearKiwiInstance();
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    clearMorphConnectionFailure();
  });

  it('로컬 kiwi가 ready여도 토큰이 비면 바른 prefetch를 호출한다', async () => {
    setKiwiInstance({
      ready: () => true,
      analyze: () => ({ tokens: [] }),
    });
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) {
        putRemoteAnalyze(t, {
          tokens: [{ str: '살피', tag: 'VV' }, { str: '어', tag: 'EC' }],
          surface1to1: true,
        });
      }
      return texts.length;
    });
    const stored = await fillMorphRemoteCache(['살펴 줄'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(prefetchBareun).toHaveBeenCalledWith(['살펴 줄'], {});
    expect(stored).toBe(1);
    expect(getRemoteAnalyze('살펴 줄')?.tokens?.[0]?.tag).toBe('VV');
    expect(analyzeLine('살펴 줄')?.tokens?.[0]?.tag).toBe('VV');
    expect(isMorphConnectionFailed()).toBe(false);
  });

  it('로컬 Kiwi 없고 일부만 채우면 실패 표시를 남긴다', async () => {
    const prefetchBareun = vi.fn(async (texts) => {
      const one = texts[0];
      putRemoteAnalyze(one, {
        tokens: [{ str: one, tag: 'NNG', position: 0, length: one.length }],
        surface1to1: true,
      });
      return 1;
    });
    const stored = await fillMorphRemoteCache(['채워짐', '비어남'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(stored).toBe(1);
    expect(isMorphConnectionFailed()).toBe(true);
  });

  it('로컬 Kiwi 없고 전부 채우면 실패 표시를 남기지 않는다', async () => {
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) {
        putRemoteAnalyze(t, {
          tokens: [{ str: t, tag: 'NNG', position: 0, length: t.length }],
          surface1to1: true,
        });
      }
      return texts.length;
    });
    const stored = await fillMorphRemoteCache(['하나', '둘'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(stored).toBe(2);
    expect(isMorphConnectionFailed()).toBe(false);
  });

  it('Kiwi가 5초 안에 응답하지 않으면 남은 배치를 건너뛰고 바른을 호출한다', async () => {
    vi.useFakeTimers();
    const texts = manyEojeols(KIWI_ANALYZE_MAX_BATCH + 6);
    let kiwiPosts = 0;
    const fetchImpl = vi.fn((_url, init) => {
      kiwiPosts += 1;
      return new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });
    const prefetchBareun = vi.fn(async (ts) => putBareunTokens(ts));
    const done = fillMorphRemoteCache(texts, {
      prefetchKiwi: (ts, opts) =>
        prefetchKiwiAnalyze(ts, {
          ...opts,
          endpoint: '/api/kiwi/analyze',
          fetchImpl,
          concurrency: 1,
        }),
      prefetchBareun,
    });
    await vi.advanceTimersByTimeAsync(5_000);
    await done;
    expect(kiwiPosts).toBe(1);
    expect(prefetchBareun).toHaveBeenCalledTimes(1);
    expect(prefetchBareun.mock.calls[0][0]).toEqual(texts);
  });

  it('Kiwi가 배치마다 5초 안에 응답하면 다음 배치를 이어서 호출한다', async () => {
    const texts = manyEojeols(KIWI_ANALYZE_MAX_BATCH + 6);
    let kiwiPosts = 0;
    const fetchImpl = vi.fn(async (_url, init) => {
      kiwiPosts += 1;
      const body = JSON.parse(init.body);
      const batch = Array.isArray(body.texts) ? body.texts : [body.text];
      return {
        ok: true,
        json: async () => ({
          ok: true,
          results: batch.map((text) => ({
            text,
            tokens: [{ str: text, tag: 'NNG' }],
            surface1to1: true,
          })),
        }),
      };
    });
    const prefetchBareun = vi.fn(async () => 0);
    await fillMorphRemoteCache(texts, {
      prefetchKiwi: (ts, opts) =>
        prefetchKiwiAnalyze(ts, {
          ...opts,
          endpoint: '/api/kiwi/analyze',
          fetchImpl,
          concurrency: 1,
        }),
      prefetchBareun,
    });
    expect(kiwiPosts).toBe(2);
    expect(prefetchBareun).not.toHaveBeenCalled();
  });

  it('Kiwi가 500이면 남은 배치를 건너뛰고 바른을 즉시 호출한다', async () => {
    const texts = manyEojeols(KIWI_ANALYZE_MAX_BATCH + 6);
    let kiwiPosts = 0;
    const fetchImpl = vi.fn(async () => {
      kiwiPosts += 1;
      return { ok: false, status: 500, json: async () => ({}) };
    });
    const prefetchBareun = vi.fn(async (ts) => putBareunTokens(ts));
    await fillMorphRemoteCache(texts, {
      prefetchKiwi: (ts, opts) =>
        prefetchKiwiAnalyze(ts, {
          ...opts,
          endpoint: '/api/kiwi/analyze',
          fetchImpl,
          concurrency: 1,
        }),
      prefetchBareun,
    });
    expect(kiwiPosts).toBe(1);
    expect(prefetchBareun).toHaveBeenCalledTimes(1);
    expect(prefetchBareun.mock.calls[0][0]).toEqual(texts);
  });
});
