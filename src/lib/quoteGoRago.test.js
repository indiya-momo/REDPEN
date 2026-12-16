import { describe, expect, it } from 'vitest';
import { findQuoteGoHits } from './quoteGoRago.js';

describe('직접 인용 뒤 「고」', () => {
  it('닫는 큰따옴표 바로 뒤 「고」를 「라고」로 (베이비 위스퍼 657줄)', () => {
    const text = '모르겠어.”고 속을 끓이게 될 것이다.';
    const hits = findQuoteGoHits(text);
    expect(hits).toEqual([
      {
        index: text.indexOf('”'),
        matchedText: '”고',
        suggestedText: '”라고',
        kind: 'quote-go',
      },
    ]);
  });

  it('줄바꿈으로 갈린 「먹는다.”」 + 「고 했다」도 잡는다 (547~548줄)', () => {
    const text = '“돼지처럼 먹는다.”\n고 했다. 이때';
    const hits = findQuoteGoHits(text);
    expect(hits.map((h) => [h.matchedText, h.suggestedText])).toEqual([
      ['”\n고', '”라고'],
    ]);
    const crlf = findQuoteGoHits('“돼지처럼 먹는다.” \r\n고 했다.');
    expect(crlf.map((h) => h.matchedText)).toEqual(['” \r\n고']);
  });

  it('띄어 쓴 「” 고」와 곧은 따옴표 「"고」도 잡는다', () => {
    expect(findQuoteGoHits('“그렇다.” 고 했다').map((h) => h.suggestedText)).toEqual([
      '”라고',
    ]);
    expect(findQuoteGoHits('"그렇다."고 했다').map((h) => h.suggestedText)).toEqual([
      '"라고',
    ]);
  });

  it('맞는 형태 「”라고」 「”하고」는 잡지 않는다', () => {
    expect(findQuoteGoHits('“그렇다.”라고 했다. “좋아.” 하고 웃었다. “싫어.”하고')).toEqual(
      [],
    );
  });

  it('「고」 뒤에 한글이 이어지는 다른 낱말은 잡지 않는다', () => {
    expect(
      findQuoteGoHits('“그렇다.”고는 했지만 “정말요.”고요? “그래.”\n고개를 끄덕였다. “배가”\n고프다'),
    ).toEqual([]);
  });

  it('작은따옴표 뒤 「고」, 여는 곧은 따옴표는 잡지 않는다', () => {
    expect(findQuoteGoHits('‘이제 됐다’고 생각했다. 그는 \'됐다\'고 했다')).toEqual([]);
    expect(findQuoteGoHits('그는 "고 했다"를 읽었다')).toEqual([]);
  });

  it('빈 입력은 0', () => {
    expect(findQuoteGoHits('')).toEqual([]);
    expect(findQuoteGoHits(undefined)).toEqual([]);
  });
});
