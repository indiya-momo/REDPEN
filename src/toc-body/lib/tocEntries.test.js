import { describe, expect, it } from 'vitest';
import { parseTocBodyEntries } from './tocEntries.js';

const titles = (text) =>
  parseTocBodyEntries(text, {}).map((e) => [e.title, e.tocPage]);

describe('parseTocBodyEntries', () => {
  it('자간을 벌린 장 번호(제 1 0 장)를 한 번호로 읽는다', () => {
    const text = [
      '제 9 장  바다',
      '산책 기록  304 | 첫마당  307',
      '제 1 0 장  산책',
      '바다 이야기  344',
    ].join('\n');
    expect(titles(text).map(([t]) => t)).toEqual([
      '제 9 장 바다',
      '산책 기록',
      '첫마당',
      '제 10 장 산책',
      '바다 이야기',
    ]);
  });

  it('장 이름이 붙은 제목 줄은 다음 줄 꼭지와 잇지 않는다', () => {
    const text = ['제 3 장  첫 바다', '바다 산책  102 | 첫마당  117'].join(
      '\n',
    );
    expect(titles(text)).toEqual([
      ['제 3 장 첫 바다', null],
      ['바다 산책', 102],
      ['첫마당', 117],
    ]);
  });
});
