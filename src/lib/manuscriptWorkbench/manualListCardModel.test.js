import { describe, expect, it } from 'vitest';
import {
  buildManualListRows,
  chapterTitleByPage,
  countManualListKinds,
  countManualListTabs,
  filterManualListRows,
  groupManualListRows,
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

  it('표기 통일 묶음은 나온 쪽마다 줄을 둔다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '조선 시대',
          replace: '조선시대',
          fromUnify: true,
          instances: [
            {
              pageNum: 4,
              index: 2,
              matchedText: '조선 시대',
              suggestedText: '조선시대',
              fromUnify: true,
            },
            {
              pageNum: 1,
              index: 8,
              matchedText: '조선 시대',
              suggestedText: '조선시대',
              fromUnify: true,
            },
            {
              pageNum: 1,
              index: 0,
              matchedText: '조선 시대',
              suggestedText: '조선시대',
              fromUnify: true,
            },
          ],
        },
      ],
      formatPageLabel: (n) => `${n}P`,
    });
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.pageNum)).toEqual([1, 1, 4]);
    expect(rows.map((row) => row.kind)).toEqual([
      '표기 통일',
      '표기 통일',
      '표기 통일',
    ]);
    expect(rows.every((row) => row.count === 1)).toBe(true);
    expect(rows[0]).toMatchObject({
      content: '조선 시대 → 조선시대',
      pageLabel: '1P',
      payload: { index: 0, pageNum: 1 },
    });
  });

  it('이미 붙은 출현을 포함한 묶음 건수를 쓴다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '미국 경제',
          replace: '미국경제',
          fromUnify: true,
          instances: [
            {
              pageNum: 41,
              index: 0,
              matchedText: '미국 경제',
              suggestedText: '미국경제',
              fromUnify: true,
              unifyGroupCount: 8,
            },
          ],
        },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('표기 통일');
    expect(rows[0].count).toBe(1);
  });

  it('검수 ①~⑤에서 넣은 줄은 그 칸 이름을 쓴다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '그 중',
          replace: '그중',
          instances: [
            {
              pageNum: 41,
              index: 0,
              matchedText: '그 중',
              suggestedText: '그중',
              checkId: 'spelling',
            },
          ],
        },
      ],
    });
    expect(rows[0].kind).toBe('맞춤법 규칙');
    expect(rows[0].content).toBe('그 중 → 그중');
  });

  it('저장 id가 없어도 검수 결과 같은 자리면 칸 이름을 쓴다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '잊혀지',
          replace: '잊히',
          instances: [
            {
              pageNum: 2,
              index: 10,
              matchedText: '잊혀지',
              suggestedText: '잊히',
            },
          ],
        },
      ],
      originGroups: [
        {
          category: 'spelling',
          find: '잊혀지',
          replace: '잊히',
          instances: [
            { pageNum: 2, index: 10, matchedText: '잊혀지' },
          ],
        },
      ],
    });
    expect(rows[0].kind).toBe('맞춤법 규칙');
  });

  it('직접 넣은 한 줄은 텍스트 수정으로 둔다', () => {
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
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('텍스트 수정');
  });

  it('자동 검수 맞춤법은 수정 리스트에 넣지 않는다', () => {
    const rows = buildManualListRows({
      spellingGroups: [
        {
          category: 'builtin',
          find: '되요',
          replace: '돼요',
          instances: [{ pageNum: 1, index: 0, matchedText: '되요' }],
        },
      ],
    });
    expect(rows).toEqual([]);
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

describe('groupManualListRows', () => {
  it('표기 통일은 같은 말로 묶고 쪽은 펼침용으로 둔다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '전문회사',
          replace: '전문 회사',
          fromUnify: true,
          instances: [
            {
              pageNum: 23,
              index: 2,
              matchedText: '전문회사',
              suggestedText: '전문 회사',
              fromUnify: true,
            },
            {
              pageNum: 22,
              index: 8,
              matchedText: '전문회사',
              suggestedText: '전문 회사',
              fromUnify: true,
            },
          ],
        },
      ],
      formatPageLabel: (n) => `${n}P`,
    });
    const groups = groupManualListRows(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      type: 'phrase',
      find: '전문회사',
      replace: '전문 회사',
      count: 2,
    });
    expect(groups[0].rows.map((row) => row.pageNum)).toEqual([22, 23]);
  });

  it('띄운 자리가 다른 말은 따로 둔다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '냉동 식품',
          replace: '냉동식품',
          fromUnify: true,
          instances: [
            {
              pageNum: 382,
              index: 0,
              matchedText: '냉동 식품',
              suggestedText: '냉동식품',
              fromUnify: true,
            },
          ],
        },
        {
          find: '냉 동식품',
          replace: '냉동식품',
          fromUnify: true,
          instances: [
            {
              pageNum: 384,
              index: 0,
              matchedText: '냉 동식품',
              suggestedText: '냉동식품',
              fromUnify: true,
            },
          ],
        },
      ],
    });
    const groups = groupManualListRows(rows);
    expect(groups.map((g) => g.find)).toEqual(['냉동 식품', '냉 동식품']);
  });

  it('표기 통일 계열은 두 말 이상일 때만 대분류로 묶는다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '마케팅 업계',
          replace: '마케팅업계',
          fromUnify: true,
          instances: [
            {
              pageNum: 10,
              index: 0,
              matchedText: '마케팅 업계',
              suggestedText: '마케팅업계',
              fromUnify: true,
              unifySeriesLabel: '@업계',
            },
          ],
        },
        {
          find: '택시 업계',
          replace: '택시업계',
          fromUnify: true,
          instances: [
            {
              pageNum: 12,
              index: 0,
              matchedText: '택시 업계',
              suggestedText: '택시업계',
              fromUnify: true,
              unifySeriesLabel: '@업계',
            },
          ],
        },
        {
          find: '도쿄 신오쿠보',
          replace: '도쿄신오쿠보',
          fromUnify: true,
          instances: [
            {
              pageNum: 8,
              index: 0,
              matchedText: '도쿄 신오쿠보',
              suggestedText: '도쿄신오쿠보',
              fromUnify: true,
            },
          ],
        },
      ],
    });
    const groups = groupManualListRows(rows);
    expect(groups.map((g) => g.type)).toEqual(['phrase', 'series']);
    const series = groups.find((g) => g.type === 'series');
    expect(series).toMatchObject({
      seriesLabel: '@업계',
      count: 2,
    });
    expect(series.children.map((c) => c.find)).toEqual([
      '마케팅 업계',
      '택시 업계',
    ]);
    expect(groups.find((g) => g.type === 'phrase')?.find).toBe('도쿄 신오쿠보');
  });

  it('계열 라벨이 하나여도 대분류로 둔다', () => {
    const rows = buildManualListRows({
      manualGroups: [
        {
          find: '마케팅 업계',
          replace: '마케팅업계',
          fromUnify: true,
          instances: [
            {
              pageNum: 10,
              index: 0,
              matchedText: '마케팅 업계',
              suggestedText: '마케팅업계',
              fromUnify: true,
              unifySeriesLabel: '@업계',
            },
          ],
        },
      ],
    });
    const groups = groupManualListRows(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      type: 'series',
      seriesLabel: '@업계',
      count: 1,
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
    expect(groups[0].count).toBe(1);
    expect(groups[1].count).toBe(2);
  });

  it('표기 통일 묶음은 쪽 머리에 N건을 쓴다', () => {
    const groups = groupManualListRowsByPage([
      {
        key: 'u',
        pageNum: 22,
        pageLabel: '22P',
        count: 10,
        payload: { index: 0 },
      },
    ]);
    expect(groups[0].count).toBe(10);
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
