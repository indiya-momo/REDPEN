import { describe, expect, it } from 'vitest';
import {
  formatSearchHitPosition,
  nextSearchHitIndex,
} from './searchManuscript.js';

describe('nextSearchHitIndex', () => {
  const hits = [
    { pageNum: 1, start: 0 },
    { pageNum: 2, start: 4 },
    { pageNum: 2, start: 10 },
  ];

  it('다음 건으로 넘어가고 마지막은 처음으로', () => {
    expect(nextSearchHitIndex(hits, hits[0])).toBe(1);
    expect(nextSearchHitIndex(hits, hits[1])).toBe(2);
    expect(nextSearchHitIndex(hits, hits[2])).toBe(0);
  });

  it('선택이 없으면 첫 건', () => {
    expect(nextSearchHitIndex(hits, null)).toBe(0);
    expect(nextSearchHitIndex([], null)).toBe(-1);
  });
});

describe('formatSearchHitPosition', () => {
  it('1/N로 보여 준다', () => {
    expect(formatSearchHitPosition(0, 10)).toBe('1/10');
    expect(formatSearchHitPosition(9, 10)).toBe('10/10');
    expect(formatSearchHitPosition(0, 0)).toBe('');
    expect(formatSearchHitPosition(-1, 3)).toBe('');
  });
});
