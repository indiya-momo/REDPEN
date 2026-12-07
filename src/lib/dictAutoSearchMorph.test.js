import { describe, expect, it } from 'vitest';
import {
  dictAutoSearchContextWindow,
  dictAutoSearchMorphWindow,
  isMeaningSplitNoise,
  judgeFrontPieceMeaningSplit,
  judgeNounJoinByMorph,
  lastPieceBlockedByNonHangulNextLine,
  lastPieceIsJaSleepVerb,
  nextLineFirstHangulPiece,
} from './dictAutoSearchMorph.js';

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

  it('기본형과 표면이 달라도 글자 위치로 마지막 조각을 잇는다', () => {
    const window = '않았을 것이다. 많은 엄마들이 하루 이틀 하다가';
    const analyzed = {
      tokens: [
        { str: '않', tag: 'VX', position: 0, length: 1 },
        { str: '었', tag: 'EP', position: 1, length: 1 },
        { str: '을', tag: 'ETM', position: 2, length: 1 },
        { str: '것', tag: 'NNB', position: 4, length: 1 },
        { str: '이', tag: 'VCP', position: 5, length: 1 },
        { str: '다', tag: 'EF', position: 6, length: 1 },
        { str: '.', tag: 'SF', position: 7, length: 1 },
        { str: '많', tag: 'VA', position: 9, length: 1 },
        { str: '은', tag: 'ETM', position: 10, length: 1 },
        { str: '엄마', tag: 'NNG', position: 12, length: 2 },
        { str: '들', tag: 'XSN', position: 14, length: 1 },
        { str: '이', tag: 'JKS', position: 15, length: 1 },
        { str: '하루', tag: 'NNG', position: 17, length: 2 },
        { str: '이틀', tag: 'NNG', position: 20, length: 2 },
        { str: '하', tag: 'VV', position: 23, length: 1 },
        { str: '다가', tag: 'EC', position: 24, length: 2 },
      ],
    };
    expect(window.slice(20, 22)).toBe('이틀');
    expect(judgeNounJoinByMorph(window, 20, 22, analyzed)).toBe('join');
  });

  it('안아주기처럼 어/아 기본형이 달라도 아기 방을 남긴다', () => {
    const window = '‘안아주기/눕히기’를 할 때 아기 방하는';
    const analyzed = {
      tokens: [
        { str: '‘', tag: 'SSO', position: 0, length: 1 },
        { str: '안', tag: 'VV', position: 1, length: 1 },
        { str: '어', tag: 'EC', position: 2, length: 1 },
        { str: '주', tag: 'VX', position: 3, length: 1 },
        { str: '기', tag: 'ETN', position: 4, length: 1 },
        { str: '/', tag: 'SP', position: 5, length: 1 },
        { str: '눕히', tag: 'VV', position: 6, length: 2 },
        { str: '기', tag: 'ETN', position: 8, length: 1 },
        { str: '’', tag: 'SSC', position: 9, length: 1 },
        { str: '를', tag: 'JKO', position: 10, length: 1 },
        { str: '하', tag: 'VV', position: 12, length: 1 },
        { str: 'ᆯ', tag: 'ETM', position: 12, length: 1 },
        { str: '때', tag: 'NNG', position: 14, length: 1 },
        { str: '아기', tag: 'NNG', position: 16, length: 2 },
        { str: '방', tag: 'NNG', position: 19, length: 1 },
        { str: '하', tag: 'VV', position: 20, length: 1 },
        { str: '는', tag: 'ETM', position: 21, length: 1 },
      ],
    };
    expect(window.slice(19, 20)).toBe('방');
    expect(judgeNounJoinByMorph(window, 19, 20, analyzed)).toBe('join');
  });
});

