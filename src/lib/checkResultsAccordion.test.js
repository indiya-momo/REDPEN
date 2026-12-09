import { describe, expect, it } from 'vitest';
import {
  builtinFolderEntries,
  countGroupsWithVisibleFindings,
  defaultOpenConsistencyCategory,
  defaultOpenSpellingCategory,
  filterSpellingResultSections,
  keepSpellingResultSection,
  resultsCategoryHeaderChecked,
  orderSpellingEntriesLikeResultsPanel,
  partitionConsistencyResultEntries,
  partitionSpellingResultEntries,
  sumVisibleFindings,
} from './checkResultsAccordion.js';

describe('partitionSpellingResultEntries', () => {
  it('category별로 나눈다', () => {
    const entries = [
      { source: 'spelling', group: { category: 'caution', label: 'a' } },
      { source: 'spelling', group: { category: 'spelling', label: 'b' } },
      { source: 'spelling', group: { category: 'loanword', label: 'c' } },
      { source: 'consistency', group: { category: 'literal', label: 'd' } },
    ];
    const parts = partitionSpellingResultEntries(entries);
    expect(parts.caution).toHaveLength(1);
    expect(parts.builtin).toHaveLength(1);
    expect(parts.loanword).toHaveLength(1);
    expect(parts.manual).toHaveLength(0);
  });

  it('manuscript-search 카테고리는 검색 칸', () => {
    const parts = partitionSpellingResultEntries([
      { source: 'spelling', group: { category: 'manuscript-search', label: '토끼' } },
    ]);
    expect(parts.search).toHaveLength(1);
    expect(parts.builtin).toHaveLength(0);
  });

  it('manual 카테고리는 수정 추가 칸', () => {
    const parts = partitionSpellingResultEntries([
      { source: 'spelling', group: { category: 'manual', label: '직접' } },
    ]);
    expect(parts.manual).toHaveLength(1);
    expect(parts.builtin).toHaveLength(0);
  });

  it('category 없는 spelling은 builtin으로', () => {
    const parts = partitionSpellingResultEntries([
      { source: 'spelling', group: { label: 'x' } },
    ]);
    expect(parts.builtin).toHaveLength(1);
  });

  it('묶음 이름이 외래어 표기법이면 category가 없어도 외래어 칸', () => {
    const parts = partitionSpellingResultEntries([
      {
        source: 'spelling',
        group: {
          category: 'spelling',
          dividerLabel: '외래어 표기법(영어)',
          label: '가디건',
        },
      },
    ]);
    expect(parts.loanword).toHaveLength(1);
    expect(parts.builtin).toHaveLength(0);
  });

  it('spacing:* 는 별도 배열(맞춤법 규칙 안 띄어쓰기 폴더용)에만 넣는다', () => {
    const parts = partitionSpellingResultEntries([
      {
        source: 'spelling',
        group: { category: 'spacing:numberUnit', label: '수사' },
      },
    ]);
    expect(parts.spacing).toHaveLength(1);
    expect(parts.builtin).toHaveLength(0);
    expect(parts.caution).toHaveLength(0);
    expect(parts.loanword).toHaveLength(0);
  });
});

