import { describe, expect, it } from 'vitest';
import { buildPrintPageIndex } from './printPageIndex.js';
import { continueLeadingPageNumbers } from './leadingPageNumbers.js';

const pageNums = Array.from({ length: 12 }, (_, i) => i + 1);
const printOf = (index) => pageNums.map((n) => index.get(n).printStart);

describe('continueLeadingPageNumbers', () => {
  it('맞춘 곳 앞 번호가 뒤와 겹치면 같은 간격으로 이어 매긴다', () => {
    // 파일 8장 = 6쪽으로 맞췄고, 그 앞은 파일 번호 그대로
    const index = buildPrintPageIndex(pageNums, (n) =>
      String(n < 8 ? n : n - 2),
    );
    expect(printOf(continueLeadingPageNumbers(index))).toEqual([
      -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('겹치지 않으면 그대로 둔다', () => {
    const index = buildPrintPageIndex(pageNums, (n) =>
      String(n - 2 > 0 ? n - 2 : n - 3),
    );
    expect(continueLeadingPageNumbers(index)).toBe(index);
    const plain = buildPrintPageIndex(pageNums, (n) => String(n));
    expect(continueLeadingPageNumbers(plain)).toBe(plain);
  });

  it('펼침면 대장은 손대지 않는다', () => {
    const index = buildPrintPageIndex([1, 2, 3], (n) =>
      n === 1 ? '1' : `${n * 2 - 2}-${n * 2 - 1}`,
    );
    expect(continueLeadingPageNumbers(index)).toBe(index);
  });
});
