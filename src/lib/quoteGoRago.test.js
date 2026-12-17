import { describe, expect, it } from 'vitest';
import {
  QUOTE_NEUN_LABEL,
  QUOTE_NEUN_TIP,
  findQuoteGoHits,
} from './quoteGoRago.js';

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

  it('문장 끝 부호 뒤 작은따옴표 「.’고」는 잡는다 (베이비 위스퍼 10529줄)', () => {
    const hits = findQuoteGoHits('‘오늘 밤에 아빠는 아빠 방에 가서 자야겠다.’고 말하세요.');
    expect(hits.map((h) => [h.matchedText, h.suggestedText])).toEqual([['’고', '’라고']]);
    expect(findQuoteGoHits('‘효과가 없다.’\n고 생각해서').map((h) => h.suggestedText)).toEqual(['’라고']);
    expect(findQuoteGoHits('‘됐다.’고개를 들었다')).toEqual([]);
  });

  it('빈 입력은 0', () => {
    expect(findQuoteGoHits('')).toEqual([]);
    expect(findQuoteGoHits(undefined)).toEqual([]);
  });
});

describe('직접 인용 뒤 「는」 → 「라는」', () => {
  it('마침표 + 닫는 큰따옴표 바로 뒤 「는」을 「라는」으로 (베이비 위스퍼 1889줄)', () => {
    const text = '하지만 “어둠이 깊으면 새벽이 온다.”는 말을 기억하자.';
    const hits = findQuoteGoHits(text);
    expect(hits).toEqual([
      {
        index: text.indexOf('”'),
        matchedText: '”는',
        suggestedText: '”라는',
        kind: 'quote-neun',
        label: QUOTE_NEUN_LABEL,
        tip: QUOTE_NEUN_TIP,
      },
    ]);
  });

  it('물음표·느낌표·줄임표 뒤도 잡는다 (604줄)', () => {
    const hits = findQuoteGoHits(
      '“왜 효과가 없을까요?”는 질문. “안 돼!”는 말. “글쎄……”는 대답.',
    );
    expect(hits.map((h) => h.suggestedText)).toEqual(['”라는', '”라는', '”라는']);
  });

  it('줄바꿈으로 갈린 「깬다.”」 + 「는 의미」도 잡는다 (6284줄)', () => {
    const text = '“45분마다 깬다.”\n는 의미가 된다.';
    const hits = findQuoteGoHits(text);
    expect(hits).toHaveLength(1);
    expect(hits[0].matchedText).toBe('”\n는');
    expect(hits[0].suggestedText).toBe('”라는');
  });

  it('곧은 따옴표도 본다', () => {
    expect(findQuoteGoHits('"그렇다."는 대답').map((h) => h.suggestedText)).toEqual([
      '"라는',
    ]);
  });

  it('종결 부호 없이 따옴표로 묶은 낱말 + 「는」은 잡지 않는다', () => {
    expect(findQuoteGoHits('“안아주기”는 효과가 있다. “천사 아기”는 순하다.')).toEqual([]);
  });

  it('맞는 형태 「.”라는」, 뒤에 한글이 이어지는 말은 잡지 않는다', () => {
    expect(
      findQuoteGoHits('“그렇다.”라는 말. “그렇다.”는데 “그렇다.”\n는커녕 ‘반복한다.’라는 말'),
    ).toEqual([]);
  });

  it('문장 끝 부호 + 닫는 작은따옴표 뒤 「는」도 잡는다 (베이비 위스퍼 10026줄)', () => {
    const hits = findQuoteGoHits('노아는 ‘내가 울면 엄마가 나를 안아준다.’는 것을 배웠다. ‘아기’는 잔다.');
    expect(hits.map((h) => [h.matchedText, h.suggestedText])).toEqual([['’는', '’라는']]);
  });

  it('「고」와 「는」이 섞여 있으면 앞에서부터 차례로 낸다', () => {
    const hits = findQuoteGoHits('“싫다.”는 말을 “좋다.”고 했다.');
    expect(hits.map((h) => h.kind)).toEqual(['quote-neun', 'quote-go']);
  });
});
