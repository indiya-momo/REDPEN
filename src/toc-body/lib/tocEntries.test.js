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

describe('┃ 목록 줄바꿈', () => {
  it('글자 위치가 있는 목차에서도 ┃ 목록 끝 항목이 다음 줄로 이어지면 잇는다', async () => {
    const { parseTocBodyEntries: parse } = await import('./tocEntries.js');
    const text = [
      '1장 바다와 산책 23',
      '파도 소리 | 바닷가에서 신발을 맞',
      '이하다 | 모래성',
      '| 저녁노을',
    ].join('\n');
    const titles = parse(text, { joinAcrossLines: false }).map((e) => e.title);
    expect(titles).toContain('바닷가에서 신발을 맞이하다');
    expect(titles).toContain('모래성');
    expect(titles).toContain('저녁노을');
    expect(titles).not.toContain('이하다');
  });
});
