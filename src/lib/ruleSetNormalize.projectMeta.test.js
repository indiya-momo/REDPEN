import { describe, expect, it } from 'vitest';
import { normalizeRuleSet } from './ruleSetNormalize.js';
import { BON_BOJO_ENABLED_POLICY_VERSION } from './bonBojoRules.js';
import { ensureDefaultAuxiliaryVerbs } from './defaultAuxiliaryVerbs.js';
import {
  countAuxiliaryVerbBundlesActive,
  setAllAuxiliaryVerbBundles,
} from './auxiliaryVerbRegister.js';

describe('normalizeRuleSet project meta', () => {
  it('작업 이력이 없으면 workHistory 키를 넣지 않는다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      workHistory: undefined,
    });
    expect(Object.hasOwn(normalized, 'workHistory')).toBe(false);
  });

  it('작업 이력이 있으면 workHistory를 유지한다', () => {
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      workHistory: [{ at: '2026-07-05T10:00:00.000Z', spelling: 3 }],
    });
    expect(normalized.workHistory).toEqual([
      { at: '2026-07-05T10:00:00.000Z', spelling: 3 },
    ]);
  });

  it('본조 정책 버전이 없으면 꺼진 ④를 기본 켜짐으로 맞춘다', () => {
    const allOff = setAllAuxiliaryVerbBundles(
      ensureDefaultAuxiliaryVerbs([]),
      false,
    );
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: allOff,
    });
    expect(normalized.bonBojoEnabledPolicyVersion).toBe(
      BON_BOJO_ENABLED_POLICY_VERSION,
    );
    expect(countAuxiliaryVerbBundlesActive(normalized.customRules)).toBeGreaterThan(
      0,
    );
  });

  it('본조 정책 버전이 오르면 꺼진 ④를 다시 켠다', () => {
    const allOff = setAllAuxiliaryVerbBundles(
      ensureDefaultAuxiliaryVerbs([]),
      false,
    );
    const normalized = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: allOff,
      bonBojoEnabledPolicyVersion: BON_BOJO_ENABLED_POLICY_VERSION - 1,
    });
    expect(countAuxiliaryVerbBundlesActive(normalized.customRules)).toBe(3);
  });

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
