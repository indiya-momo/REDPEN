import { describe, expect, it } from 'vitest';
import {
  addUnifyChosenManualFindings,
  collectUnifyChosenManualFindings,
} from './unifyChosenToManualFindings.js';

describe('collectUnifyChosenManualFindings', () => {
  const page = { pageNum: 1, text: '조선 시대와 조선시대가 있다.' };

  it('고른 표기와 이미 같은 출현을 모두 수정 리스트 후보로 모은다', () => {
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
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.start === 0)).toMatchObject({
      matchedText: '조선 시대',
      replace: '조선시대',
      tip: '표기 통일 2건',
      unifyGroupCount: 2,
    });
    expect(rows.find((row) => row.start === 7)).toMatchObject({
      matchedText: '조선시대',
      replace: '조선시대',
      unifyGroupCount: 2,
    });
    expect(rows.find((row) => row.start === 7)?.tip).toBeUndefined();
  });

  it('이미 붙은 출현도 묶음 건수에 넣는다', () => {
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
    expect(rows).toHaveLength(3);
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
    expect(rows[0].tip).toBe('표기 통일 2건');
    expect(rows[1].tip).toBeUndefined();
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
    const twice = addUnifyChosenManualFindings(once, [manual], [page]);
    expect(once[0].instances).toHaveLength(1);
    expect(twice[0].instances).toHaveLength(1);
  });
});
