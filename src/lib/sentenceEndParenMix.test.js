import { describe, expect, it } from 'vitest';
import { findSentenceEndParenMixBookHits } from './sentenceEndParenMix.js';

describe('마침표 뒤 괄호 띄어쓰기 혼용', () => {
  it('붙인 쪽이 많으면 띄운 「다. (」만 잡아 붙이라고 한다 (베이비 위스퍼 1638줄)', () => {
    const hits = findSentenceEndParenMixBookHits([
      { pageNum: 10, text: '필요하다.(494쪽 참고) 그리고 먹는다.(다음 장)' },
      { pageNum: 11, text: '모른다. (일과를 전환하는 방법은 67쪽 참고)' },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      pageNum: 11,
      index: 2,
      matchedText: '다. (',
      suggestedText: '다.(',
    });
  });

  it('띄운 쪽이 많으면 붙인 「다.(」를 잡는다', () => {
    const hits = findSentenceEndParenMixBookHits([
      { pageNum: 1, text: '하다. (아직) 했다. (참고) 간다.(예)' },
    ]);
    expect(hits.map((h) => [h.index, h.matchedText, h.suggestedText])).toEqual([
      [19, '다.(', '다. ('],
    ]);
  });

  it('한쪽만 쓰거나 동률이면 잡지 않는다', () => {
    expect(
      findSentenceEndParenMixBookHits([{ pageNum: 1, text: '하다.(가) 했다.(나)' }]),
    ).toEqual([]);
    expect(
      findSentenceEndParenMixBookHits([{ pageNum: 1, text: '하다.(가) 했다. (나)' }]),
    ).toEqual([]);
  });

  it('영문 약어·닫는 괄호 뒤·줄바꿈·물음표는 세지 않는다', () => {
    expect(
      findSentenceEndParenMixBookHits([
        {
          pageNum: 1,
          text: '하다.(가) 했다.(나) E.A.S.Y. (일과) Y. (예) 한다). (참고) 했다.\n(줄) 시간인가? (배고픔)',
        },
      ]),
    ).toEqual([]);
  });
});
