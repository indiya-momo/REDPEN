import { describe, expect, it } from 'vitest';
import { findDigitManElapsedHits } from './digitManElapsedSpacing.js';

describe('숫자+단위 뒤 「만」 띄어쓰기', () => {
  it('40분만에 → 40분 만에', () => {
    expect(findDigitManElapsedHits('40분만에 잠들었다')).toEqual([
      expect.objectContaining({ matchedText: '40분만', suggestedText: '40분 만' }),
    ]);
  });
  it('3년만이다 → 3년 만이다', () => {
    expect(findDigitManElapsedHits('3년만이다')).toHaveLength(1);
  });
  it('이미 띄운 꼴은 두기', () => {
    expect(findDigitManElapsedHits('40분 만에')).toEqual([]);
  });
  it('한정 조사 「만」은 두기', () => {
    expect(findDigitManElapsedHits('10분만 기다려')).toEqual([]);
    expect(findDigitManElapsedHits('3번만 해 봐')).toEqual([]);
  });
  it('수 단위 「만」(1만에)은 두기', () => {
    expect(findDigitManElapsedHits('1만에 팔렸다')).toEqual([]);
  });
});

describe('줄바꿈', () => {
  it('40↵분만에 → 40분 만에', () => {
    expect(findDigitManElapsedHits('40\n분만에')).toEqual([
      expect.objectContaining({ matchedText: '40\n분만', suggestedText: '40분 만' }),
    ]);
  });
});
