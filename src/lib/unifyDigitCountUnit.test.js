import { describe, expect, it } from 'vitest';
import {
  canonicalDigitKeyForHangulCount,
  hasHangulDigitNumeralMix,
  isDigitCountUnitGluedPart,
  isDigitCountUnitKey,
  isDigitCountUnitSpacedPair,
  isUnifyCountUnitCluster,
  isUnifyCountUnitGroup,
  parseHangulCountValue,
} from './unifyDigitCountUnit.js';
import {
  isValidSpacedUnifyVariant,
  stripUnifyPeripheralDigits,
  stripTrailingJosaHeuristic,
} from './unifyCandidateNormalize.js';
import {
  buildSpacingConflictClustersFromIndex,
  buildUnifyOccurrenceIndex,
  mergeHangulCountClusterKeys,
} from './unifyCandidateDiscover.js';
import { isUnifyListDroppedMonoSlotCluster } from './unifyListStemTriage.js';
import { shouldRejectUnifyCandidateNoise } from './unifyNoiseList.js';

describe('unifyDigitCountUnit — 숫자 + 셈 단위', () => {
  it('붙은 덩어리: 숫자+셈 단위(+조사)만 받는다', () => {
    expect(isDigitCountUnitGluedPart('18가구')).toBe(true);
    expect(isDigitCountUnitGluedPart('18가구를')).toBe(true);
    expect(isDigitCountUnitGluedPart('3명이')).toBe(true);
    expect(isDigitCountUnitGluedPart('2024년')).toBe(false);
    expect(isDigitCountUnitGluedPart('3개월')).toBe(false);
    expect(isDigitCountUnitGluedPart('가구')).toBe(false);
  });

  it('띄움 두 덩어리: 숫자 + 셈 단위', () => {
    expect(isDigitCountUnitSpacedPair('18', '가구')).toBe(true);
    expect(isDigitCountUnitSpacedPair('3', '명을')).toBe(true);
    expect(isDigitCountUnitSpacedPair('2024', '년')).toBe(false);
    expect(isDigitCountUnitSpacedPair('3', '개월')).toBe(false);
  });

  it('키: 1음절 셈 단위도 숫자와 함께면 키로 인정', () => {
    expect(isDigitCountUnitKey('3개')).toBe(true);
    expect(isDigitCountUnitKey('18가구')).toBe(true);
    expect(isDigitCountUnitKey('개')).toBe(false);
  });
});

describe('표기 통일 정규화 — 셈 단위', () => {
  it('stripUnifyPeripheralDigits: 숫자+셈 단위는 숫자를 떼지 않는다', () => {
    expect(stripUnifyPeripheralDigits('18가구')).toBe('18가구');
    expect(stripUnifyPeripheralDigits('18 가구')).toBe('18 가구');
    expect(stripUnifyPeripheralDigits('3 명')).toBe('3 명');
  });

  it('stripUnifyPeripheralDigits: 각주 숫자는 여전히 뗀다', () => {
    expect(stripUnifyPeripheralDigits('174 노동 시장')).toBe('노동 시장');
    expect(stripUnifyPeripheralDigits('174노동시장')).toBe('노동시장');
  });

  it('isValidSpacedUnifyVariant: 숫자 + 1음절 셈 단위 띄움을 받는다', () => {
    expect(isValidSpacedUnifyVariant('18 가구')).toBe(true);
    expect(isValidSpacedUnifyVariant('3 명')).toBe(true);
    expect(isValidSpacedUnifyVariant('2024 년')).toBe(false);
  });

  it('stripTrailingJosaHeuristic: 끝 이는 떼지 않는다(어린이·거짓말쟁이)', () => {
    expect(stripTrailingJosaHeuristic('어린이')).toBe('어린이');
    expect(stripTrailingJosaHeuristic('거짓말쟁이')).toBe('거짓말쟁이');
  });

  it('stripTrailingJosaHeuristic: 셈 단위 1음절 어간도 조사를 뗀다', () => {
    expect(stripTrailingJosaHeuristic('3명을')).toBe('3명');
    expect(stripTrailingJosaHeuristic('3 명을')).toBe('3 명');
    expect(stripTrailingJosaHeuristic('18가구를')).toBe('18가구');
  });
});

describe('표기 통일 목록 — 숫자+셈 단위는 제외하지 않는다', () => {
  it('18가구 / 18 가구는 목록에서 빼지 않는다', () => {
    expect(
      isUnifyListDroppedMonoSlotCluster({ key: '18가구', variants: ['18가구', '18 가구'] }),
    ).toBe(false);
    expect(
      isUnifyListDroppedMonoSlotCluster({ key: '3명', variants: ['3명', '3 명'] }),
    ).toBe(false);
  });

  it('기존 제외 규칙(기술 58 · 58 은행)은 그대로 제외한다', () => {
    expect(
      isUnifyListDroppedMonoSlotCluster({ key: '기술58', variants: ['기술 58', '기술58'] }),
    ).toBe(true);
  });
});

