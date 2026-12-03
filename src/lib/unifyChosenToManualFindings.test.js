import { describe, expect, it } from 'vitest';
import {
  addUnifyChosenManualFindings,
  collectUnifyChosenManualFindings,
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
        조선시대: [{ pageNum: 1, index: 8, matchedText: '조선시대' }],
      },
    };
    const chosen = new Map([['조선시대', '조선시대']]);
    const rows = collectUnifyChosenManualFindings([cluster], chosen, [page]);
    expect(rows).toEqual([
      {
        pageNum: 1,
        start: 0,
        end: 5,
        matchedText: '조선 시대',
        replace: '조선시대',
        tip: '「조선시대」으로 통일',
      },
    ]);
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
      tip: '「조선시대」으로 통일',
    };
    const once = addUnifyChosenManualFindings([], [manual], [page]);
    const twice = addUnifyChosenManualFindings(once, [manual], [page]);
    expect(once[0].instances).toHaveLength(1);
    expect(twice[0].instances).toHaveLength(1);
  });
});
