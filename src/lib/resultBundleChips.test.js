import { describe, expect, it } from 'vitest';
import { AUX_VERB_PAIR_UNIFY_PATTERN_KIND } from './auxiliaryVerbPairUnify.js';
import {
  buildAllCheckResultSummary,
  formatAllCheckCompleteMessage,
  formatResultBundleChipText,
} from './resultBundleChips.js';

describe('formatResultBundleChipText', () => {
  it('결과창과 같이 맞춤법 N · 외래어 N · 표기 통일 N', () => {
    expect(formatResultBundleChipText('builtin', 5)).toBe('맞춤법 5');
    expect(formatResultBundleChipText('loanword', 3)).toBe('외래어 3');
    expect(formatResultBundleChipText('unifyFind', 1)).toBe('표기 통일 1');
  });
});

describe('buildAllCheckResultSummary', () => {
  it('전체 발견은 맞춤법·외래어·검토·본보 합에 표기 통일 기준을 더한다', () => {
    const summary = buildAllCheckResultSummary({
      spellingGroups: [
        { category: 'spelling', instances: [{}, {}, {}, {}, {}] },
        { category: 'loanword', instances: [{}, {}, {}] },
      ],
      consistencyGroups: [
        { patternKind: 'auxiliary-verb', instances: [{}, {}] },
      ],
      unifyFindings: 1,
    });
    expect(summary).toEqual({
      totalFindings: 11,
      chips: [
        { id: 'builtin', findingsCount: 5 },
        { id: 'loanword', findingsCount: 3 },
        { id: 'auxiliary', findingsCount: 2 },
        { id: 'unifyFind', findingsCount: 1 },
      ],
    });
    expect(formatAllCheckCompleteMessage(summary)).toBe(
      '전체 발견 11\n맞춤법 5, 외래어 3, 본·보 2, 표기 통일 1',
    );
  });

  it('발견 없는 칸은 칩을 만들지 않는다', () => {
    const summary = buildAllCheckResultSummary({
      spellingGroups: [{ category: 'spelling', instances: [{}] }],
      includeUnifyChip: false,
    });
    expect(summary.chips).toEqual([{ id: 'builtin', findingsCount: 1 }]);
  });

  it('⑤를 돌렸으면 결과창과 같이 미등재 복합명사를 검토에서 빼고 센다', () => {
    const summary = buildAllCheckResultSummary({
      spellingGroups: [
        { category: 'spelling', instances: [{}, {}] },
        {
          category: 'caution',
          unlistedCompoundNoun: true,
          instances: [{}, {}, {}],
        },
        {
          category: 'caution',
          find: '결딴',
          cautionStems: ['결딴'],
          instances: [{}],
        },
      ],
      unifyFindings: 2,
      includeUnifyChip: true,
      unifyRan: true,
      unifyClusters: [{ variants: ['공공 역사', '공공역사'] }],
      ran: {
        spelling: true,
        loanword: true,
        caution: true,
        unify: true,
      },
    });
    expect(summary).toEqual({
      totalFindings: 5,
      chips: [
        { id: 'builtin', findingsCount: 2 },
        { id: 'loanword', findingsCount: 0 },
        { id: 'caution', findingsCount: 1 },
        { id: 'unifyFind', findingsCount: 2 },
      ],
    });
  });

  it('통일 권고 복사 묶음은 본보조 건수에 넣지 않는다', () => {
    const summary = buildAllCheckResultSummary({
      consistencyGroups: [
        { patternKind: 'auxiliary-verb', instances: [{}, {}, {}] },
        {
          patternKind: AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
          instances: [{}, {}],
        },
      ],
      includeUnifyChip: false,
    });
    expect(summary).toEqual({
      totalFindings: 3,
      chips: [{ id: 'auxiliary', findingsCount: 3 }],
    });
  });

  it('이번 검수에 넣은 칸은 발견 0이어도 칩을 둔다', () => {
    const summary = buildAllCheckResultSummary({
      spellingGroups: [],
      consistencyGroups: [
        { patternKind: 'auxiliary-verb', instances: [{}, {}] },
      ],
      unifyFindings: 3,
      includeUnifyChip: true,
      ran: {
        spelling: true,
        loanword: true,
        caution: true,
        auxiliary: true,
        unify: true,
      },
    });
    expect(summary.chips).toEqual([
      { id: 'builtin', findingsCount: 0 },
      { id: 'loanword', findingsCount: 0 },
      { id: 'caution', findingsCount: 0 },
      { id: 'auxiliary', findingsCount: 2 },
      { id: 'unifyFind', findingsCount: 3 },
    ]);
  });
});
