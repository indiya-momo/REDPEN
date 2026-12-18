import { afterAll, describe, expect, it } from 'vitest';
import { cautionFindPattern, normalizeMatchMode } from './cautionRules.js';
import {
  enrichCautionKiwiMorph,
  isKiwiCautionHit,
  pruneKiwiCautionMorph,
} from './cautionKiwiMorphFilter.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './kiwiMorph/morphConnectionGate.js';
import {
  clearStdictPosIndexCache,
  setStdictPosIndexForTests,
} from './stdictPosIndex.js';

function token(str, tag, position, length = str.length) {
  return { str, tag, position, length };
}

describe('kiwi caution match mode', () => {
  it('시트 이름을 모드로 받는다', () => {
    expect(normalizeMatchMode('kiwi-bakke')).toBe('kiwi-bakke');
    expect(normalizeMatchMode('kiwi-keonyeong')).toBe('kiwi-keonyeong');
    expect(normalizeMatchMode('kiwi-커녕')).toBe('kiwi-keonyeong');
    expect(normalizeMatchMode('kiwi-tuseongi')).toBe('kiwi-tuseongi');
    expect(normalizeMatchMode('kiwi-투성이')).toBe('kiwi-tuseongi');
    expect(normalizeMatchMode('kiwi-garyang')).toBe('kiwi-garyang');
    expect(normalizeMatchMode('kiwi-가량')).toBe('kiwi-garyang');
    expect(normalizeMatchMode('kiwi-jungdo')).toBe('kiwi-jungdo');
    expect(normalizeMatchMode('kiwi-depend')).toBe('kiwi-depend');
    expect(normalizeMatchMode('kiwi-majeo')).toBe('kiwi-majeo');
    expect(normalizeMatchMode('kiwi-마저')).toBe('kiwi-majeo');
    expect(normalizeMatchMode('kiwi-gatda')).toBe('kiwi-gatda');
    expect(normalizeMatchMode('kiwi-같다')).toBe('kiwi-gatda');
    expect(normalizeMatchMode('kiwi-aniyo')).toBe('kiwi-aniyo');
    expect(normalizeMatchMode('kiwi-verb')).toBe('kiwi-verb');
    expect(normalizeMatchMode('kiwi-nnb')).toBe('kiwi-nnb');
  });

  it('밖에는 앞 공백, 정도는 붙임, 용언·주기는 글자 그대로', () => {
    expect(new RegExp(cautionFindPattern('밖에', 'kiwi-bakke')).test('집 밖에')).toBe(true);
    expect(new RegExp(cautionFindPattern('커녕', 'kiwi-keonyeong')).test('밥 커녕')).toBe(true);
    expect(new RegExp(cautionFindPattern('커녕', 'kiwi-keonyeong')).test('밥커녕')).toBe(false);
    expect(new RegExp(cautionFindPattern('에서부터', 'kiwi-keonyeong')).test('꽃 에서부터')).toBe(
      true,
    );
    expect(new RegExp(cautionFindPattern('에서부터', 'kiwi-keonyeong')).test('꽃에서부터')).toBe(
      false,
    );
    expect(new RegExp(cautionFindPattern('처럼', 'kiwi-keonyeong')).test('꽃 처럼')).toBe(true);
    expect(new RegExp(cautionFindPattern('처럼', 'kiwi-keonyeong')).test('꽃처럼')).toBe(false);
    expect(new RegExp(cautionFindPattern('마저', 'kiwi-majeo')).test('꽃 마저')).toBe(true);
    expect(new RegExp(cautionFindPattern('마저', 'kiwi-majeo')).test('꽃마저')).toBe(true);
    expect(new RegExp(cautionFindPattern('마저', 'kiwi-majeo')).test('그리고마저')).toBe(true);
    expect(new RegExp(cautionFindPattern('투성이', 'kiwi-tuseongi')).test('흙 투성이')).toBe(true);
    expect(new RegExp(cautionFindPattern('투성이', 'kiwi-tuseongi')).test('흙투성이')).toBe(false);
    expect(new RegExp(cautionFindPattern('가량', 'kiwi-garyang')).test('삼 가량')).toBe(true);
    expect(new RegExp(cautionFindPattern('가량', 'kiwi-garyang')).test('삼가량')).toBe(false);
    expect(new RegExp(cautionFindPattern('쯤', 'kiwi-garyang')).test('년 쯤')).toBe(true);
    expect(new RegExp(cautionFindPattern('정도', 'kiwi-jungdo')).test('그정도')).toBe(true);
    expect(new RegExp(cautionFindPattern('같다', 'kiwi-gatda')).test('물같다')).toBe(true);
    expect(new RegExp(cautionFindPattern('같다', 'kiwi-gatda')).test('물 같다')).toBe(false);
    expect(new RegExp(cautionFindPattern('늘이', 'kiwi-verb')).test('하늘이')).toBe(true);
    expect(cautionFindPattern('주기', 'kiwi-nnb')).toBe('주기');
  });
});

