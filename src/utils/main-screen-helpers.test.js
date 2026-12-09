import { describe, expect, it } from 'vitest';
import {
  buildTabEntries,
  clampPageNumber,
  countTabTotalFindings,
  getCenterRunLabel,
  getSpellingTabLayoutClassName,
  isSpellingResultsSlotOpen,
  isTabCheckDone,
  isUnifyAllCheckResultOpen,
  lastAllCheckRanAny,
  shouldShowPdfViewer,
  sortSpellingResultsForDisplay,
} from './main-screen-helpers.js';

describe('sortSpellingResultsForDisplay', () => {
  it('편집자 검토를 먼저 두고, 묶음 안은 본문 위치(index) 순', () => {
    const sorted = sortSpellingResultsForDisplay([
      {
        category: 'spelling',
        label: '과반수',
        find: '과반수 이상',
        replace: '과반수',
        instances: [{ pageNum: 1, index: 40 }],
      },
      {
        category: 'caution',
        label: '같이',
        find: '같이',
        replace: '같이',
        instances: [{ pageNum: 1, index: 50 }],
      },
      {
        category: 'spelling',
        label: '빼곡히',
        find: '빼곡이',
        replace: '빼곡히',
        instances: [{ pageNum: 1, index: 10 }],
      },
      {
        category: 'caution',
        label: '쯤',
        find: '쯤',
        replace: '쯤',
        instances: [{ pageNum: 1, index: 5 }],
      },
    ]);
    expect(sorted.map((g) => g.label)).toEqual([
      '쯤',
      '같이',
      '빼곡히',
      '과반수',
    ]);
  });
});

describe('buildTabEntries', () => {
  it('맞춤법 탭 — 편집자 검토 필요 기준 뒤 맞춤법 기준', () => {
    const entries = buildTabEntries(
      'spelling',
      [
        {
          category: 'caution',
          label: 'z',
          find: 'z',
          replace: 'z',
          instances: [{ pageNum: 1, index: 0 }],
        },
        {
          category: 'spelling',
          label: 'b',
          find: 'b',
          replace: 'b',
          instances: [{ pageNum: 5, index: 0 }],
        },
        {
          category: 'caution',
          label: 'y',
          find: 'y',
          replace: 'y',
          instances: [{ pageNum: 2, index: 0 }],
        },
        {
          category: 'spelling',
          label: 'a',
          find: 'a',
          replace: 'a',
          instances: [{ pageNum: 3, index: 0 }],
        },
      ],
      [],
    );
    expect(entries.map((e) => e.group.category)).toEqual([
      'caution',
      'caution',
      'spelling',
      'spelling',
    ]);
    expect(entries[0].group.label).toBe('z');
    expect(entries[2].group.label).toBe('a');
  });

  it('맞춤법 탭에서 발견 0건인 편집자 검토 카드는 빼 둔다', () => {
    const entries = buildTabEntries(
      'spelling',
      [
        {
          find: '밖에',
          replace: '(검토)',
          category: 'caution',
          label: '밖에(조사)',
          instances: [],
        },
        {
          find: '결재',
          replace: '(검토)',
          category: 'caution',
          label: '결제, 결재',
          instances: [{ pageNum: 1 }],
        },
      ],
      [],
    );
    expect(entries.map((entry) => entry.group.label)).toEqual(['결제, 결재']);
  });

  it('맞춤법 탭이면 spelling 결과만 묶는다', () => {
    const entries = buildTabEntries(
      'spelling',
      [{ find: 'a', replace: 'b', instances: [{ pageNum: 1 }] }],
      [{ find: 'c', replace: 'd', instances: [] }],
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].source).toBe('spelling');
  });

  it('일관성 탭에서 toc-body 항목은 제외한다', () => {
    const entries = buildTabEntries('consistency', [], [
      {
        find: 't1',
        replace: '',
        patternKind: 'toc-body',
        label: '목차',
        instances: [],
      },
      {
        find: 't2',
        replace: '',
        patternKind: 'compound-find',
        label: '규칙',
        instances: [{}],
      },
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0].group.label).toBe('규칙');
  });

  it('일관성 탭 — 본+보 0건은 제외, 문자열 찾기 0건은 유지', () => {
    const entries = buildTabEntries('consistency', [], [
      {
        find: 'auxiliary-item:본(-아/어) + 놓다',
        replace: '$0',
        patternKind: 'auxiliary-verb',
        label: '본(-아/어) + 놓다',
        groupDisplayLabel: '본(-아/어) + 놓다',
        instances: [],
      },
      {
        find: 'auxiliary-item:본(-아/어) + 가다',
        replace: '$0',
        patternKind: 'auxiliary-verb',
        label: '본(-아/어) + 가다',
        groupDisplayLabel: '본(-아/어) + 가다',
        instances: [{ pageNum: 1 }],
      },
      {
        find: 'lit',
        replace: 'lit',
        label: '세계경제',
        instances: [],
      },
    ]);
    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.group.label)).toEqual([
      '본(-아/어) + 가다',
      '세계경제',
    ]);
  });
});

