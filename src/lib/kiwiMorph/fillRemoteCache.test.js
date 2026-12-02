import { describe, expect, it, vi } from 'vitest';
import { analyzeLine, clearKiwiAnalyzeCache } from './analyze.js';
import { fillMorphRemoteCache } from './fillRemoteCache.js';
import {
  clearRemoteAnalyzeCache,
  getRemoteAnalyze,
  putRemoteAnalyze,
} from './remoteCache.js';
import { clearKiwiInstance, setKiwiInstance } from './runtime.js';

describe('fillMorphRemoteCache', () => {
  it('로컬 kiwi가 ready여도 토큰이 비면 바른 prefetch를 호출한다', async () => {
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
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
    expect(prefetchBareun).toHaveBeenCalledWith(['살펴 줄'], expect.any(Object));
    expect(stored).toBe(1);
    expect(getRemoteAnalyze('살펴 줄')?.tokens?.[0]?.tag).toBe('VV');
    expect(analyzeLine('살펴 줄')?.tokens?.[0]?.tag).toBe('VV');
    clearKiwiInstance();
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
  });
});
