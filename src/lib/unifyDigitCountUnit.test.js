import { describe, expect, it } from 'vitest';
import {
  isDigitCountUnitGluedPart,
  isDigitCountUnitKey,
  isDigitCountUnitSpacedPair,
} from './unifyDigitCountUnit.js';
import {
  isValidSpacedUnifyVariant,
  stripUnifyPeripheralDigits,
  stripTrailingJosaHeuristic,
} from './unifyCandidateNormalize.js';
import {
  buildSpacingConflictClustersFromIndex,
  buildUnifyOccurrenceIndex,
} from './unifyCandidateDiscover.js';
import { isUnifyListDroppedMonoSlotCluster } from './unifyListStemTriage.js';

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