describe('isKiwiCautionHit', () => {
  it('밖에/JX만 남기고 밖+에는 버린다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-bakke',
        { tokens: [token('이것', 'NP', 0), token('밖에', 'JX', 3)] },
        '이것 밖에',
        3,
        '밖에',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-bakke',
        { tokens: [token('집', 'NNG', 0), token('밖', 'NNG', 2), token('에', 'JKB', 3)] },
        '집 밖에',
        2,
        '밖에',
      ),
    ).toBe(false);
  });

  it('커녕/JX만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('밥', 'NNG', 0, 1), token('커녕', 'JX', 2, 2)] },
        '밥 커녕',
        2,
        '커녕',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        {
          tokens: [
            token('돈', 'NNG', 0, 1),
            token('은', 'JX', 1, 1),
            token('커녕', 'JX', 3, 2),
          ],
        },
        '돈은 커녕',
        3,
        '커녕',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('밥', 'NNG', 0, 1), token('커녕', 'NNG', 2, 2)] },
        '밥 커녕',
        2,
        '커녕',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('꽃', 'NNG', 0, 1), token('에서부터', 'JKB', 2, 4)] },
        '꽃 에서부터',
        2,
        '에서부터',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('꽃', 'NNG', 0, 1), token('에서부터', 'NNG', 2, 4)] },
        '꽃 에서부터',
        2,
        '에서부터',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('꽃', 'NNG', 0, 1), token('처럼', 'JKB', 2, 2)] },
        '꽃 처럼',
        2,
        '처럼',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-keonyeong',
        { tokens: [token('꽃', 'NNG', 0, 1), token('처럼', 'NNG', 2, 2)] },
        '꽃 처럼',
        2,
        '처럼',
      ),
    ).toBe(false);
  });

  it('마저는 체언 뒤 띄움·체언 아닌 말 뒤 붙임만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        { tokens: [token('꽃', 'NNG', 0, 1), token('마저', 'MAG', 2, 2)] },
        '꽃 마저',
        2,
        '마저',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        { tokens: [token('꽃', 'NNG', 0, 1), token('마저', 'JX', 1, 2)] },
        '꽃마저',
        1,
        '마저',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        {
          tokens: [
            token('그리고', 'MAJ', 0, 3),
            token('마저', 'MAG', 4, 2),
          ],
        },
        '그리고 마저',
        4,
        '마저',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        {
          tokens: [
            token('그리고', 'MAJ', 0, 3),
            token('마저', 'MAG', 3, 2),
          ],
        },
        '그리고마저',
        3,
        '마저',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        {
          tokens: [
            token('나머지', 'NNG', 0, 3),
            token('를', 'JKO', 3, 1),
            token('마저', 'MAG', 5, 2),
          ],
        },
        '나머지를 마저',
        5,
        '마저',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-majeo',
        {
          tokens: [
            token('나머지', 'NNG', 0, 3),
            token('를', 'JKO', 3, 1),
            token('마저', 'MAG', 4, 2),
          ],
        },
        '나머지를마저',
        4,
        '마저',
      ),
    ).toBe(true);
  });

  it('투성이/XSN만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-tuseongi',
        { tokens: [token('흙', 'NNG', 0, 1), token('투성이', 'XSN', 2, 3)] },
        '흙 투성이',
        2,
        '투성이',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-tuseongi',
        { tokens: [token('흙', 'NNG', 0, 1), token('투성이', 'NNG', 2, 3)] },
        '흙 투성이',
        2,
        '투성이',
      ),
    ).toBe(false);
  });

  it('가량·쯤 토큰이 있으면 남기고, 빈 분석은 1차를 유지한다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-garyang',
        { tokens: [token('삼', 'NR', 0, 1), token('가량', 'NNG', 2, 2)] },
        '삼 가량',
        2,
        '가량',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-garyang',
        { tokens: [token('년', 'NNB', 0, 1), token('쯤', 'NNG', 2, 1)] },
        '년 쯤',
        2,
        '쯤',
      ),
    ).toBe(true);
    expect(isKiwiCautionHit('kiwi-garyang', { tokens: [] }, '일 년 쯤', 4, '쯤')).toBe(
      true,
    );
    clearMorphConnectionFailure();
    expect(isKiwiCautionHit('kiwi-bakke', null, '이것밖에', 2, '밖에')).toBe(false);
    expect(isMorphConnectionFailed()).toBe(true);
    clearMorphConnectionFailure();
    expect(isKiwiCautionHit('kiwi-bakke', { tokens: [] }, '이것밖에', 2, '밖에')).toBe(
      false,
    );
    expect(isMorphConnectionFailed()).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-garyang',
        { tokens: [token('가', 'VV', 0, 1), token('량', 'NNG', 1, 1)] },
        '삼 가량',
        2,
        '가량',
      ),
    ).toBe(false);
  });

  it('붙여 쓴 정도/NNG만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-jungdo',
        { tokens: [token('그', 'MM', 0, 1), token('정도', 'NNG', 1)] },
        '그정도',
        1,
        '정도',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-jungdo',
        { tokens: [token('과정', 'NNG', 0), token('도', 'JX', 2, 1)] },
        '과정도',
        1,
        '정도',
      ),
    ).toBe(false);
  });

  it('체언 뒤 띄어 쓴 것, 관형형 뒤 붙여 쓴 것만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-depend',
        { tokens: [token('나', 'NP', 0, 1), token('만큼', 'NNB', 2)] },
        '나 만큼',
        2,
        '만큼',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-depend',
        { tokens: [token('먹', 'VV', 0, 1), token('은', 'ETM', 1, 1), token('만큼', 'NNB', 2)] },
        '먹은만큼',
        2,
        '만큼',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-depend',
        { tokens: [token('너', 'NP', 0, 1), token('만큼', 'JKB', 1)] },
        '너만큼',
        1,
        '만큼',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-depend',
        { tokens: [token('먹', 'VV', 0, 1), token('은', 'ETM', 1, 1), token('만큼', 'NNB', 3)] },
        '먹은 만큼',
        3,
        '만큼',
      ),
    ).toBe(false);
  });

  it('아니오/IC만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-aniyo',
        { tokens: [token('아니오', 'IC', 0)] },
        '아니오',
        0,
        '아니오',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-aniyo',
        { tokens: [token('아니', 'VCN', 0), token('오', 'EF', 2, 1)] },
        '아니오',
        0,
        '아니오',
      ),
    ).toBe(false);
  });

  it('따옴표 안에 홀로 쓴 「“아니오.”」는 VCN으로 나뉘어도 남긴다 (베이비 위스퍼 9757줄)', () => {
    const vcn = { tokens: [token('아니', 'VCN', 1), token('오', 'EF', 3, 1)] };
    expect(isKiwiCautionHit('kiwi-aniyo', vcn, '“아니오.”라고', 1, '아니오')).toBe(true);
    expect(isKiwiCautionHit('kiwi-aniyo', vcn, '‘아니오’라고', 1, '아니오')).toBe(true);
    expect(isKiwiCautionHit('kiwi-aniyo', vcn, '“그렇지 아니오.”', 5, '아니오')).toBe(false);
  });

  it('용언 토큰만 남기고 하늘이는 버린다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-verb',
        { tokens: [token('늘이', 'VV', 0)] },
        '늘였다',
        0,
        '늘이',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-verb',
        { tokens: [token('하늘', 'NNG', 0), token('이', 'JKS', 2, 1)] },
        '하늘이',
        1,
        '늘이',
      ),
    ).toBe(false);
  });

  it('용언 토큰이 찾은 말 앞에서 시작하면(덩그러니) 버린다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-verb',
        { tokens: [token('덩그렇', 'VA', 0, 3), token('니', 'EC', 3, 1)] },
        '덩그러니',
        1,
        '그러니',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-verb',
        { tokens: [token('그러', 'VV', 0, 2), token('니', 'EC', 2, 1)] },
        '그러니',
        0,
        '그러니',
      ),
    ).toBe(true);
  });

  it('주기·주년은 NNB만 남긴다', () => {
    expect(
      isKiwiCautionHit(
        'kiwi-nnb',
        { tokens: [token('10', 'SN', 0), token('주기', 'NNB', 2)] },
        '10주기',
        2,
        '주기',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-nnb',
        { tokens: [token('공전', 'NNG', 0), token('주기', 'NNG', 2)] },
        '공전주기',
        2,
        '주기',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-nnb',
        { tokens: [token('주', 'VV', 0, 1), token('기', 'ETN', 1, 1)] },
        '주기',
        0,
        '주기',
      ),
    ).toBe(false);
  });

  it('체언 뒤 붙여 쓴 같/VA만 남긴다', () => {
    setStdictPosIndexForTests({
      index: { 자리: [{ word: '자리', pos: '명사' }] },
    });
    expect(
      isKiwiCautionHit(
        'kiwi-gatda',
        {
          tokens: [
            token('천사', 'NNG', 0, 2),
            token('같', 'VA', 2, 1),
            token('은', 'ETM', 3, 1),
          ],
        },
        '천사같은',
        2,
        '같은',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-gatda',
        {
          tokens: [
            token('물', 'NNG', 0, 1),
            token('같', 'VA', 1, 1),
            token('다', 'EF', 2, 1),
          ],
        },
        '물같다',
        1,
        '같다',
      ),
    ).toBe(true);
    expect(
      isKiwiCautionHit(
        'kiwi-gatda',
        { tokens: [token('감쪽같', 'VA', 0, 3), token('다', 'EF', 3, 1)] },
        '감쪽같다',
        0,
        '같다',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-gatda',
        { tokens: [token('같이', 'MAG', 0, 2)] },
        '같이',
        0,
        '같이',
      ),
    ).toBe(false);
    expect(
      isKiwiCautionHit(
        'kiwi-gatda',
        {
          tokens: [
            token('사람', 'NNG', 0, 2),
            token('같', 'VA', 3, 1),
            token('은', 'ETM', 4, 1),
          ],
        },
        '사람 같은',
        3,
        '같은',
      ),
    ).toBe(false);
  });
});

