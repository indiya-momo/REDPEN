import { describe, expect, it } from 'vitest';
import { runRuleCheck } from '../ruleEngine.js';
import { collectKiwiNouns } from './collectNouns.js';
import { findLoanNameVariantPairs, jamoSimilarity } from './pairs.js';
import {
  findLoanNameVariantUnifyGroups,
  LOAN_NAME_VARIANT_PATTERN_KIND,
  loanNameVariantLines,
} from './index.js';

/** @param {[string, number, string[]][]} rows */
function nounMap(rows) {
  return new Map(rows.map(([w, count, tags]) => [w, { count, tags: new Set(tags) }]));
}
const noDict = () => false;

describe('jamoSimilarity', () => {
  it('모음 하나 다른 4음절 이름은 80% 이상', () => {
    expect(jamoSimilarity('패트리샤', '페트리샤')).toBeGreaterThanOrEqual(0.8);
  });
  it('2음절에서 자모 둘 다르면 80% 미만', () => {
    expect(jamoSimilarity('제인', '재민')).toBeLessThan(0.8);
  });
});

describe('findLoanNameVariantPairs', () => {
  it('많이 쓴 쪽을 통일 표기로 권한다', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['패트리샤', 12, ['NNG', 'NNP']],
        ['페트리샤', 1, ['NNP']],
      ]),
      { isDictWord: noDict },
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ major: '패트리샤', minor: '페트리샤', majorCount: 12, minorCount: 1 });
  });

  it('둘 다 일반명사(NNG)면 외래어 이름이 아니라 뺀다 (일란성/이란성)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['일란성', 1, ['NNG']],
        ['이란성', 1, ['NNG']],
      ]),
      { isDictWord: noDict },
    );
    expect(pairs).toEqual([]);
  });

  it('한쪽만 고유명사(NNP)면 뺀다 (재우기/재우거)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['재우기', 1, ['NNP']],
        ['재우거', 1, ['NNG']],
      ]),
      { isDictWord: noDict },
    );
    expect(pairs).toEqual([]);
  });

  it('음절 수가 다르면 뺀다 (엠마/엠마누엘)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['엠마', 5, ['NNP']],
        ['엠마누엘', 3, ['NNP']],
      ]),
      { isDictWord: noDict },
    );
    expect(pairs).toEqual([]);
  });

  it('둘 다 사전에 있으면 뺀다', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['베개', 3, ['NNP']],
        ['배개', 1, ['NNP']],
      ]),
      { isDictWord: () => true },
    );
    expect(pairs).toEqual([]);
  });

  it('사전에 있는 쪽이 많이 쓴 쪽이면 뺀다 (릴리/빌리)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['릴리', 12, ['NNP']],
        ['빌리', 11, ['NNP']],
      ]),
      { isDictWord: (w) => w === '릴리' },
    );
    expect(pairs).toEqual([]);
  });

  it('사전에 있는 쪽이 덜 썼어도 1/3보다 많으면 뺀다 (엘리/켈리)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['엘리', 23, ['NNP']],
        ['켈리', 17, ['NNP']],
      ]),
      { isDictWord: (w) => w === '켈리' },
    );
    expect(pairs).toEqual([]);
  });

  it('사전에 있는 쪽이 1/3 이하로 쓰였으면 잡는다 (수잔/수전)', () => {
    const pairs = findLoanNameVariantPairs(
      nounMap([
        ['수잔', 9, ['NNP']],
        ['수전', 2, ['NNG', 'NNP']],
      ]),
      { isDictWord: (w) => w === '수전' },
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ major: '수잔', minor: '수전' });
  });
});

describe('collectKiwiNouns', () => {
  it('NNG·NNP 한글 2음절 이상만 센다', () => {
    const analyze = () => ({
      tokens: [
        { str: '패트리샤', tag: 'NNP' },
        { str: '는', tag: 'JX' },
        { str: '아', tag: 'NNG' },
        { str: '왔', tag: 'VV' },
      ],
    });
    const nouns = collectKiwiNouns(['x', 'y'], analyze);
    expect([...nouns.keys()]).toEqual(['패트리샤']);
    expect(nouns.get('패트리샤')?.count).toBe(2);
  });
});

describe('loanNameVariantLines', () => {
  it('줄 끝 공백 없는 줄바꿈은 낱말을 이어 붙이고 문장 단위로 나눈다', () => {
    const lines = loanNameVariantLines([{ text: '아기가 어\n려운 밤을 보냈다. 패트리샤는 \n웃었다.' }]);
    expect(lines).toEqual(['아기가 어려운 밤을 보냈다.', '패트리샤는 웃었다.']);
  });
});

describe('findLoanNameVariantUnifyGroups', () => {
  it('두 표기 위치를 모아 통일 권고 묶음 하나를 만든다', async () => {
    const pages = [
      { pageNum: 1, text: '패트리샤는 왔다.\n패트리샤의 아기.' },
      { pageNum: 2, text: '한 달 후 페트리샤는 다시 전화를 했다.' },
    ];
    const analyze = (line) => ({
      tokens: line.includes('페트리샤')
        ? [{ str: '페트리샤', tag: 'NNP' }]
        : [{ str: '패트리샤', tag: 'NNP' }],
    });
    const groups = await findLoanNameVariantUnifyGroups(pages, {
      analyze,
      isDictWord: noDict,
      runRuleCheck,
    });
    expect(groups).toHaveLength(1);
    const g = groups[0];
    expect(g.patternKind).toBe(LOAN_NAME_VARIANT_PATTERN_KIND);
    expect(g.label).toBe('패트리샤 2 : 페트리샤 1');
    const minor = g.instances.find((i) => i.matchedText.includes('페트리샤'));
    expect(minor?.pageNum).toBe(2);
    expect(minor?.suggestedText).toContain('패트리샤');
  });
});
