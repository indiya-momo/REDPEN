import { describe, expect, it } from 'vitest';
import { BUILT_IN_RULES, buildSpellingCheckRuleFromBuiltIn } from './builtInRules.js';
import { runRuleCheck } from './ruleEngine.js';

/** @param {string} label @param {string} text */
function hitsOf(label, text) {
  const row = BUILT_IN_RULES.find((r) => r.displayLabel === label);
  if (!row) return null;
  const { results } = runRuleCheck([{ pageNum: 1, text }], [buildSpellingCheckRuleFromBuiltIn(row)]);
  return results.flatMap((g) => g.instances.map((i) => [i.matchedText, i.suggestedText]));
}

describe('맞춤법 「^것」·「입안」 줄 (표준국어대사전 등재 명사)', () => {
  it('「^것」이 「단 것」을 「단것」으로 잡는다', () => {
    expect(hitsOf('^것', '아마 단 것을 좋아하게 될 것이다')).toEqual([['단 것', '단것']]);
    expect(hitsOf('^것', '판단 것')).toEqual([]);
  });

  it('「입안」 줄이 「입 안」을 「입안」으로 잡는다', () => {
    expect(hitsOf('입안', '입 안에서 느껴지는 감각')).toEqual([['입 안', '입안']]);
    expect(hitsOf('입안', '입\n안으로 말려 들어가')).toHaveLength(0);
  });
});
