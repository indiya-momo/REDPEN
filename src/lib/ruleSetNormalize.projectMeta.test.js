import { describe, expect, it } from 'vitest';
import {
  compactRuleSetForStorage,
  normalizeRuleSet,
} from './ruleSetNormalize.js';
import { BON_BOJO_ENABLED_POLICY_VERSION } from './bonBojoRules.js';
import { SPACING_FOLDER_ENABLED_POLICY_VERSION } from './spacingFolderBundles.js';
import { isRuleSetCriteriaDirty } from './criteriaCheckpoint.js';
import { ensureDefaultAuxiliaryVerbs } from './defaultAuxiliaryVerbs.js';
import {
  countAuxiliaryVerbBundlesActive,
  listAuxiliaryVerbEntries,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbEntry,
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
      latinAcronymJosa: true,
      titleBracketMix: true,
      josaAttach: true,
    });
  });

  it('옛 세트는 짝 맞춤을 끄고, 정책 버전 이후 켠 값은 유지한다', () => {
    const migrated = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      spacingFolderEnabled: { punctPair: true },
    });
    expect(migrated.spacingFolderEnabled.punctPair).toBe(false);
    expect(migrated.spacingFolderEnabledPolicyVersion).toBe(
      SPACING_FOLDER_ENABLED_POLICY_VERSION,
    );

    const kept = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: [],
      spacingFolderEnabled: { punctPair: true },
      spacingFolderEnabledPolicyVersion: SPACING_FOLDER_ENABLED_POLICY_VERSION,
    });
    expect(kept.spacingFolderEnabled.punctPair).toBe(true);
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

  it('저장용으로 줄이면 문서가 1MB보다 훨씬 작다', () => {
    const fat = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules: ensureDefaultAuxiliaryVerbs([]),
      savedAt: '2026-12-14T00:00:00.000Z',
    });
    const slim = compactRuleSetForStorage(fat);
    const fatBytes = new TextEncoder().encode(
      JSON.stringify({ ruleSets: [fat, fat, fat] }),
    ).length;
    const slimBytes = new TextEncoder().encode(
      JSON.stringify({ ruleSets: [slim, slim, slim] }),
    ).length;
    expect(slim.customRules.filter((r) => r.patternKind === 'auxiliary-verb')).toEqual(
      [],
    );
    expect(slimBytes).toBeLessThan(200_000);
    expect(slimBytes).toBeLessThan(1024 * 1024);
    expect(slimBytes).toBeLessThan(fatBytes / 5);
  });

  it('옛 큰 checkpoint를 가진 세트는 불러온 뒤 dirty=false, 규칙 하나를 끄면 dirty=true', () => {
    const customRules = ensureDefaultAuxiliaryVerbs([]);
    const skeleton = normalizeRuleSet({
      id: 'set_1',
      name: '테스트',
      builtInEnabled: {},
      cautionEnabled: {},
      customRules,
      savedAt: '2026-12-14T00:00:00.000Z',
    });
    const oldCheckpoint = JSON.stringify({
      builtInEnabled: skeleton.builtInEnabled,
      cautionEnabled: skeleton.cautionEnabled,
      spacingFolderEnabled: skeleton.spacingFolderEnabled,
      customRules,
      globalExcludePhrases: skeleton.globalExcludePhrases,
      consistencyDecisions: skeleton.consistencyDecisions,
    });
    const loaded = normalizeRuleSet({
      ...skeleton,
      criteriaCheckpoint: oldCheckpoint,
    });
    expect(isRuleSetCriteriaDirty(loaded)).toBe(false);

    const gada = listAuxiliaryVerbEntries(loaded.customRules).find(
      (e) => e.bonBojoItemId === 'verb-gada',
    );
    expect(gada).toBeTruthy();
    const turnedOff = {
      ...loaded,
      customRules: toggleAuxiliaryVerbEntry(loaded.customRules, gada, false),
    };
    expect(isRuleSetCriteriaDirty(turnedOff)).toBe(true);
  });
});
