import { describe, expect, it } from 'vitest';
import { coverPageNums, withoutCoverPages } from './coverPages.js';

const page = (pageNum, width, height) => ({ pageNum, text: '', width, height });

describe('표지 쪽 가리기', () => {
  it('맨 앞뒤에 붙은, 본문과 크기가 다른 쪽을 표지로 본다', () => {
    const pages = [
      page(1, 564, 812),
      page(2, 377, 812),
      page(3, 397, 612),
      page(4, 397, 612),
      page(5, 397.5, 612),
      page(6, 411, 812),
      page(7, 536, 812),
    ];
    expect([...coverPageNums(pages)]).toEqual([1, 2, 7, 6]);
    expect(withoutCoverPages(pages).map((p) => p.pageNum)).toEqual([3, 4, 5]);
  });

  it('본문 사이에 크기가 다른 쪽(접지 등)은 빼지 않는다', () => {
    const pages = [page(1, 397, 612), page(2, 800, 612), page(3, 397, 612), page(4, 397, 612)];
    expect(coverPageNums(pages).size).toBe(0);
  });

  it('쪽 크기를 모르면 아무것도 빼지 않는다', () => {
    const pages = [{ pageNum: 1, text: '' }, { pageNum: 2, text: '' }, { pageNum: 3, text: '' }];
    expect(withoutCoverPages(pages)).toBe(pages);
  });
});
