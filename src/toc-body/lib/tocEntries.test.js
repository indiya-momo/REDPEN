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

describe('♥ 꼭지 목록', () => {
  it('♥로 나눈 꼭지는 쪽수 없이 항목이 되고, 줄 끝 ♥ 밖의 줄머리는 앞 꼭지에 이어진다', async () => {
    const { parseTocBodyEntries: parse } = await import('./tocEntries.js');
    const text = [
      '1장 바다 산책 41',
      '파도 소리♥ 출발하',
      '기: 연령별 지침♥ 모래성과',
      '성♥',
      '그런데',
      '왜 하나요?',
      '2장 둘째 77',
    ].join('\n');
    const entries = parse(text, { joinAcrossLines: false });
    expect(entries.map((e) => [e.title, e.tocPage])).toEqual([
      ['1장 바다 산책', 41],
      ['파도 소리', null],
      ['출발하기: 연령별 지침', null],
      ['모래성과성', null],
      ['그런데왜 하나요?', null],
      ['2장 둘째', 77],
    ]);
    expect(entries[4].titleAlts).toContain('그런데 왜 하나요?');
  });

  it('♥ 목차줄 꼭지는 길이나 쉼표가 있어도 목차 항목으로 남는다', async () => {
    const { parseTocBodyEntries: parse, selectTocListingEntries } = await import(
      './tocEntries.js'
    );
    const text = [
      '차례',
      '1장 바다 41',
      '애덤, 악몽 같은 아기♥ 낮의 일과를 변화시켜서 밤의 수면 문제를 해결한다',
    ].join('\n');
    const picked = selectTocListingEntries(
      parse(text, { joinAcrossLines: false }),
    ).map((e) => e.title);
    expect(picked).toEqual([
      '1장 바다',
      '애덤, 악몽 같은 아기',
      '낮의 일과를 변화시켜서 밤의 수면 문제를 해결한다',
    ]);
  });
});
