import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { clearRemoteAnalyzeCache } from './kiwiMorph/remoteCache.js';
import {
  clearMorphConnectionFailure,
  markMorphConnectionFailure,
} from './kiwiMorph/morphConnectionGate.js';
import { clearKiwiInstance } from './kiwiMorph/runtime.js';
import {
  MORPH_CONNECTION_FAILED_MESSAGE,
  runRuleCheckAsync,
} from './ruleEngine.js';

vi.mock('./kiwiMorph/fillRemoteCache.js', () => ({
  fillMorphRemoteCache: vi.fn(async () => {
    markMorphConnectionFailure();
    return 1;
  }),
}));

vi.mock('./analytics.js', () => ({
  trackMorphFillIncomplete: vi.fn(),
}));

describe('runRuleCheckAsync morph gate', () => {
  beforeEach(() => {
    clearRemoteAnalyzeCache();
    clearKiwiInstance();
    clearMorphConnectionFailure();
    vi.stubEnv('VITE_SPELLING_KIWI_BOUNDARY', undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    clearMorphConnectionFailure();
  });

  it('경계 플래그 OFF(배포 기본)면 fill 실패해도 맞춤법 검수는 이어 간다', async () => {
    const pages = [{ pageNum: 1, text: '전세계가 흔들렸다.' }];
    const rules = [{ find: '전세계', replace: '전 세계', enabled: true }];
    const { results, errors } = await runRuleCheckAsync(pages, rules);
    expect(errors).toEqual([]);
    expect(results.length).toBeGreaterThan(0);
  });

  it('경계 플래그 ON이면 fill 실패 시 부분 결과 없이 중단한다', async () => {
    vi.stubEnv('VITE_SPELLING_KIWI_BOUNDARY', 'true');
    const pages = [{ pageNum: 1, text: '전세계가 흔들렸다.' }];
    const rules = [{ find: '전세계', replace: '전 세계', enabled: true }];
    const { results, errors } = await runRuleCheckAsync(pages, rules);
    expect(errors).toEqual([MORPH_CONNECTION_FAILED_MESSAGE]);
    expect(results).toEqual([]);
  });
});
