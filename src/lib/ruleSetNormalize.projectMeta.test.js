import { describe, expect, it } from 'vitest';
import { normalizeRuleSet } from './ruleSetNormalize.js';

describe('normalizeRuleSet project meta', () => {
  it('spacingFolderEnabled는 저장값을 유지하고 없는 칸만 기본값을 채운다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      spacingFolderEnabled: { numberUnit: false, futureKey: true },
    });
    expect(normalized.spacingFolderEnabled).toEqual({
      numberUnit: false,
      dependentRieulKka: true,
      punct: true,
      punctShape: false,
      punctPair: false,
      nonAeoAux: true,
      unlistedNounNoun: true,
    });
  });

  it('tags·memo·projectContext를 정규화한다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      tags: [' 문학 ', '문학', '시리즈 1/2'],
      memo: '  메모  ',
      projectContext: {
        pdfFileName: ' 원고.pdf ',
        pdfPageCount: 10,
        lastWorkedAt: '2026-06-22T12:00:00.000Z',
      },
    });

    expect(normalized.tags).toEqual(['문학', '시리즈 1/2']);
    expect(normalized.memo).toBe('메모');
    expect(normalized.projectContext).toEqual({
      pdfFileName: '원고.pdf',
      pdfPageCount: 10,
      lastWorkedAt: '2026-06-22T12:00:00.000Z',
      pdfLinked: true,
    });
  });

  it('consistencyDecisions를 정규화한다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      consistencyDecisions: [
        {
          id: 'dec_1',
          kind: 'unify',
          at: '2026-07-10T00:00:00.000Z',
          pinned: '신라시대',
          variants: ['통일신라시대', '신라시대'],
        },
        { kind: 'find', id: 'x', at: '2026-07-10T00:00:00.000Z', query: 'a' },
      ],
    });

    expect(normalized.consistencyDecisions).toEqual([
      {
        id: 'dec_1',
        kind: 'unify',
        at: '2026-07-10T00:00:00.000Z',
        pinned: '신라시대',
        variants: ['통일신라시대'],
      },
      { kind: 'find', id: 'x', at: '2026-07-10T00:00:00.000Z', query: 'a' },
    ]);
  });

  it('manualFindings를 정규화한다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      manualFindings: [
        { pageNum: 3, start: 2, matchedText: '할때', replace: '할 때', tip: '띄어' },
        { pageNum: 3, start: 2, matchedText: '할때', replace: '할 때' },
        { matchedText: '' },
      ],
    });
    expect(normalized.manualFindings).toEqual([
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        tip: '띄어',
        source: 'manual',
      },
    ]);
  });
});
