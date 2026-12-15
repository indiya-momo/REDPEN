import { describe, expect, it } from 'vitest';
import { discoverSpacingUnifyCandidates } from './unifyCandidateDiscover.js';
import {
  addUnifyChosenManualFindings,
  collectUnifyChosenManualFindings,
  fillUnifySeriesLabels,
  seriesLabelByClusterKey,
} from './unifyChosenToManualFindings.js';

describe('collectUnifyChosenManualFindings', () => {
  const page = { pageNum: 1, text: '조선 시대와 조선시대가 있다.' };

  it('고른 표기와 다른 출현만 수정 리스트 후보로 모은다', () => {
    const cluster = {
      key: '조선시대',
      variants: ['조선시대', '조선 시대'],
      occurrencesByVariant: {
        '조선 시대': [
          { pageNum: 1, index: 0, matchedText: '조선 시대' },
        ],
        조선시대: [{ pageNum: 1, index: 7, matchedText: '조선시대' }],
      },
    };
    const chosen = new Map([['조선시대', '조선시대']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      start: 0,
      matchedText: '조선 시대',
      replace: '조선시대',
      tip: '표기 통일 2건',
      unifyGroupCount: 2,
    });
  });

  it('이미 붙은 출현은 리스트에서 빼되 묶음 건수에는 넣는다', () => {
    const page = {
      pageNum: 1,
      text: '미국 경제와 미국경제와 미국 경제',
    };
    const cluster = {
      key: '미국경제',
      variants: ['미국경제', '미국 경제'],
      occurrencesByVariant: {
        '미국 경제': [
          { pageNum: 1, index: 0, matchedText: '미국 경제' },
          { pageNum: 1, index: 13, matchedText: '미국 경제' },
        ],
        미국경제: [{ pageNum: 1, index: 7, matchedText: '미국경제' }],
      },
    };
    const chosen = new Map([['미국경제', '미국경제']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.unifyGroupCount === 3)).toBe(true);
    expect(rows.find((row) => row.start === 0)?.tip).toBe('표기 통일 3건');
    expect(rows.filter((row) => row.tip)).toHaveLength(1);
  });

  it('같은 묶음 출현은 저장에 모두 남긴다', () => {
    const page = { pageNum: 1, text: '조선 시대 다음에 또 조선 시대' };
    const cluster = {
      key: '조선시대',
      variants: ['조선시대', '조선 시대'],
      occurrencesByVariant: {
        '조선 시대': [
          { pageNum: 1, index: 0, matchedText: '조선 시대' },
          { pageNum: 1, index: 12, matchedText: '조선 시대' },
        ],
      },
    };
    const chosen = new Map([['조선시대', '조선시대']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.fromUnify === true)).toBe(true);
    expect(rows.every((row) => row.checkId === 'unify')).toBe(true);
    expect(rows[0].tip).toBe('표기 통일 2건');
    expect(rows[1].tip).toBeUndefined();
  });

  it('visualText 위치를 page.text로 못 옮기면 위치 확인 필요로 표시한다', () => {
    const page = {
      pageNum: 1,
      text: '미국경제붕괴',
      visualText: '미국 경제 붕괴',
    };
    const cluster = {
      key: '경제붕괴',
      variants: ['경제붕괴', '경제 붕괴'],
      occurrencesByVariant: {
        '경제 붕괴': [
          { pageNum: 1, index: 3, matchedText: '경제 붕괴' },
        ],
      },
    };
    const chosen = new Map([['경제붕괴', '경제붕괴']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toHaveLength(1);
    expect(rows[0].tip).toBe('위치 확인 필요');
    expect(page.text.slice(rows[0].start, rows[0].end)).not.toBe(
      rows[0].matchedText,
    );
    const { groups, skipped } = addUnifyChosenManualFindings([], rows, [page]);
    expect(groups).toEqual([]);
    expect(skipped).toBe(1);
  });

  it('줄바꿈으로 나뉜 경제 붕괴도 리스트에 남긴다', () => {
    const page = { pageNum: 1, text: '경제\n붕괴' };
    const cluster = {
      key: '경제붕괴',
      variants: ['경제붕괴', '경제 붕괴'],
      occurrencesByVariant: {
        '경제 붕괴': [
          { pageNum: 1, index: 0, matchedText: '경제 붕괴' },
        ],
      },
    };
    const chosen = new Map([['경제붕괴', '경제붕괴']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toHaveLength(1);
    expect(rows[0].replace).toBe('경제붕괴');
    expect(rows[0].matchedText.replace(/\s+/g, '')).toBe('경제붕괴');
    expect(page.text.slice(rows[0].start, rows[0].end).replace(/\s+/g, '')).toBe(
      '경제붕괴',
    );
  });

  it('미국 경제 붕괴와 줄바꿈 출현 중 고칠 4건만 옮긴다', () => {
    const pages = [
      { pageNum: 1, text: '경제붕괴가 왔다.' },
      { pageNum: 2, text: '경제 붕괴가 왔다.' },
      { pageNum: 3, text: '미국 경제 붕괴가 왔다.' },
      { pageNum: 4, text: '경제\n붕괴가 왔다.' },
      { pageNum: 5, text: '또 경제 붕괴였다.' },
    ];
    const clusters = discoverSpacingUnifyCandidates(pages);
    const cluster = clusters.find((c) => c.key === '경제붕괴');
    expect(cluster).toBeTruthy();
    const chosen = new Map([['경제붕괴', '경제붕괴']]);
    const rows = collectUnifyChosenManualFindings(
      [cluster],
      chosen,
      pages,
    );
    expect(rows).toHaveLength(4);
    expect(rows.some((row) => row.pageNum === 1)).toBe(false);
    const usa = rows.find((row) => row.pageNum === 3);
    expect(usa?.matchedText).toBe('경제 붕괴');
    expect(usa?.replace).toBe('경제붕괴');
    expect(pages[2].text.slice(usa.start, usa.end)).toBe('경제 붕괴');
    expect(pages[2].text.slice(0, usa.start)).toContain('미국');
    const wrap = rows.find((row) => row.pageNum === 4);
    expect(wrap?.replace).toBe('경제붕괴');
    expect(wrap?.matchedText.replace(/\s+/g, '')).toBe('경제붕괴');
  });

  it('선택이 없으면 비운다', () => {
    const cluster = {
      key: '조선시대',
      variants: ['조선시대', '조선 시대'],
      occurrencesByVariant: {
        '조선 시대': [
          { pageNum: 1, index: 0, matchedText: '조선 시대' },
        ],
      },
    };
    expect(
      collectUnifyChosenManualFindings([cluster], new Map(), [page]),
    ).toEqual([]);
  });

  it('표기 통일 계열 라벨을 수정 리스트 행에 붙인다', () => {
    const cluster = {
      key: '마케팅업계',
      variants: ['마케팅업계', '마케팅 업계'],
      occurrencesByVariant: {
        '마케팅 업계': [
          { pageNum: 1, index: 0, matchedText: '마케팅 업계' },
        ],
      },
    };
    const page = { pageNum: 1, text: '마케팅 업계' };
    const chosen = new Map([['마케팅업계', '마케팅업계']]);
    const seriesByKey = new Map([['마케팅업계', '@업계']]);
    const rows = collectUnifyChosenManualFindings(
      [cluster],
      chosen,
      [page],
      seriesByKey,
    );
    expect(rows[0].unifySeriesLabel).toBe('@업계');
  });
});

describe('seriesLabelByClusterKey', () => {
  it('계열 두 클러스터만 라벨을 붙이고 2차가 1차를 덮는다', () => {
    const map = seriesLabelByClusterKey([
      {
        type: 'series',
        affixType: 'prefix',
        affix: '마케팅',
        label: '마케팅@',
        clusters: [{ key: '마케팅업계' }, { key: '마케팅회사' }],
      },
      {
        type: 'series',
        affixType: 'suffix',
        affix: '업계',
        label: '@업계',
        clusters: [{ key: '마케팅업계' }, { key: '택시업계' }],
      },
      {
        type: 'single',
        clusters: [{ key: '도쿄신오쿠보' }],
      },
    ]);
    expect(map.get('마케팅업계')).toBe('@업계');
    expect(map.get('마케팅회사')).toBe('마케팅@');
    expect(map.get('택시업계')).toBe('@업계');
    expect(map.has('도쿄신오쿠보')).toBe(false);
  });

  it('계열 한 클러스터도 라벨을 붙인다', () => {
    const map = seriesLabelByClusterKey([
      {
        type: 'series',
        affixType: 'suffix',
        affix: '업계',
        label: '@업계',
        clusters: [{ key: '마케팅업계' }],
      },
    ]);
    expect(map.get('마케팅업계')).toBe('@업계');
  });
});

describe('fillUnifySeriesLabels', () => {
  it('1차 @업계 세트에 속하는 2차 키에도 라벨을 붙인다', () => {
    const map = fillUnifySeriesLabels(
      ['마케팅업계', '보험업계', '도쿄신오쿠보'],
      [
        {
          type: 'series',
          affixType: 'suffix',
          affix: '업계',
          label: '@업계',
          clusters: [{ key: '마케팅업계' }, { key: '택시업계' }],
        },
      ],
    );
    expect(map.get('마케팅업계')).toBe('@업계');
    expect(map.get('보험업계')).toBe('@업계');
    expect(map.has('도쿄신오쿠보')).toBe(false);
  });
});

describe('addUnifyChosenManualFindings', () => {
  it('같은 자리는 한 번만 넣는다', () => {
    const page = { pageNum: 1, text: '조선 시대' };
    const manual = {
      pageNum: 1,
      start: 0,
      end: 5,
      matchedText: '조선 시대',
      replace: '조선시대',
    };
    const once = addUnifyChosenManualFindings([], [manual], [page]);
    const twice = addUnifyChosenManualFindings(once.groups, [manual], [page]);
    expect(once.groups[0].instances).toHaveLength(1);
    expect(once.skipped).toBe(0);
    expect(twice.groups[0].instances).toHaveLength(1);
    expect(twice.skipped).toBe(0);
  });
});
