import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildDictAutoSearchGroups } from './dictAutoSearch.js';
import { prepareDictAutoSearchMorph } from './dictAutoSearchMorphPrepare.js';
import { clearStdictPosIndexCache, setStdictPosIndexForTests } from './stdictPosIndex.js';

const PAGES = [{ pageNum: 1, text: '전통 문화' }];
const NOUN_TOKENS = {
  tokens: [
    { str: '전통', tag: 'NNG' },
    { str: '문화', tag: 'NNG' },
  ],
  surface1to1: true,
};

describe('사전 자동 검색 형태소 채우기', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(
      JSON.parse(
        readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
      ),
    );
  }, 30_000);
  afterAll(() => clearStdictPosIndexCache());

  it('Kiwi가 이미 답하면 서버·바른을 부르지 않는다', async () => {
    const prefetchKiwi = vi.fn(async () => 0);
    const prefetchBareun = vi.fn(async () => 0);
    const { analyze, stats } = await prepareDictAutoSearchMorph(PAGES, [], {
      boot: async () => true,
      analyze: () => NOUN_TOKENS,
      prefetchKiwi,
      prefetchBareun,
    });
    expect(prefetchKiwi).not.toHaveBeenCalled();
    expect(prefetchBareun).not.toHaveBeenCalled();
    expect(stats.analyzed).toBe(1);
    const groups = buildDictAutoSearchGroups(PAGES, [], { noun: true }, { analyze });
    expect(groups.map((g) => g.category)).toEqual(['spelling']);
  });

  it('Kiwi가 못 하면 바른으로 채우고 그 결과로 판정한다', async () => {
    const store = new Map();
    const prefetchKiwi = vi.fn(async () => 0);
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) store.set(t, NOUN_TOKENS);
      return texts.length;
    });
    const { analyze, stats } = await prepareDictAutoSearchMorph(PAGES, [], {
      boot: async () => false,
      analyze: (w) => store.get(w) ?? null,
      prefetchKiwi,
      prefetchBareun,
    });
    expect(prefetchKiwi).toHaveBeenCalledTimes(1);
    expect(prefetchBareun).toHaveBeenCalledTimes(1);
    expect(stats.engine).toBe('bareun');
    const groups = buildDictAutoSearchGroups(PAGES, [], { noun: true }, { analyze });
    expect(groups.map((g) => g.category)).toEqual(['spelling']);
  });

  it('둘 다 못 하면 붙여 쓰기 제안을 내지 않는다', async () => {
    const { analyze, stats } = await prepareDictAutoSearchMorph(PAGES, [], {
      boot: async () => false,
      analyze: () => null,
      prefetchKiwi: async () => 0,
      prefetchBareun: async () => 0,
    });
    expect(stats.analyzed).toBe(0);
    expect(stats.engine).toBe('none');
    const groups = buildDictAutoSearchGroups(PAGES, [], { noun: true }, { analyze });
    expect(groups).toEqual([]);
  });

  it('후보가 없으면 boot도 하지 않는다', async () => {
    const boot = vi.fn(async () => true);
    await prepareDictAutoSearchMorph([{ pageNum: 1, text: '안녕하세요' }], [], { boot });
    expect(boot).not.toHaveBeenCalled();
  });
});