describe('표기 통일 — 숫자+셈 단위 클러스터', () => {
  function clustersFor(text) {
    const byKey = buildUnifyOccurrenceIndex([{ pageNum: 1, text }]);
    return buildSpacingConflictClustersFromIndex(byKey);
  }

  it('18가구 / 18 가구를 한 클러스터로 묶는다', () => {
    const clusters = clustersFor(
      [
        '이 단지는 18가구를 짓는다.',
        '다른 단지는 18 가구를 짓는다.',
        '또 18가구가 들어간다.',
        '또 18 가구가 들어간다.',
      ].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '18가구');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['18가구', '18 가구']));
    expect(cluster.counts['18가구']).toBe(2);
    expect(cluster.counts['18 가구']).toBe(2);
  });

  it('3개 / 3 개 — 1음절 셈 단위도 묶는다', () => {
    const clusters = clustersFor(
      ['셋째 3개 와 3 개 가 있다.', '넷째 3개를 샀다.', '다섯째 3 개를 샀다.'].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '3개');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['3개', '3 개']));
  });

  it('3명을 / 3 명을 — 조사 붙은 1음절 단위도 묶는다', () => {
    const clusters = clustersFor(
      ['사람 3명을 뽑았다.', '사람 3 명을 뽑았다.'].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '3명');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['3명', '3 명']));
  });

  it('2024년 / 2024 년 · 3개월 / 3 개월 은 셈 단위가 아니므로 묶지 않는다', () => {
    const clusters = clustersFor(
      [
        '2024년 에 시작했다.',
        '2024 년 에 시작했다.',
        '3개월 뒤 끝났다.',
        '3 개월 뒤 끝났다.',
      ].join('\n'),
    );
    expect(clusters.find((c) => c.key === '2024년')).toBeUndefined();
    expect(clusters.find((c) => c.key === '3개월')).toBeUndefined();
  });
});

