import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { clearKiwiAnalyzeCache } from './analyze.js';
import { fillMorphRemoteCache } from './fillRemoteCache.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './morphConnectionGate.js';
import {
  clearMorphEngineLock,
  getMorphEngineLock,
  isMorphEngineRestartNeeded,
  setMorphEngineLock,
  takeMorphEngineRestart,
} from './morphEngineLock.js';
import {
  clearRemoteAnalyzeCache,
  getRemoteAnalyze,
  putRemoteAnalyze,
} from './remoteCache.js';
import { clearKiwiInstance, setKiwiInstance } from './runtime.js';
import { prefetchKiwiAnalyze, resetKiwiServerLive } from './serverRunner.js';
import { KIWI_ANALYZE_MAX_BATCH } from './serverContract.js';
import { KIWI_MAX_WAIT_MS, KIWI_SERVER_FIRST_WAIT_MS } from './bootLocal.js';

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
    clearMorphEngineLock();
    resetKiwiServerLive();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearKiwiInstance();
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    clearMorphConnectionFailure();
    clearMorphEngineLock();
  });

  it('kiwi로 고정해도 토큰이 있는 줄은 바른을 부르지 않는다', async () => {
    setMorphEngineLock('kiwi');
    setKiwiInstance({
      ready: () => true,
      analyze: (text) => ({
        tokens: [{ str: text, tag: 'NNG', position: 0, length: String(text).length }],
      }),
    });
    const prefetchBareun = vi.fn(async (texts) => texts.length);
    const prefetchKiwi = vi.fn(async () => 0);
    const stored = await fillMorphRemoteCache(['살펴 줄'], {
      prefetchKiwi,
      prefetchBareun,
    });
    expect(prefetchKiwi).not.toHaveBeenCalled();
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(stored).toBe(0);
    expect(isMorphEngineRestartNeeded()).toBe(false);
  });

  it('kiwi 고정 중 응답이 빈 줄만 바른으로 한 번 더 채운다', async () => {
    setMorphEngineLock('kiwi');
    const prefetchKiwi = vi.fn(async (texts) => {
      putRemoteAnalyze(texts[0], { tokens: [], surface1to1: false });
      return { stored: 1, abort: false };
    });
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) {
        putRemoteAnalyze(t, {
          tokens: [{ str: t, tag: 'VV', position: 0, length: t.length }],
          surface1to1: true,
        });
      }
      return texts.length;
    });
    const stored = await fillMorphRemoteCache(['빈줄이다'], {
      prefetchKiwi,
      prefetchBareun,
    });
    expect(prefetchBareun).toHaveBeenCalledWith(['빈줄이다'], {});
    expect(stored).toBeGreaterThan(0);
    expect(getRemoteAnalyze('빈줄이다')?.tokens?.[0]?.tag).toBe('VV');
    expect(getMorphEngineLock()).toBe('kiwi');
    expect(isMorphEngineRestartNeeded()).toBe(false);
  });

  it('한 글자 나열 줄은 실패로 세지 않는다', async () => {
    setMorphEngineLock('bareun');
    const prefetchBareun = vi.fn(async () => 0);
    await fillMorphRemoteCache(['명 지 계 곡'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphConnectionFailed()).toBe(false);
  });

  it('캐시의 빈 토큰은 두 번째 검수에서 바른을 부르지 않는다', async () => {
    setMorphEngineLock('kiwi');
    putRemoteAnalyze('……', { tokens: [], surface1to1: false });
    const prefetchBareun = vi.fn(async () => 0);
    await fillMorphRemoteCache(['……'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(prefetchBareun).not.toHaveBeenCalled();
  });

  it('응답은 왔으나 토큰이 빈 줄은 실패로 세지 않는다', async () => {
    setMorphEngineLock('bareun');
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) {
        putRemoteAnalyze(t, { tokens: [], surface1to1: false });
      }
      return texts.length;
    });
    await fillMorphRemoteCache(['……'], {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(isMorphConnectionFailed()).toBe(false);
  });

  it('로컬 Kiwi 없고 일부만 채우면 실패 표시를 남긴다', async () => {
    setMorphEngineLock('bareun');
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
    setMorphEngineLock('bareun');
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

  it('Kiwi가 서버 대기 안에 응답하지 않으면 바른을 부르지 않고 재시작 표시만 남긴다', async () => {
    setMorphEngineLock('kiwi');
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
    await vi.advanceTimersByTimeAsync(KIWI_SERVER_FIRST_WAIT_MS);
    await done;
    expect(kiwiPosts).toBe(1);
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphEngineRestartNeeded()).toBe(true);
    expect(getMorphEngineLock()).toBe('bareun');
  });

  it('kiwi 도중 실패면 그 호출의 texts를 바른으로 채우지 않고 재시작 표시만 남긴다', async () => {
    setMorphEngineLock('kiwi');
    const texts = ['앞어절', '뒷어절'];
    const prefetchKiwi = vi.fn(async (ts) => {
      putRemoteAnalyze(ts[0], {
        tokens: [{ str: ts[0], tag: 'VV' }],
        surface1to1: true,
      });
      return { stored: 1, abort: true };
    });
    const prefetchBareun = vi.fn(async (ts) => putBareunTokens(ts));
    await fillMorphRemoteCache(texts, {
      prefetchKiwi,
      prefetchBareun,
    });
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphEngineRestartNeeded()).toBe(true);
    expect(getMorphEngineLock()).toBe('bareun');
    expect(getRemoteAnalyze('앞어절')?.tokens?.[0]?.tag).toBe('VV');
    expect(getRemoteAnalyze('뒷어절')).toBeNull();
  });

  it('셋째 단계 kiwi 실패 후 재시작 한 번이면 최종 결과는 전부 bareun이다', async () => {
    setMorphEngineLock('kiwi');
    const prefetchKiwi = vi.fn(async (texts) => {
      if (texts.includes('셋')) return { stored: 0, abort: true };
      for (const t of texts) {
        putRemoteAnalyze(t, {
          tokens: [{ str: t, tag: 'VV' }],
          surface1to1: true,
        });
      }
      return { stored: texts.length, abort: false };
    });
    const prefetchBareun = vi.fn(async (texts) => putBareunTokens(texts));
    const fillOpts = { prefetchKiwi, prefetchBareun };

    await fillMorphRemoteCache(['하나'], fillOpts);
    await fillMorphRemoteCache(['둘'], fillOpts);
    await fillMorphRemoteCache(['셋'], fillOpts);

    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(getRemoteAnalyze('하나')?.tokens?.[0]?.tag).toBe('VV');
    expect(getRemoteAnalyze('둘')?.tokens?.[0]?.tag).toBe('VV');
    expect(takeMorphEngineRestart()).toBe(true);
    expect(takeMorphEngineRestart()).toBe(false);

    setMorphEngineLock('bareun');
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    await fillMorphRemoteCache(['하나', '둘', '셋'], fillOpts);

    expect(prefetchKiwi).toHaveBeenCalledTimes(3);
    expect(prefetchBareun).toHaveBeenCalledTimes(1);
    expect(prefetchBareun.mock.calls[0][0]).toEqual(['하나', '둘', '셋']);
    expect(getRemoteAnalyze('하나')?.tokens?.[0]?.tag).toBe('NNG');
    expect(getRemoteAnalyze('둘')?.tokens?.[0]?.tag).toBe('NNG');
    expect(getRemoteAnalyze('셋')?.tokens?.[0]?.tag).toBe('NNG');
    expect(isMorphEngineRestartNeeded()).toBe(false);
  });

  it('첫 응답 뒤 무응답은 5초에 끊는다', async () => {
    setMorphEngineLock('kiwi');
    vi.useFakeTimers();
    const texts = manyEojeols(KIWI_ANALYZE_MAX_BATCH + 1);
    let kiwiPosts = 0;
    const fetchImpl = vi.fn((_url, init) => {
      kiwiPosts += 1;
      if (kiwiPosts === 1) {
        const body = JSON.parse(init.body);
        const batch = Array.isArray(body.texts) ? body.texts : [body.text];
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ok: true,
            results: batch.map((text) => ({
              text,
              tokens: [{ str: text, tag: 'NNG' }],
              surface1to1: true,
            })),
          }),
        });
      }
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
    await vi.advanceTimersByTimeAsync(KIWI_MAX_WAIT_MS);
    await done;
    expect(kiwiPosts).toBe(2);
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphEngineRestartNeeded()).toBe(true);
  });

  it('키위가 응답하면 12초가 지나도 남은 배치를 모두 보낸다', async () => {
    setMorphEngineLock('kiwi');
    vi.useFakeTimers();
    const texts = manyEojeols(KIWI_ANALYZE_MAX_BATCH * 3 + 2);
    let kiwiPosts = 0;
    const fetchImpl = vi.fn((_url, init) => {
      kiwiPosts += 1;
      const body = JSON.parse(init.body);
      const batch = Array.isArray(body.texts) ? body.texts : [body.text];
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            ok: true,
            json: async () => ({
              ok: true,
              results: batch.map((text) => ({
                text,
                tokens: [{ str: text, tag: 'NNG' }],
                surface1to1: true,
              })),
            }),
          });
        }, 4_500);
      });
    });
    const prefetchBareun = vi.fn(async () => 0);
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
    await vi.advanceTimersByTimeAsync(20_000);
    await done;
    expect(kiwiPosts).toBe(4);
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphEngineRestartNeeded()).toBe(false);
  });

  it('Kiwi가 배치마다 5초 안에 응답하면 다음 배치를 이어서 호출한다', async () => {
    setMorphEngineLock('kiwi');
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
    expect(isMorphEngineRestartNeeded()).toBe(false);
  });

  it('Kiwi가 500이면 바른을 부르지 않고 재시작 표시만 남긴다', async () => {
    setMorphEngineLock('kiwi');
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
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(isMorphEngineRestartNeeded()).toBe(true);
    expect(getMorphEngineLock()).toBe('bareun');
  });

  it('bareun 잠금이면 통일 Kiwi prefetch를 건너뛴다', async () => {
    setMorphEngineLock('bareun');
    const { prefetchUnifyKiwiSurfaces } = await import(
      '../unifyCandidateDiscover.js'
    );
    const n = await prefetchUnifyKiwiSurfaces([
      { pageNum: 1, text: '살펴 보다' },
    ]);
    expect(n).toBe(0);
  });
});
