import { describe, expect, it } from 'vitest';
import {
  CHECK_SCRIPT_DICT_FILES,
  assertCheckScriptDictFilesReachable,
} from './checkScriptDictFiles.js';

const okRes = () => ({ ok: true, status: 200, json: async () => ({}) });

describe('검수 스크립트 사전 파일 사전 확인', () => {
  it('4개를 모두 받으면 통과한다', async () => {
    const seen = [];
    await assertCheckScriptDictFilesReachable({
      urlFor: (p) => `/${p}`,
      fetchImpl: async (url) => {
        seen.push(url);
        return okRes();
      },
    });
    expect(seen).toEqual(CHECK_SCRIPT_DICT_FILES.map((p) => `/${p}`));
  });

  it('하나라도 못 받으면 그 파일 이름을 적은 오류로 멈춘다', async () => {
    const run = assertCheckScriptDictFilesReachable({
      urlFor: (p) => `/${p}`,
      fetchImpl: async (url) => {
        if (url.endsWith('stdict-pos-index.json')) throw new Error('fetch failed');
        if (url.endsWith('stdict-de-headwords.json')) return { ok: false, status: 404 };
        return okRes();
      },
    });
    await expect(run).rejects.toThrow(/stdict-pos-index\.json \(fetch failed\)/);
    await expect(run).rejects.toThrow(/stdict-de-headwords\.json \(HTTP 404\)/);
    await expect(run).rejects.not.toThrow(/stdict-verb-forms/);
  });
});
