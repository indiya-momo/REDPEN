import { describe, expect, it } from 'vitest';
import { ensureDefaultAuxiliaryVerbs } from './defaultAuxiliaryVerbs.js';
import { runRuleCheck } from './ruleEngine.js';

/**
 * ④ 「(아/어) + 두다」(verb-duda)의 줄인 꼴 「놔 두-」.
 * 「놓아 두고」는 「아 두」 줄로 걸리지만 「놔 두면」「놔 두고」는 앞 음절이 「놔」라
 * 어느 줄에도 걸리지 않았다(베이비 위스퍼 골드 7351·7673줄).
 */
function verbDudaRules() {
  return ensureDefaultAuxiliaryVerbs([])
    .filter((r) => r.patternKind === 'auxiliary-verb' && r.bonBojoItemId === 'verb-duda')
    .map((r) => ({ ...r, enabled: true }));
}

function hitsOn(text) {
  const page = { pageNum: 1, text, items: [], itemRefs: [] };
  const { results } = runRuleCheck([page], verbDudaRules());
  return results.flatMap((g) => g.instances.map((i) => i.matchedText));
}

describe('verb-duda — 「놔 두-」', () => {
  it('시트 줄에 「놔 두·놔 둔·놔 둡·놔 둘·놔 둬·놔 뒀」이 있다', () => {
    const stems = new Set(verbDudaRules().map((r) => r.tailWord));
    for (const s of ['놔 두', '놔 둔', '놔 둡', '놔 둘', '놔 둬', '놔 뒀']) {
      expect(stems.has(s)).toBe(true);
    }
  });

  it.each([
    ['아이가 1시간씩 먹게 놔 두면 된다.', /^놔\s+두면$/],
    ['그냥 놔 두고 나와야 하는 건가요?', /^놔\s+두고$/],
  ])('%s', (text, re) => {
    expect(hitsOn(text).some((h) => re.test(h))).toBe(true);
  });
});