describe('표기 통일 — 한글 수사 + 셈 단위 (두 명 · 2명)', () => {
  function clustersFor(text) {
    const byKey = buildUnifyOccurrenceIndex([{ pageNum: 1, text }]);
    mergeHangulCountClusterKeys(byKey);
    return buildSpacingConflictClustersFromIndex(byKey);
  }

  it('parseHangulCountValue: 고유어·한자어 수사 + 셈 단위의 값과 단위를 읽는다', () => {
    expect(parseHangulCountValue('열여덟가구')).toEqual({ value: 18, unit: '가구' });
    expect(parseHangulCountValue('두 명을')).toEqual({ value: 2, unit: '명' });
    expect(parseHangulCountValue('세가지')).toEqual({ value: 3, unit: '가지' });
    expect(parseHangulCountValue('이백오십칠개')).toEqual({ value: 257, unit: '개' });
  });

  it('parseHangulCountValue: 한편·제N장·오명·구명·사회는 셈 단위가 아니다', () => {
    expect(parseHangulCountValue('한편')).toBeNull();
    expect(parseHangulCountValue('제3장')).toBeNull();
    expect(parseHangulCountValue('오명')).toBeNull();
    expect(parseHangulCountValue('구명')).toBeNull();
    expect(parseHangulCountValue('사회')).toBeNull();
    expect(parseHangulCountValue('두명을 뽑았다')).toBeNull();
  });

  it('canonicalDigitKeyForHangulCount: 한글 수사 키를 숫자 키로 바꾼다', () => {
    expect(canonicalDigitKeyForHangulCount('두명')).toBe('2명');
    expect(canonicalDigitKeyForHangulCount('열여덟가구')).toBe('18가구');
    expect(canonicalDigitKeyForHangulCount('2명')).toBeNull();
    expect(canonicalDigitKeyForHangulCount('사회')).toBeNull();
  });

  it('hasHangulDigitNumeralMix: 한글 수사(붙임·띄움)와 숫자가 함께 있을 때만 참', () => {
    expect(hasHangulDigitNumeralMix(['두 명', '2명'])).toBe(true);
    expect(hasHangulDigitNumeralMix(['두명', '2명'])).toBe(true);
    expect(hasHangulDigitNumeralMix(['두 명', '두명'])).toBe(false);
    expect(hasHangulDigitNumeralMix(['2명', '2 명'])).toBe(false);
  });

  it('isUnifyCountUnitCluster: 숫자·한글 수사 + 셈 단위만 참', () => {
    expect(
      isUnifyCountUnitCluster({ key: '18가구', variants: ['18가구', '18 가구'] }),
    ).toBe(true);
    expect(
      isUnifyCountUnitCluster({ key: '2명', variants: ['2명', '두 명'] }),
    ).toBe(true);
    expect(
      isUnifyCountUnitCluster({ key: '금융시장', variants: ['금융시장', '금융 시장'] }),
    ).toBe(false);
    expect(
      isUnifyCountUnitGroup({
        type: 'series',
        affix: '가구',
        clusters: [{ key: '18가구', variants: ['18가구', '18 가구'] }],
      }),
    ).toBe(true);
  });

  it('상한(maxClusters)이 0이어도 숫자·한글 수사가 섞인 단위명사 묶음은 남는다', () => {
    const byKey = buildUnifyOccurrenceIndex([
      {
        pageNum: 1,
        text: [
          '세 개 가 있다.', '세 개 가 또 있다.', '3개 가 있다.', '3 개 가 있다.',
          '세개 도 있다.', '세개 도 또 있다.', '3개 도 있다.',
          '18가구 가 있다.', '18 가구 가 있다.', '18가구 가 또 있다.', '18 가구 가 또 있다.',
        ].join('\n'),
      },
    ]);
    mergeHangulCountClusterKeys(byKey);
    const all = buildSpacingConflictClustersFromIndex(byKey, { maxClusters: 1000 });
    const capped = buildSpacingConflictClustersFromIndex(byKey, { maxClusters: 0 });
    expect(all.find((c) => c.key === '18가구')).toBeTruthy();
    // 숫자만 섞인 18가구 · 18 가구는 명사 묶음이라 상한 0에서 빠진다
    expect(capped.find((c) => c.key === '18가구')).toBeUndefined();
    expect(capped.map((c) => c.key)).toEqual(['3개']);
    expect(new Set(capped[0].variants)).toEqual(new Set(['세 개', '세개', '3개', '3 개']));
  });

  it('두 명 · 2명은 한 클러스터(키 2명)로 묶여 표기 충돌로 남는다', () => {
    const clusters = clustersFor(
      ['두 명이 들어왔다.', '두 명이 또 왔다.', '2명이 있다.', '2명이 또 있다.'].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '2명');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['두 명', '2명']));
    expect(cluster.counts['두 명']).toBe(2);
    expect(cluster.counts['2명']).toBe(2);
  });

  it('두명(붙임) · 2명도 한 클러스터(키 2명)로 묶인다', () => {
    const clusters = clustersFor(
      ['두명이 들어왔다.', '두명이 또 왔다.', '2명이 있다.', '2명이 또 있다.'].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '2명');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['두명', '2명']));
  });

  it('두 명 · 두명 (한글끼리)은 숫자 혼용이 아니므로 기존 규칙대로 묶인다', () => {
    const clusters = clustersFor(
      ['두명이 왔다.', '두명이 또 왔다.', '두 명이 왔다.', '두 명이 또 왔다.'].join('\n'),
    );
    const cluster = clusters.find((c) => c.key === '두명');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['두명', '두 명']));
  });

  it('한편·제3장·오명은 숫자 쪽과 묶이지 않는다', () => {
    const clusters = clustersFor(
      [
        '한편 그는 떠났다.',
        '한편 그는 떠났다.',
        '제3장을 읽었다.',
        '제3장을 읽었다.',
        '5명이 있다.',
        '오명을 썼다.',
        '오명을 썼다.',
      ].join('\n'),
    );
    expect(clusters.find((c) => c.key === '5명')).toBeUndefined();
    expect(clusters.find((c) => c.key === '한편')).toBeUndefined();
  });

  it('두 명 · 2명 목록 제외 규칙에서 한글 수사 띄움은 빠지지 않는다', () => {
    expect(
      isUnifyListDroppedMonoSlotCluster({ key: '2명', variants: ['2명', '두 명'] }),
    ).toBe(false);
  });
});




describe('표기 통일 — 「가지」 셈 단위 (4가지 · 네 가지)', () => {
  it('잡음 꼬리 「가지」에 막히지 않는다: 수사 + 가지는 통과', () => {
    expect(shouldRejectUnifyCandidateNoise('4가지', '4가지')).toBe(false);
    expect(shouldRejectUnifyCandidateNoise('네 가지', '네가지')).toBe(false);
    expect(shouldRejectUnifyCandidateNoise('4 가지', '4가지')).toBe(false);
  });

  it('4가지 / 네 가지 — 숫자와 한글 수사가 한 클러스터로 묶인다', () => {
    const byKey = buildUnifyOccurrenceIndex([
      {
        pageNum: 1,
        text: ['네 가지 일이 있다.', '네 가지 일이 또 있다.', '4가지 유형이 있다.', '4가지 유형이 또 있다.'].join('\n'),
      },
    ]);
    mergeHangulCountClusterKeys(byKey);
    const cl = buildSpacingConflictClustersFromIndex(byKey, { maxClusters: 1000 });
    const cluster = cl.find((c) => c.key === '4가지');
    expect(cluster).toBeTruthy();
    expect(new Set(cluster.variants)).toEqual(new Set(['네 가지', '4가지']));
  });
});