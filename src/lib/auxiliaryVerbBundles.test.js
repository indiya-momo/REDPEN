import { describe, expect, it } from 'vitest';
import { ensureDefaultAuxiliaryVerbs } from './defaultAuxiliaryVerbs.js';
import {
  countAuxiliaryVerbBundlesActive,
  hasEnabledAuxiliaryVerbRules,
  isAuxiliaryVerbBundleEnabled,
  listAuxiliaryVerbBundles,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbBundle,
  toggleAuxiliaryVerbEntry,
} from './auxiliaryVerbRegister.js';
import {
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  BON_BOJO_NON_AEO_SPACE_ID,
  BON_BOJO_UI_GROUP,
} from './bonBojoRules.js';

describe('auxiliaryVerbBundles', () => {
  it('3개 묶음·전체 on/off (비아/어 줄은 2026-11-19 띄어쓰기 폴더로 이관)', () => {
    const bundles = listAuxiliaryVerbBundles();
    expect(bundles).toHaveLength(3);
    expect(bundles[0].bundleId).toBe(BON_BOJO_UI_GROUP.GLUE_OPTIONAL);
    expect(bundles[0].label).toBe(
      '본용언(-아/-어) + 보조용언 : 붙여쓰기 가능, 합성어는 붙임 필수',
    );
    expect(bundles[0].itemIds.length).toBeGreaterThan(10);

    let rules = ensureDefaultAuxiliaryVerbs([]);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.GLUE_OPTIONAL),
    ).toBe(true);
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(3);
    rules = setAllAuxiliaryVerbBundles(rules, true);
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(3);
    rules = setAllAuxiliaryVerbBundles(rules, false);
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(0);

    rules = toggleAuxiliaryVerbBundle(
      rules,
      BON_BOJO_UI_GROUP.GLUE_REQUIRED,
      true,
    );
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.GLUE_REQUIRED),
    ).toBe(true);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.GLUE_OPTIONAL),
    ).toBe(false);
    expect(hasEnabledAuxiliaryVerbRules(rules)).toBe(true);
  });

  it('묶음이 일부만 켜져 있어도 ④ 검수는 돈다', () => {
    let rules = setAllAuxiliaryVerbBundles(
      ensureDefaultAuxiliaryVerbs([]),
      false,
    );
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(0);
    expect(hasEnabledAuxiliaryVerbRules(rules)).toBe(false);
    const firstId = listAuxiliaryVerbBundles()[0].itemIds[0];
    rules = toggleAuxiliaryVerbEntry(
      rules,
      { bonBojoItemId: firstId, tailWord: '' },
      true,
    );
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(0);
    expect(hasEnabledAuxiliaryVerbRules(rules)).toBe(true);
  });

  it('비아/어 줄(말다·게이트)은 묶음에 없고 규칙은 항상 꺼짐', () => {
    const bundles = listAuxiliaryVerbBundles();
    expect(
      bundles.find((b) => b.bundleId === BON_BOJO_UI_GROUP.SPACE_REQUIRED_NON_AEO),
    ).toBeUndefined();
    const longSplit = bundles.find(
      (b) => b.bundleId === BON_BOJO_UI_GROUP.SPACE_REQUIRED,
    );
    expect(longSplit?.itemIds).toEqual([
      'verb-oreuda',
      'verb-boida',
      BON_BOJO_LONG_COMPOUND_SPLIT_ID,
    ]);
    expect(bundles.flatMap((b) => b.itemIds)).toContain('verb-boida');
    expect(bundles.flatMap((b) => b.itemIds)).not.toContain('verb-malda');
    expect(bundles.flatMap((b) => b.itemIds)).not.toContain(
      BON_BOJO_NON_AEO_SPACE_ID,
    );

    let rules = ensureDefaultAuxiliaryVerbs([]);
    const gate = rules.find((r) => r.bonBojoItemId === BON_BOJO_NON_AEO_SPACE_ID);
    expect(gate?.auxNonAeoGate).toBe(true);
    expect(gate?.enabled).toBe(false);

    rules = setAllAuxiliaryVerbBundles(rules, true);
    rules = ensureDefaultAuxiliaryVerbs(rules);
    expect(
      rules
        .filter(
          (r) =>
            r.bonBojoItemId === 'verb-malda' ||
            r.bonBojoItemId === BON_BOJO_NON_AEO_SPACE_ID,
        )
        .every((r) => r.enabled === false),
    ).toBe(true);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.SPACE_REQUIRED),
    ).toBe(true);
  });

  it('옛 저장에 게이트 id 없으면 non-aeo는 off 유지(마이그레이션)', () => {
    const withoutGate = ensureDefaultAuxiliaryVerbs([])
      .filter((r) => r.bonBojoItemId !== BON_BOJO_NON_AEO_SPACE_ID)
      .map((r) =>
        r.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID ||
        r.bonBojoItemId === 'verb-boida' ||
        r.bonBojoItemId === 'verb-oreuda'
          ? { ...r, enabled: true }
          : r,
      );
    const rules = ensureDefaultAuxiliaryVerbs(withoutGate);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.SPACE_REQUIRED),
    ).toBe(true);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.SPACE_REQUIRED_NON_AEO),
    ).toBe(false);
  });

  it('띄어쓰기 필수 칸은 보이다와 3음절 복합어를 같이 켠다', () => {
    let rules = ensureDefaultAuxiliaryVerbs([]);
    rules = toggleAuxiliaryVerbBundle(
      rules,
      BON_BOJO_UI_GROUP.SPACE_REQUIRED,
      true,
    );
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.SPACE_REQUIRED),
    ).toBe(true);
    expect(
      rules
        .filter(
          (r) =>
            r.bonBojoItemId === 'verb-boida' ||
            r.bonBojoItemId === 'verb-oreuda' ||
            r.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID,
        )
        .every((r) => r.enabled === true),
    ).toBe(true);
  });

  it('빠진 보이다는 재시드에서 기본 켠다', () => {
    let rules = ensureDefaultAuxiliaryVerbs([])
      .filter((r) => r.bonBojoItemId !== 'verb-boida')
      .map((r) =>
        r.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID
          ? { ...r, enabled: true }
          : r,
      );
    rules = ensureDefaultAuxiliaryVerbs(rules);
    expect(
      isAuxiliaryVerbBundleEnabled(rules, BON_BOJO_UI_GROUP.SPACE_REQUIRED),
    ).toBe(true);
    const boida = rules.find((r) => r.bonBojoItemId === 'verb-boida');
    expect(boida?.enabled).toBe(true);
  });
});
