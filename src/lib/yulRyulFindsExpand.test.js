import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runRuleCheck } from './ruleEngine.js';
import { buildSpellingCheckRuleFromBuiltIn } from './spellingRuleEntry.js';
import {
  YUL_RYUL_SKIP_ARROW_SOURCES,
  applyYulRyulFindsToRow,
  buildYulRyulFindPairs,
} from './yulRyulFindsExpand.js';

const posIndexData = JSON.parse(
  readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
);
const arrowKeys = JSON.parse(
  readFileSync(new URL('../../public/data/stdict-arrow-keys.json', import.meta.url), 'utf8'),
).keys ?? [];

describe('yulRyulFindsExpand', () => {
  it('실업율·금리인상율을 잡고, → 오기 5개는 바른 쪽으로 낸다', () => {
    const built = buildYulRyulFindPairs(posIndexData, { arrowKeys });
    const byFind = Object.fromEntries(built.pairs.map((p) => [p.find, p.replace]));

    expect(byFind.실업율).toBe('실업률');
    expect(byFind.인상율).toBe('인상률');
    expect(byFind.필율).toBe('필률');
    expect(byFind.십이률).toBe('십이율');
    expect(byFind.전률).toBe('전율');
    expect(byFind.타률).toBe('타율');
    expect(byFind.기준률).toBe('기준율');
    expect(YUL_RYUL_SKIP_ARROW_SOURCES.every((typo) => byFind[typo])).toBe(true);
    expect(built.skippedException).toEqual(['붓율', '오직율']);
    expect(byFind.붓율).toBeUndefined();
    expect(built.pairs.some((p) => p.replace === '붓율' || p.replace === '오직율')).toBe(
      false,
    );

    const row = applyYulRyulFindsToRow(
      {
        find: '성장율',
        replace: '성장률',
        displayLabel: '율·률',
        enabled: true,
      },
      built.pairs,
    );
    const rule = buildSpellingCheckRuleFromBuiltIn({
      ...row,
      enabled: true,
      builtIn: true,
      category: 'spelling',
    });
    const { results, errors } = runRuleCheck(
      [{ pageNum: 1, text: '실업율과 금리인상율' }],
      [rule],
    );
    expect(errors).toEqual([]);
    const hits = results.flatMap((g) =>
      g.instances.map((i) => [i.matchedText, i.suggestedText]),
    );
    expect(hits).toEqual([
      ['실업율', '실업률'],
      ['인상율', '인상률'],
    ]);
  });
});