describe('pruneKiwiCautionMorph kiwi-gatda', () => {
  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('사전형 귀신같다는 빼고 물같다는 남긴다', () => {
    setStdictPosIndexForTests({
      index: {
        귀신같다: [{ word: '귀신같다', pos: '형용사' }],
      },
    });
    const groups = [
      {
        matchMode: 'kiwi-gatda',
        cautionStems: ['같다'],
        instances: [
          {
            pageNum: 1,
            index: 0,
            highlightIndex: 2,
            highlightText: '같다',
            matchedText: '귀신같다',
          },
          {
            pageNum: 2,
            index: 0,
            highlightIndex: 1,
            highlightText: '같다',
            matchedText: '물같다',
          },
        ],
      },
    ];
    const pages = [
      { pageNum: 1, text: '귀신같다' },
      { pageNum: 2, text: '물같다' },
    ];
    const analyze = (surface) => {
      if (surface.includes('귀신같다')) {
        return {
          tokens: [
            token('귀신', 'NNG', 0, 2),
            token('같', 'VA', 2, 1),
            token('다', 'EF', 3, 1),
          ],
        };
      }
      if (surface.includes('물같다')) {
        return {
          tokens: [
            token('물', 'NNG', 0, 1),
            token('같', 'VA', 1, 1),
            token('다', 'EF', 2, 1),
          ],
        };
      }
      return null;
    };
    const pruned = pruneKiwiCautionMorph(groups, pages, { analyze });
    expect(pruned[0].instances.map((inst) => inst.matchedText)).toEqual([
      '물같다',
    ]);
  });

  it('색인이 없으면 물같다도 내지 않는다', () => {
    clearStdictPosIndexCache();
    const groups = [
      {
        matchMode: 'kiwi-gatda',
        cautionStems: ['같다'],
        instances: [
          {
            pageNum: 1,
            index: 0,
            highlightIndex: 1,
            highlightText: '같다',
            matchedText: '물같다',
          },
        ],
      },
    ];
    const pruned = pruneKiwiCautionMorph(
      groups,
      [{ pageNum: 1, text: '물같다' }],
      {
        analyze: () => ({
          tokens: [
            token('물', 'NNG', 0, 1),
            token('같', 'VA', 1, 1),
            token('다', 'EF', 2, 1),
          ],
        }),
      },
    );
    expect(pruned).toEqual([]);
  });
});

