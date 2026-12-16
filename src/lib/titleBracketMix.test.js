import { describe, expect, it } from 'vitest';
import { findTitleBracketMixBookHits } from './titleBracketMix.js';

describe('작품명 괄호 모양 혼용', () => {
  it('혼용이면 소수 모양만 hit', () => {
    const hits = findTitleBracketMixBookHits([
      {
        pageNum: 1,
        text: '<IDOL> <블랙 교칙>\n〈슈칸신보〉 〈ZIP!〉 〈셋〉',
      },
    ]);
    expect(hits.map((h) => h.matchedText)).toEqual(['<IDOL>', '<블랙 교칙>']);
    expect(hits[0].suggestedText).toBe('〈IDOL〉');
    expect(hits[1].suggestedText).toBe('〈블랙 교칙〉');
  });

  it('한 모양뿐이면 0', () => {
    expect(
      findTitleBracketMixBookHits([
        { pageNum: 1, text: '<IDOL> <블랙 교칙>' },
      ]),
    ).toEqual([]);
    expect(
      findTitleBracketMixBookHits([
        { pageNum: 1, text: '〈슈칸신보〉 〈ZIP!〉' },
      ]),
    ).toEqual([]);
  });

  it('1 < 2 > 0 같은 수식은 제외', () => {
    expect(
      findTitleBracketMixBookHits([
        { pageNum: 1, text: '1 < 2 > 0 〈제목〉' },
      ]),
    ).toEqual([]);
  });
});
