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

describe('runRuleCheckAsync morph gate', () => {
  beforeEach(() => {
    clearRemoteAnalyzeCache();
    clearKiwiInstance();
    clearMorphConnectionFailure();
  });

  afterEach(() => {
    vi.clearAllMocks();
    clearMorphConnectionFailure();
  });

  it('fill이 일부만 채워 실패 표시를 남기면 부분 결과 없이 중단한다', async () => {
    const pages = [{ pageNum: 1, text: '전세계가 흔들렸다.' }];
    const rules = [{ find: '전세계', replace: '전 세계', enabled: true }];
    const { results, errors } = await runRuleCheckAsync(pages, rules);
    expect(errors).toEqual([MORPH_CONNECTION_FAILED_MESSAGE]);
    expect(results).toEqual([]);
  });
});