describe('judgeFrontPieceMeaningSplit', () => {
  it('앞 조각이 관형사이면 남긴다', () => {
    expect(
      judgeFrontPieceMeaningSplit('각 국', 0, 1, {
        tokens: [
          { str: '각', tag: 'MM', position: 0, length: 1 },
          { str: '국', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe('join');
  });

  it('앞 조각이 용언+관형형이면 남긴다', () => {
    expect(
      judgeFrontPieceMeaningSplit('큰 집', 0, 1, {
        tokens: [
          { str: '크', tag: 'VA', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '집', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe('join');
  });

  it('앞 조각이 명사이면 버린다', () => {
    expect(
      judgeFrontPieceMeaningSplit('봄 날', 0, 1, tokens(['봄', 'NNG'], ['날', 'NNG'])),
    ).toBe('drop');
  });

  it('분석이 없으면 버린다', () => {
    expect(judgeFrontPieceMeaningSplit('각 국', 0, 1, null)).toBe('drop');
  });
});

describe('isMeaningSplitNoise', () => {
  it('수 관형사·수사 앞 조각은 소음이다', () => {
    expect(
      isMeaningSplitNoise('두 개', 0, 1, 2, 3, {
        tokens: [
          { str: '두', tag: 'MM', position: 0, length: 1 },
          { str: '개', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBe(true);
    expect(
      isMeaningSplitNoise('천 년', 0, 1, 2, 3, {
        tokens: [
          { str: '천', tag: 'NR', position: 0, length: 1 },
          { str: '년', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBe(true);
  });

  it('이·그·저·첫은 소음이 아니다', () => {
    expect(
      isMeaningSplitNoise('이 집', 0, 1, 2, 3, {
        tokens: [
          { str: '이', tag: 'MM', position: 0, length: 1 },
          { str: '집', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe(false);
    expect(
      isMeaningSplitNoise('첫 돌', 0, 1, 2, 3, {
        tokens: [
          { str: '첫', tag: 'MM', position: 0, length: 1 },
          { str: '돌', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe(false);
  });

  it('관형형 뒤 의존 명사·때 명사는 소음이다', () => {
    expect(
      isMeaningSplitNoise('날 것', 0, 1, 2, 3, {
        tokens: [
          { str: '나', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '것', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBe(true);
    expect(
      isMeaningSplitNoise('난 후', 0, 1, 2, 3, {
        tokens: [
          { str: '나', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '후', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe(true);
  });

  it('긴·각은 소음이 아니다', () => {
    expect(
      isMeaningSplitNoise('긴 목', 0, 1, 2, 3, {
        tokens: [
          { str: '긴', tag: 'MM', position: 0, length: 1 },
          { str: '목', tag: 'NNG', position: 2, length: 1 },
        ],
      }),
    ).toBe(false);
  });
});

describe('dictAutoSearchContextWindow', () => {
  it('지적 뒤 어절을 창에 넣어 이어진 명사를 볼 수 있다', () => {
    const text = '가지 문제입니다';
    const ctx = dictAutoSearchContextWindow(text, 0, 4);
    expect(ctx.window).toContain('문제');
  });
});

describe('줄 끝 다음 조각', () => {
  it('줄바꿈 뒤 한글만 이어 붙인다', () => {
    const 계 = '한두 주 이상 계\n속하면 아이는';
    const 문 = '이 두 가지 문\n제는 물론';
    const 자 = '분 이상 자\n30';
    expect(nextLineFirstHangulPiece(계, 계.indexOf('계') + 1)).toBe('속하면');
    expect(nextLineFirstHangulPiece(문, 문.indexOf('문') + 1)).toBe('제는');
    expect(nextLineFirstHangulPiece(자, 자.indexOf('자') + 1)).toBe('');
    expect(nextLineFirstHangulPiece('하루 이틀 하다가', '하루 이틀'.length)).toBe('');
  });

  it('마지막 조각 바로 뒤가 줄바꿈이고 다음 줄 첫 글자가 한글이 아니면 막는다', () => {
    const 자 = '분 이상 자\n30';
    const end = 자.indexOf('자') + 1;
    expect(lastPieceBlockedByNonHangulNextLine(자, end)).toBe(true);
    expect(lastPieceBlockedByNonHangulNextLine('분 이상 자\n  (30)', end)).toBe(true);
    expect(lastPieceBlockedByNonHangulNextLine('분 이상 자\n속하면', end)).toBe(false);
    expect(lastPieceBlockedByNonHangulNextLine('분 이상 자', end)).toBe(false);
    expect(lastPieceBlockedByNonHangulNextLine('분 이상 자\n', end)).toBe(false);
    expect(lastPieceBlockedByNonHangulNextLine('분 이상 자 30', end)).toBe(false);
  });

  it('「자」 뒤가 자다 활용(자지·자고·자는·자도·자기)이면 잡는다', () => {
    const check = (t, want) => {
      const s = t.indexOf('자');
      expect(lastPieceIsJaSleepVerb(t, s, s + 1)).toBe(want);
    };
    check('이상 자\n지 않는다면', true);
    check('이상 자\n고 깨우면', true);
    check('이상 자\n는 법이', true);
    check('이상 자\n들고', false);
  });

  it('줄 끝이면 창에 다음 조각을 붙여 한 말로 본다', () => {
    const 계Text = '한두 주 이상 계\n속하면';
    const 계StartInText = 계Text.indexOf('이상');
    const 계End = 계Text.indexOf('계') + 1;
    const wrap계 = dictAutoSearchMorphWindow(계Text, 계StartInText, 계End, 계End);
    expect(wrap계.window.endsWith('계속하면')).toBe(true);
    const 계Start = wrap계.window.lastIndexOf('계');
    expect(
      judgeNounJoinByMorph(wrap계.window, 계Start, 계Start + 1, {
        tokens: [
          { str: '이상', tag: 'NNG', position: wrap계.window.indexOf('이상'), length: 2 },
          { str: '계속', tag: 'NNG', position: 계Start, length: 2 },
          { str: '하', tag: 'XSV', position: 계Start + 2, length: 1 },
          { str: '면', tag: 'EC', position: 계Start + 3, length: 1 },
        ],
      }),
    ).toBe('drop');

    const 문Text = '이 두 가지 문\n제는 물론';
    const 문HitStart = 문Text.indexOf('가지');
    const 문End = 문Text.indexOf('문') + 1;
    const wrap문 = dictAutoSearchMorphWindow(문Text, 문HitStart, 문End, 문End);
    const 문Start = wrap문.window.lastIndexOf('문');
    expect(wrap문.window.slice(문Start, 문Start + 3)).toBe('문제는');
    expect(
      judgeNounJoinByMorph(wrap문.window, 문Start, 문Start + 1, {
        tokens: [{ str: '문제', tag: 'NNG', position: 문Start, length: 2 }],
      }),
    ).toBe('drop');
  });
});
