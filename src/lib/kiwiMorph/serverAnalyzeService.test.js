import { describe, expect, it } from 'vitest';
import { waitKiwiServerReady } from './serverAnalyzeService.js';

describe('waitKiwiServerReady', () => {
  it('모델이 없는 폴더는 ready가 아니다', async () => {
    const out = await waitKiwiServerReady({
      rootDir: 'C:\\no-kiwi-models-here',
    });
    expect(out).toEqual({
      ok: false,
      ready: false,
      error: 'KIWI_UNAVAILABLE',
    });
  });
});