describe('pruneKiwiCautionMorph kiwi-majeo', () => {
  it('체언 뒤 띄움과 부사 붙임만 남긴다', () => {
    const groups = [
      {
        matchMode: 'kiwi-majeo',
        cautionStems: ['마저'],
        instances: [
          {
            pageNum: 1,
            index: 0,
            highlightIndex: 2,
            highlightText: '마저',
            matchedText: '꽃 마저',
          },
          {
            pageNum: 2,
            index: 1,
            highlightIndex: 1,
            highlightText: '마저',
            matchedText: '꽃마저',
          },
          {
            pageNum: 3,
            index: 4,
            highlightIndex: 4,
            highlightText: '마저',
            matchedText: '고 마저',
          },
          {
            pageNum: 4,
            index: 3,
            highlightIndex: 3,
            highlightText: '마저',
            matchedText: '그리고마저',
          },
        ],
      },
    ];
    const analyze = (surface) => {
      if (surface === '꽃 마저') {
        return {
          tokens: [token('꽃', 'NNG', 0, 1), token('마저', 'MAG', 2, 2)],
        };
      }
      if (surface === '꽃마저') {
        return {
          tokens: [token('꽃', 'NNG', 0, 1), token('마저', 'JX', 1, 2)],
        };
      }
      if (surface.includes('그리고마저')) {
        return {
          tokens: [
            token('그리고', 'MAJ', 0, 3),
            token('마저', 'MAG', 3, 2),
          ],
        };
      }
      return {
        tokens: [
          token('그리고', 'MAJ', 0, 3),
          token('마저', 'MAG', 4, 2),
        ],
      };
    };
    const pruned = pruneKiwiCautionMorph(
      groups,
      [
        { pageNum: 1, text: '꽃 마저' },
        { pageNum: 2, text: '꽃마저' },
        { pageNum: 3, text: '그리고 마저 먹었다' },
        { pageNum: 4, text: '그리고마저 먹었다' },
      ],
      { analyze },
    );
    expect(pruned[0].instances.map((inst) => inst.matchedText)).toEqual([
      '꽃 마저',
      '그리고마저',
    ]);
  });
});

