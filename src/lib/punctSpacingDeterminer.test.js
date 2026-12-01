import { describe, expect, it, vi } from 'vitest';
import { findPunctSpacingHits, findPunctSpacingHitsWith } from './punctSpacing.js';

/** 첫 토큰만 주어진 품사로 돌려주는 가짜 Kiwi */
function fakeAnalyze(tag) {
  return vi.fn((s) => [{ str: s[0], tag, position: 0, length: 1 }]);
}

describe('문장부호 — 닫는 따옴표 뒤 띄어 쓴 「이」', () => {
  const text = '돌려줘라.” 이 시점에서 나는';

  it('지시 관형사 「이」(MM)면 조사로 보지 않는다', () => {
    expect(findPunctSpacingHitsWith(text, fakeAnalyze('MM'))).toEqual([]);
  });

  it('조사 「이」(JKS)면 기존처럼 붙임을 제안한다', () => {
    expect(findPunctSpacingHitsWith(text, fakeAnalyze('JKS'))).toEqual([
      expect.objectContaining({ matchedText: '” 이', suggestedText: '”이', kind: 'close-josa' }),
    ]);
  });

  it('분석이 없으면(Kiwi 미로드) 판정할 수 없으므로 카드를 만들지 않는다', () => {
    expect(findPunctSpacingHitsWith(text, () => null)).toEqual([]);
  });

  it('첫 토큰이 「이」가 아니면 카드를 만들지 않는다', () => {
    const other = () => [{ str: '이것', tag: 'NP', position: 0, length: 2 }];
    expect(findPunctSpacingHitsWith(text, other)).toEqual([]);
  });

  it('Kiwi가 없는 기본 호출은 「이」 카드를 만들지 않는다', () => {
    expect(findPunctSpacingHits('“가나다” 이 말을 했다.')).toEqual([]);
  });

  it('붙여 쓴 「”이」는 검사 대상이 아니다', () => {
    expect(findPunctSpacingHitsWith('돌려줘라.”이 시점', fakeAnalyze('JKS'))).toEqual([]);
  });

  it('다른 조사(가)는 분석기를 거치지 않고 기존처럼 붙임을 제안한다', () => {
    const analyze = vi.fn(() => null);
    expect(findPunctSpacingHitsWith('“가나다” 가 맞다', analyze)).toEqual([
      expect.objectContaining({ matchedText: '” 가', suggestedText: '”가', kind: 'close-josa' }),
    ]);
    expect(analyze).not.toHaveBeenCalled();
  });
});
