import { describe, expect, it } from 'vitest';
import { cautionFindPattern, normalizeMatchMode } from './cautionRules.js';
import {
  enrichCautionKiwiMorph,
  isKiwiCautionHit,
} from './cautionKiwiMorphFilter.js';

function token(str, tag, position, length = str.length) {
  return { str, tag, position, length };
}

describe('kiwi caution match mode', () => {
  it('시트 이름을 모드로 받는다', () => {
    expect(normalizeMatchMode('kiwi-bakke')).toBe('kiwi-bakke');
    expect(normalizeMatchMode('kiwi-jungdo')).toBe('kiwi-jungdo');
    expect(normalizeMatchMode('kiwi-depend')).toBe('kiwi-depend');
    expect(normalizeMatchMode('kiwi-aniyo')).toBe('kiwi-aniyo');
    expect(normalizeMatchMode('kiwi-verb')).toBe('kiwi-verb');
    expect(normalizeMatchMode('kiwi-nnb')).toBe('kiwi-nnb');
  });

  it('밖에는 앞 공백, 정도는 붙임, 용언·주기는 글자 그대로', () => {
    expect(new RegExp(cautionFindPattern('밖에', 'kiwi-bakke')).test('집 밖에')).toBe(true);
    expect(new RegExp(cautionFindPattern('정도', 'kiwi-jungdo')).test('그정도')).toBe(true);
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
    expect(pruned[0].instances).toEqual([]);
  });
});