describe('countTabTotalFindings', () => {
  it('instances 길이를 합산한다', () => {
    const total = countTabTotalFindings([
      { group: { instances: [{}, {}] }, source: 'spelling' },
      { group: { instances: [{}] }, source: 'spelling' },
    ]);
    expect(total).toBe(3);
  });
});

describe('isTabCheckDone', () => {
  it('탭에 따라 완료 플래그를 고른다', () => {
    expect(isTabCheckDone('spelling', true, false)).toBe(true);
    expect(isTabCheckDone('consistency', false, true)).toBe(true);
  });
});

describe('isSpellingResultsSlotOpen', () => {
  it('검수 중에는 기준 칸을 유지한다', () => {
    expect(
      isSpellingResultsSlotOpen({
        spellingCheckDone: false,
        allCheckRanAny: true,
        isChecking: true,
      }),
    ).toBe(false);
    expect(
      isSpellingResultsSlotOpen({
        spellingCheckDone: true,
        allCheckRanAny: true,
        isChecking: true,
      }),
    ).toBe(false);
  });

  it('검수가 끝나면 결과 칸을 연다', () => {
    expect(
      isSpellingResultsSlotOpen({
        spellingCheckDone: true,
        allCheckRanAny: true,
        isChecking: false,
      }),
    ).toBe(true);
    expect(
      isSpellingResultsSlotOpen({
        spellingCheckDone: false,
        allCheckRanAny: true,
        isChecking: false,
      }),
    ).toBe(true);
  });
});

describe('isUnifyAllCheckResultOpen', () => {
  it('검수 뒤 ⑤를 넣었으면 결과 헤더다', () => {
    expect(
      isUnifyAllCheckResultOpen({
        tabCheckDone: true,
        lastRunIncludesUnify: true,
      }),
    ).toBe(true);
  });

  it('검수 전이거나 ⑤를 뺐으면 검수 전 헤더다', () => {
    expect(
      isUnifyAllCheckResultOpen({
        tabCheckDone: false,
        lastRunIncludesUnify: true,
      }),
    ).toBe(false);
    expect(
      isUnifyAllCheckResultOpen({
        tabCheckDone: true,
        lastRunIncludesUnify: false,
      }),
    ).toBe(false);
  });
});

describe('lastAllCheckRanAny', () => {
  it('④만·⑤만·④+⑤만 true, 안 돌리면 false', () => {
    expect(lastAllCheckRanAny({ auxiliary: true })).toBe(true);
    expect(lastAllCheckRanAny({ unify: true })).toBe(true);
    expect(lastAllCheckRanAny({ auxiliary: true, unify: true })).toBe(true);
    expect(
      lastAllCheckRanAny({
        spelling: false,
        loanword: false,
        caution: false,
        auxiliary: false,
        unify: false,
      }),
    ).toBe(false);
    expect(lastAllCheckRanAny(null)).toBe(false);
  });
});

describe('getCenterRunLabel', () => {
  it('검수 중이면 검수 중…', () => {
    expect(getCenterRunLabel(true, { phase: 'check' })).toBe('검수 중…');
    expect(getCenterRunLabel(true, { phase: 'load' })).toBe('검수 실행');
  });
});

describe('clampPageNumber', () => {
  it('1..numPages 범위로 고정한다', () => {
    expect(clampPageNumber(0, 10)).toBe(1);
    expect(clampPageNumber(99, 10)).toBe(10);
    expect(clampPageNumber(5, 10)).toBe(5);
    expect(clampPageNumber(Number.NaN, 10)).toBe(1);
    expect(clampPageNumber(5, 0)).toBe(1);
  });
});

describe('shouldShowPdfViewer', () => {
  it('PDF가 있으면 맞춤법·일관성 탭 모두 뷰어를 연다', () => {
    expect(shouldShowPdfViewer(true)).toBe(true);
    expect(shouldShowPdfViewer(false)).toBe(false);
  });
});

describe('getSpellingTabLayoutClassName', () => {
  it('결과 유무에 따라 modifier를 붙인다', () => {
    expect(getSpellingTabLayoutClassName(true)).toContain('with-results');
    expect(getSpellingTabLayoutClassName(false)).toContain('rules-only');
  });
});
