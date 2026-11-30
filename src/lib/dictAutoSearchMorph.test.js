import { describe, expect, it } from 'vitest';
import { dictAutoSearchContextWindow, judgeNounJoinByMorph } from './dictAutoSearchMorph.js';

function tokens(...parts) {
  return { tokens: parts.map(([str, tag]) => ({ str, tag })) };
}

describe('judgeNounJoinByMorph', () => {
  it('마지막 조각이 명사이고 조각 끝에서 끝나면 붙인다', () => {
    const window = '놀이 기구';
    expect(judgeNounJoinByMorph(window, 3, 5, tokens(['놀이', 'NNG'], ['기구', 'NNG']))).toBe(
      'join',
    );
  });

  it('뒤 글자와 이어져 한 명사면 뺀다', () => {
    const window = '가지 문제';
    expect(judgeNounJoinByMorph(window, 3, 4, tokens(['가지', 'NNG'], ['문제', 'NNG']))).toBe(
      'drop',
    );
  });

  it('마지막 조각이 관형사면 뺀다', () => {
    const window = '보통 세 살';
    expect(
      judgeNounJoinByMorph(window, 3, 4, tokens(['보통', 'NNG'], ['세', 'MM'], ['살', 'NNB'])),
    ).toBe('drop');
  });

  it('마지막 조각이 용언이면 뺀다', () => {
    const window = '금방 울었다';
    expect(
      judgeNounJoinByMorph(
        window,
        3,
        4,
        tokens(['금방', 'MAG'], ['울', 'VV'], ['었', 'EP'], ['다', 'EF']),
      ),
    ).toBe('drop');
  });

  it('분석이 없으면 뺀다', () => {
    expect(judgeNounJoinByMorph('전통 문화', 3, 5, null)).toBe('drop');
    expect(judgeNounJoinByMorph('전통 문화', 3, 5, { tokens: [] })).toBe('drop');
  });
});

describe('dictAutoSearchContextWindow', () => {
  it('지적 뒤 어절을 창에 넣어 이어진 명사를 볼 수 있다', () => {
    const text = '가지 문제입니다';
    const ctx = dictAutoSearchContextWindow(text, 0, 4);
    expect(ctx.window).toContain('문제');
  });
});
