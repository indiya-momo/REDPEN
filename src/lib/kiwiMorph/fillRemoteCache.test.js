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

describe('fillMorphRemoteCache', () => {
  beforeEach(() => {
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    clearKiwiInstance();
    clearMorphConnectionFailure();
  });

  afterEach(() => {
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
});