describe('defaultOpenSpellingCategory', () => {
  it('띄어쓰기만 있어도 맞춤법 규칙 칸을 펼친다(띄어쓰기는 그 하위 폴더)', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [],
        builtin: [],
        loanword: [],
        spacing: [{}],
      }),
    ).toBe('builtin');
  });

  it('맞춤법 규칙 칸 목록은 일반 규칙 + 띄어쓰기 합계다', () => {
    expect(builtinFolderEntries({ builtin: [1, 2], spacing: [3] })).toEqual([1, 2, 3]);
    expect(builtinFolderEntries({ builtin: [1] })).toEqual([1]);
  });

  it('결과 화면 순: 검색·수정·맞춤법 규칙(일반 다음 띄어쓰기)·외래어·검토', () => {
    const ordered = orderSpellingEntriesLikeResultsPanel([
      { source: 'spelling', group: { category: 'spacing:symbol', label: '기호 모양' } },
      { source: 'spelling', group: { category: 'caution', label: 'c' } },
      { source: 'spelling', group: { category: 'loanword', label: 'l' } },
      { source: 'spelling', group: { category: 'spelling', label: '상수리 나무' } },
      { source: 'spelling', group: { category: 'manual', label: 'm' } },
      { source: 'spelling', group: { category: 'manuscript-search', label: 's' } },
    ]);
    expect(ordered.map((e) => e.group.label)).toEqual([
      's',
      'm',
      '상수리 나무',
      '기호 모양',
      'l',
      'c',
    ]);
  });

  it('검색이 있으면 그 칸을 우선 펼친다', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [{}],
        builtin: [{}],
        loanword: [],
        manual: [{}],
        search: [{}],
      }),
    ).toBe('search');
  });

  it('수정 추가가 있으면 그 칸을 우선 펼친다', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [{}],
        builtin: [{}],
        loanword: [],
        manual: [{}],
      }),
    ).toBe('manual');
  });

  it('검색·수정 추가 없으면 맞춤법 규칙을 펼친다(검토는 접힘)', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [{}],
        builtin: [{}],
        loanword: [],
        manual: [],
      }),
    ).toBe('builtin');
  });

  it('맞춤법 규칙이 없고 외래어가 있으면 외래어를 펼친다', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [{}],
        builtin: [],
        loanword: [{}],
        manual: [],
      }),
    ).toBe('loanword');
  });

  it('맞춤법·외래어가 없으면 편집자 검토를 펼친다', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [{}],
        builtin: [],
        loanword: [],
        manual: [],
      }),
    ).toBe('caution');
  });

  it('편집자 없으면 맞춤법', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [],
        builtin: [{}],
        loanword: [{}],
        manual: [],
      }),
    ).toBe('builtin');
  });

  it('수정 추가만 있으면 그 칸을 연다', () => {
    expect(
      defaultOpenSpellingCategory({
        caution: [],
        builtin: [],
        loanword: [],
        manual: [{}],
      }),
    ).toBe('manual');
  });
});

describe('partitionConsistencyResultEntries', () => {
  const unifyRules = [
    {
      find: '세계경제',
      replace: '세계˅경제',
      enabled: true,
      patternKind: 'compound-find',
      tailWord: '세계경제',
      consistencyUnifyEntry: true,
    },
  ];

  it('patternKind·unify로 나눈다', () => {
    const entries = [
      {
        source: 'consistency',
        group: {
          label: '세계경제',
          patternKind: 'compound-find',
          tailWord: '세계경제',
          instances: [1],
        },
      },
      {
        source: 'consistency',
        group: {
          label: '붉은표시',
          patternKind: 'compound-find',
          tailWord: '붉은표시',
          instances: [1],
        },
      },
      {
        source: 'consistency',
        group: {
          label: '@정부',
          patternKind: 'phrase-slot-find',
          instances: [1],
        },
      },
      {
        source: 'consistency',
        group: {
          label: '본+가다',
          patternKind: 'auxiliary-verb',
          instances: [1],
        },
      },
      {
        source: 'spelling',
        group: { category: 'caution', instances: [1] },
      },
    ];
    const parts = partitionConsistencyResultEntries(entries, unifyRules);
    expect(parts.unify).toHaveLength(1);
    expect(parts.literal).toHaveLength(1);
    expect(parts.common).toHaveLength(1);
    expect(parts.auxiliary).toHaveLength(1);
  });

  it('혼합 목록에서 맞춤법은 spelling, 본·보는 auxiliary로 나눈다', () => {
    const mixed = [
      { source: 'spelling', group: { category: 'spelling', instances: [1] } },
      {
        source: 'consistency',
        group: { patternKind: 'auxiliary-verb', instances: [1] },
      },
      {
        source: 'consistency',
        group: {
          patternKind: 'compound-find',
          tailWord: '붉은표시',
          instances: [1],
        },
      },
    ];
    const spellingParts = partitionSpellingResultEntries(mixed);
    const consistencyParts = partitionConsistencyResultEntries(mixed, []);
    expect(spellingParts.builtin).toHaveLength(1);
    expect(consistencyParts.auxiliary).toHaveLength(1);
    expect(consistencyParts.literal).toHaveLength(1);
  });
});

