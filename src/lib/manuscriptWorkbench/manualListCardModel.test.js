import { describe, expect, it } from 'vitest';
import {
  buildManualListRows,
  chapterTitleByPage,
  countManualListKinds,
  countManualListTabs,
  filterManualListRows,
  groupManualListRowsByPage,
  readReviewedMap,
  writeReviewedMap,
} from './manualListCardModel.js';

function memoryStorage() {
  /** @type {Record<string, string>} */
  const store = {};
  return {
    getItem: (key) => (Object.hasOwn(store, key) ? store[key] : null),
    setItem: (key, value) => {
      store[key] = String(value);
    },
  };
}

describe('buildManualListRows', () => {
  it('텍스트 수정은 화살표로 잇고, 줄바꿈은 원문만 둔다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '그랫다',
          replace: '그랬다',
          instances: [
            {
              pageNum: 2,
              index: 10,
              matchedText: '그랫다',
              suggestedText: '그랬다',
            },
          ],
        },
      ],
      layoutMarks: [
        {
          id: 'lm-1',
          pageNum: 2,
          index: 4,
          kind: 'paraSplit',
          before: '문장 ',
          after: '시작',
        },
      ],
      formatPageLabel: (n) => `${n}P`,
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      kindId: 'manual-add',
      kind: '텍스트 수정',
      content: '그랫다 → 그랬다',
      pageLabel: '2P',
    });
    expect(rows[1]).toMatchObject({
      kindId: 'paraSplit',
      kind: '줄바꿈',
      content: '문장 시작',
    });
    expect(rows[1].content.includes('→')).toBe(false);
  });

  it('맞춤법만 목록에 넣고 수동 추가는 건너뛴다', () => {
    const rows = buildManualListRows({
      spellingGroups: [
        {
          category: 'builtin',
          find: '되요',
          replace: '돼요',
          instances: [{ pageNum: 1, index: 0, matchedText: '되요' }],
        },
        {
          category: 'manual',
          instances: [{ pageNum: 1, index: 1, matchedText: '건너뜀' }],
        },
      ],
    });
    expect(rows.map((row) => row.kindId)).toEqual(['spelling']);
    expect(rows[0].kind).toBe('맞춤법');
  });
});

describe('filterManualListRows', () => {
  const rows = [
    {
      key: 'a',
      pageNum: 1,
      pageLabel: '1P',
      kindId: 'manual-add',
      kind: '텍스트 수정',
      content: '그랫다 → 그랬다',
    },
    {
      key: 'b',
      pageNum: 12,
      pageLabel: '12P',
      kindId: 'paraGap',
      kind: '행갈이',
      content: '문단',
    },
  ];

  it('쪽수·낱말로 찾는다', () => {
    expect(filterManualListRows({ rows, query: '12', tab: 'all' }).map((r) => r.key)).toEqual([
      'b',
    ]);
    expect(
      filterManualListRows({ rows, query: '그랬다', tab: 'all' }).map((r) => r.key),
    ).toEqual(['a']);
  });

  it('미확인 탭은 확인한 줄을 뺀다', () => {
    const reviewedMap = { a: true };
    expect(
      filterManualListRows({
        rows,
        tab: 'unreviewed',
        reviewedMap,
      }).map((r) => r.key),
    ).toEqual(['b']);
    expect(
      filterManualListRows({
        rows,
        tab: 'reviewed',
        reviewedMap,
      }).map((r) => r.key),
    ).toEqual(['a']);
  });

  it('유형 칩은 고른 것만 남긴다', () => {
    expect(
      filterManualListRows({
        rows,
        tab: 'all',
        kindIds: ['paraGap'],
      }).map((r) => r.key),
    ).toEqual(['b']);
  });
});

describe('countManualListTabs / kinds', () => {
  const rows = [
    { key: 'a', kindId: 'manual-add', pageNum: 1, pageLabel: '1P', content: '가' },
    { key: 'b', kindId: 'indent', pageNum: 2, pageLabel: '2P', content: '나' },
  ];

  it('탭·칩 숫자를 센다', () => {
    const reviewedMap = { a: true };
    expect(countManualListTabs(rows, '', [], reviewedMap)).toEqual({
      unreviewed: 1,
      reviewed: 1,
      all: 2,
    });
    expect(countManualListKinds(rows, '', 'all', {})).toMatchObject({
      'manual-add': 1,
      indent: 1,
      paraSplit: 0,
    });
  });
});

describe('groupManualListRowsByPage', () => {
  it('쪽 순으로 묶는다', () => {
    const groups = groupManualListRowsByPage([
      { key: 'b', pageNum: 9, pageLabel: '9P', payload: { index: 1 } },
      { key: 'a', pageNum: 2, pageLabel: '2P', payload: { index: 0 } },
      { key: 'c', pageNum: 9, pageLabel: '9P', payload: { index: 0 } },
    ]);
    expect(groups.map((g) => g.pageNum)).toEqual([2, 9]);
    expect(groups[1].rows.map((r) => r.key)).toEqual(['c', 'b']);
  });
});

describe('chapterTitleByPage', () => {
  it('목차 제목을 쪽에 붙인다', () => {
    const map = chapterTitleByPage([
      { label: '2장 고양이', instances: [{ pageNum: 4 }] },
    ]);
    expect(map.get(4)).toBe('2장 고양이');
  });
});

describe('reviewed map persist', () => {
  it('같은 저장소에 다시 읽으면 확인 상태가 남는다', () => {
    const storage = memoryStorage();
    writeReviewedMap('pdf-a', { 'manual:1:0:가': true }, storage);
    expect(readReviewedMap('pdf-a', storage)).toEqual({
      'manual:1:0:가': true,
    });
    expect(readReviewedMap('pdf-b', storage)).toEqual({});
  });
});