describe('enrichCautionKiwiMorph', () => {
  it('분석이 없으면 키위 후보를 남기지 않는다', async () => {
    const groups = [
      {
        matchMode: 'kiwi-bakke',
        cautionStems: ['밖에'],
        instances: [
          {
            pageNum: 1,
            index: 2,
            highlightIndex: 2,
            highlightText: '밖에',
            matchedText: '집 밖에',
          },
        ],
      },
    ];
    const pruned = await enrichCautionKiwiMorph(
      groups,
      [{ pageNum: 1, text: '집 밖에 나갔다' }],
      { analyze: () => null },
    );
    expect(pruned).toEqual([]);
  });
});

describe('pruneKiwiCautionMorph kiwi-keonyeong soft-wrap 처럼', () => {
  function groupAt(text, stem = '처럼') {
    const idx = text.indexOf(stem);
    return [
      {
        matchMode: 'kiwi-keonyeong',
        cautionStems: [stem],
        label: '처럼(조사)',
        instances: [
          {
            pageNum: 1,
            index: idx,
            highlightIndex: idx,
            matchedText: stem,
          },
        ],
      },
    ];
  }

  it.each([
    ['상황\\n처럼', '줄 수 없는 상황\n처럼 말이다'],
    ['상황 공백\\n처럼', '줄 수 없는 상황 \n처럼 말이다'],
    ['Secu-\\n처럼', 'ted Secu-\n처럼 인플레이션'],
    ['와 공백\\n처럼', '정체와 \n처럼 너무'],
  ])('%s 줄머리 soft-wrap은 뺀다', (_name, text) => {
    const pruned = pruneKiwiCautionMorph(groupAt(text), [{ pageNum: 1, text }], {
      analyze: () => ({
        tokens: [token('처럼', 'JKB', text.replace(/[\n\r]/g, '').indexOf('처럼'), 2)],
      }),
    });
    expect(pruned).toEqual([]);
  });
});