describe('defaultOpenConsistencyCategory', () => {
  it('표기 통일하기를 우선 펼친다', () => {
    expect(
      defaultOpenConsistencyCategory({
        literal: [{}],
        unify: [{}],
        common: [],
        auxiliary: [],
      }),
    ).toBe('unify');
  });

  it('없으면 다음 칸', () => {
    expect(
      defaultOpenConsistencyCategory({
        literal: [],
        unify: [],
        common: [{}],
        auxiliary: [{}],
      }),
    ).toBe('common');
  });
});

describe('sumVisibleFindings / countGroupsWithVisibleFindings', () => {
  const entries = [
    {
      source: 'spelling',
      group: { label: 'a', instances: [1, 2, 3] },
    },
    {
      source: 'spelling',
      group: { label: 'b', instances: [1, 2] },
    },
  ];

  it('visibleInstanceCount 없으면 전체 합', () => {
    expect(sumVisibleFindings(entries)).toBe(5);
    expect(countGroupsWithVisibleFindings(entries)).toBe(2);
  });

  it('표시 건수에 맞춰 합·기준 수를 줄인다', () => {
    const visibleInstanceCount = (_source, group) =>
      group.label === 'a' ? 0 : 2;
    expect(sumVisibleFindings(entries, visibleInstanceCount)).toBe(2);
    expect(
      countGroupsWithVisibleFindings(entries, visibleInstanceCount),
    ).toBe(1);
  });
});

describe('filterSpellingResultSections', () => {
  const emptyBuiltin = { id: 'builtin', entries: [] };
  const filledLoanword = { id: 'loanword', entries: [{}] };
  const emptyCaution = { id: 'caution', entries: [] };
  const emptyAux = { id: 'auxiliary', entries: [] };

  it('발견이 있으면 칸을 둔다', () => {
    expect(keepSpellingResultSection(filledLoanword, null)).toBe(true);
  });

  it('이번 검수에 넣은 ①~④는 발견 0이어도 칸을 둔다', () => {
    const ran = {
      spelling: true,
      loanword: true,
      caution: true,
      auxiliary: true,
    };
    expect(
      filterSpellingResultSections(
        [emptyBuiltin, filledLoanword, emptyCaution, emptyAux],
        ran,
      ),
    ).toEqual([emptyBuiltin, filledLoanword, emptyCaution, emptyAux]);
  });

  it('ran이 없으면 빈 칸은 뺀다', () => {
    expect(
      filterSpellingResultSections(
        [emptyBuiltin, filledLoanword, emptyCaution],
        null,
      ),
    ).toEqual([filledLoanword]);
  });
});

describe('resultsCategoryHeaderChecked', () => {
  const visible = () => true;
  const hidden = () => false;

  it('이번 검수에 넣은 칸은 발견 0이어도 켠다', () => {
    expect(resultsCategoryHeaderChecked([], visible, true)).toBe(true);
  });

  it('이번 검수에 안 넣은 빈 칸은 끈다', () => {
    expect(resultsCategoryHeaderChecked([], visible, false)).toBe(false);
  });

  it('발견이 있으면 PDF 표시만 본다', () => {
    const entries = [{ source: 'spelling', group: { label: 'a' } }];
    expect(resultsCategoryHeaderChecked(entries, visible, false)).toBe(true);
    expect(resultsCategoryHeaderChecked(entries, hidden, true)).toBe(false);
  });
});
