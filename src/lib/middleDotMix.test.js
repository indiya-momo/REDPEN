import { describe, expect, it } from 'vitest';
import { findMiddleDotMixBookHits } from './middleDotMix.js';

const ARAEA = 'ㆍ'; // ㆍ
const MIDDOT = '·'; // ·

describe('가운뎃점 모양 혼용', () => {
  it('ㆍ가 많고 ·가 적으면 ·만 잡아 ㆍ로 바꾸라고 한다 (베이비 위스퍼 353·355줄)', () => {
    const hits = findMiddleDotMixBookHits([
      { pageNum: 1, text: `신체적${ARAEA}정서적${ARAEA}사회적 발달` },
      { pageNum: 2, text: `정서적${MIDDOT}사회적 요구` },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      pageNum: 2,
      index: 0,
      matchedText: `정서적${MIDDOT}`,
      suggestedText: `정서적${ARAEA}`,
    });
  });

  it('·가 많으면 ㆍ를 잡는다', () => {
    const hits = findMiddleDotMixBookHits([
      { pageNum: 1, text: `금${MIDDOT}은${MIDDOT}동메달, 남${ARAEA}북` },
    ]);
    expect(hits.map((h) => h.matchedText)).toEqual([`남${ARAEA}`]);
    expect(hits[0].suggestedText).toBe(`남${MIDDOT}`);
    expect(hits[0].index).toBe(9);
  });

  it('잇단 가운뎃점은 겹치지 않게 하나씩 잡는다', () => {
    const hits = findMiddleDotMixBookHits([
      {
        pageNum: 1,
        text: `가${ARAEA}나${ARAEA}다${ARAEA}라 마${MIDDOT}바${MIDDOT}사`,
      },
    ]);
    expect(hits.map((h) => [h.index, h.matchedText])).toEqual([
      [8, `마${MIDDOT}`],
      [10, `바${MIDDOT}`],
    ]);
  });

  it('한 모양만 쓴 책은 잡지 않는다', () => {
    expect(
      findMiddleDotMixBookHits([
        { pageNum: 1, text: `정서적${ARAEA}사회적 신체적${ARAEA}정서적` },
      ]),
    ).toEqual([]);
    expect(
      findMiddleDotMixBookHits([
        { pageNum: 1, text: `정서적${MIDDOT}사회적 신체적${MIDDOT}정서적` },
      ]),
    ).toEqual([]);
  });

  it('영문·가나 사이 점, 띄운 점은 세지도 잡지도 않는다', () => {
    expect(
      findMiddleDotMixBookHits([
        {
          pageNum: 1,
          text: `정서적${ARAEA}사회적 A${MIDDOT}B l${MIDDOT}l ジョン・スミス 가 ${MIDDOT} 나 호그 ${MIDDOT} 멜린다`,
        },
      ]),
    ).toEqual([]);
  });

  it('숫자 사이 점도 센다 (시리즈 권수 「1ㆍ2권」 vs 「1·2》」)', () => {
    const hits = findMiddleDotMixBookHits([
      { pageNum: 1, text: `《베이비 위스퍼 1${ARAEA}2》 혹시 1${ARAEA}2권을` },
      { pageNum: 9, text: `《베이비 위스퍼 1${MIDDOT}2》에 이런` },
    ]);
    expect(hits.map((h) => [h.pageNum, h.matchedText, h.suggestedText])).toEqual([
      [9, `1${MIDDOT}`, `1${ARAEA}`],
    ]);
  });

  it('가장 많이 쓴 모양이 동률이면 잡지 않는다', () => {
    expect(
      findMiddleDotMixBookHits([
        { pageNum: 1, text: `가${ARAEA}나 다${MIDDOT}라` },
      ]),
    ).toEqual([]);
  });

  it('한글 사이의 ・(U+30FB)·‧(U+2027)도 다수 모양으로 맞추라고 한다', () => {
    const hits = findMiddleDotMixBookHits([
      {
        pageNum: 1,
        text: `가${MIDDOT}나 다${MIDDOT}라 마・바 사‧아`,
      },
    ]);
    expect(hits.map((h) => [h.matchedText, h.suggestedText])).toEqual([
      ['마・', `마${MIDDOT}`],
      ['사‧', `사${MIDDOT}`],
    ]);
  });
});
