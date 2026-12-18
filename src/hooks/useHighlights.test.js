import { describe, expect, it } from 'vitest';
import {
  buildRulePageHighlights,
  highlightKeptOnTocPage,
  highlightResultSources,
  highlightUsesRoundOval,
} from './useHighlights.js';

describe('highlightResultSources', () => {
  const spelling = [{ category: 'spelling' }];
  const consistency = [{ patternKind: 'auxiliary-verb' }];

  it('all이면 맞춤법·표기 통일 둘 다', () => {
    expect(highlightResultSources('all', spelling, consistency)).toEqual([
      ['spelling', spelling],
      ['consistency', consistency],
    ]);
  });

  it('탭이면 그 쪽만', () => {
    expect(highlightResultSources('spelling', spelling, consistency)).toEqual([
      ['spelling', spelling],
    ]);
    expect(
      highlightResultSources('consistency', spelling, consistency),
    ).toEqual([['consistency', consistency]]);
  });

  it('목차 화면에도 수정 리스트·찾기 표시를 남긴다', () => {
    expect(highlightKeptOnTocPage({ category: 'manual' })).toBe(true);
    expect(highlightKeptOnTocPage({ category: 'manuscript-search' })).toBe(true);
    expect(highlightKeptOnTocPage({ category: 'spelling' })).toBe(false);
  });

  it('일관성 탭에서도 수정 리스트·찾기는 그린다', () => {
    const mixed = [
      { category: 'spelling' },
      { category: 'manual' },
      { category: 'manuscript-search' },
    ];
    expect(highlightResultSources('consistency', mixed, consistency)).toEqual([
      ['spelling', [{ category: 'manual' }, { category: 'manuscript-search' }]],
      ['consistency', consistency],
    ]);
  });

  it('목차에서 담은 수정은 같은 글자 칸의 타원을 유지한다', () => {
    const highlights = buildRulePageHighlights({
      pageNum: 1,
      pageData: { pageNum: 1, text: 'PART Ⅰ 한국 관광산업' },
      highlightTab: 'consistency',
      spellingResults: [
        {
          category: 'manual',
          find: 'PART Ⅰ 한국 관광산업',
          replace: 'PART Ⅰ 한국 관광',
          instances: [
            {
              pageNum: 1,
              index: 0,
              find: 'PART Ⅰ 한국 관광산업',
              matchedText: 'PART Ⅰ 한국 관광산업',
              replace: 'PART Ⅰ 한국 관광',
              suggestedText: 'PART Ⅰ 한국 관광',
              manual: true,
              itemIndexes: [2, 3, 4, 5],
              highlightRound: true,
            },
          ],
        },
      ],
      consistencyResults: [],
      resultVisibility: {},
      selectedInstance: null,
      customRules: [],
    });
    expect(highlights[0].round).toBe(true);
    expect(highlights[0].itemIndexes).toEqual([2, 3, 4, 5]);
    expect(highlights[0].pillarClass).toContain('pdf-highlight--round');
    expect(highlights[0].editPayload.itemIndexes).toEqual([2, 3, 4, 5]);
    expect(highlights[0].editPayload.highlightRound).toBe(true);
  });

  it('찾기 발견은 동그란 하이라이트를 쓴다', () => {
    expect(highlightUsesRoundOval({ category: 'manuscript-search' })).toBe(
      true,
    );
    expect(highlightUsesRoundOval({ category: 'spelling' })).toBe(false);
    expect(highlightUsesRoundOval({ category: 'manual' })).toBe(false);
  });

  it('맞춤법만 돌려도 all 탭에 맞춤법 하이라이트가 남는다', () => {
    expect(highlightResultSources('all', spelling, [])).toEqual([
      ['spelling', spelling],
      ['consistency', []],
    ]);
  });
});

describe('buildRulePageHighlights', () => {
  it('겹치는 다른 문구가 아니라 고른 카드 문구에 밑줄을 남긴다', () => {
    const selected = {
      pageNum: 43,
      index: 621,
      find: '전통 문화',
      replace: '전통문화',
      matchedText: '전통 문화',
    };
    const highlights = buildRulePageHighlights({
      pageNum: 43,
      pageData: {
        pageNum: 43,
        text: `${'가'.repeat(621)}전통 문화 체험`,
      },
      highlightTab: 'all',
      spellingResults: [
        {
          category: 'spelling',
          find: '전통 문화',
          replace: '전통문화',
          tip: '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 명사는 붙여 씀',
          instances: [selected],
        },
      ],
      consistencyResults: [
        {
          category: 'consistency',
          find: '문화 체험',
          replace: '문화체험',
          instances: [
            {
              pageNum: 43,
              index: 624,
              find: '문화 체험',
              replace: '문화체험',
              matchedText: '문화 체험',
            },
          ],
        },
      ],
      resultVisibility: null,
      selectedInstance: selected,
      customRules: [],
      compareOnPage: (a, b) => b.index - a.index,
      manualGroups: [],
    });

    expect(highlights.map((h) => h.matchedText)).toEqual(['전통 문화']);
    expect(highlights[0]).toMatchObject({
      primary: true,
      start: 621,
      end: 626,
    });
  });
});
