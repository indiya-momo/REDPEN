import { describe, expect, it } from 'vitest';
import {
  auxiliarySearchTailsFromBonBojoItem,
  bonVerbAllowForItemId,
  bonBojoDictCompoundExceptForItemId,
  bonBojoDirectionForItemId,
  bonBojoListItem,
  bonBojoRulesFingerprint,
  getBonBojoGroups,
  listBonBojoUnifyReviewStems,
  replaceBonBojoConfigData,
  replaceBonBojoRulesData,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  BON_BOJO_UI_GROUP,
  bonBojoChecklistOrderKey,
  bonBojoUiGroupForItemId,
  BON_BOJO_GLUE_REQUIRED_BADGE,
  BON_BOJO_SPACE_REQUIRED_BADGE,
  BON_BOJO_DIRECTION_TIP,
  bonBojoRequiredBadgeLabel,
  bonBojoRequiredBadgeLabelForUiGroup,
  showsBonBojoRequiredBadge,
} from './bonBojoRules.js';
import bonBojoJson from '../data/bon-bojo-rules.json';
import bonBojoConfigJson from '../data/bon-bojo-config.json';

describe('listBonBojoUnifyReviewStems', () => {
  it('시트 stems의 띄움·붙임 쌍을 만든다', () => {
    const stems = listBonBojoUnifyReviewStems();
    expect(stems.some((s) => s.spaced === '해 보' && s.glued === '해보')).toBe(
      true,
    );
    expect(stems.every((s) => /\s/.test(s.spaced))).toBe(true);
  });
});

describe('bonBojoUiGroupForItemId', () => {
  it('3그룹 UI 분류', () => {
    expect(bonBojoUiGroupForItemId('verb-gada')).toBe(
      BON_BOJO_UI_GROUP.GLUE_OPTIONAL,
    );
    expect(bonBojoUiGroupForItemId('verb-jida')).toBe(
      BON_BOJO_UI_GROUP.GLUE_REQUIRED,
    );
    expect(bonBojoUiGroupForItemId('verb-hada')).toBe(
      BON_BOJO_UI_GROUP.GLUE_REQUIRED,
    );
    expect(bonBojoUiGroupForItemId(BON_BOJO_LONG_COMPOUND_SPLIT_ID)).toBe(
      BON_BOJO_UI_GROUP.SPACE_REQUIRED,
    );
    expect(bonBojoUiGroupForItemId('verb-boida')).toBe(
      BON_BOJO_UI_GROUP.SPACE_REQUIRED,
    );
    expect(bonBojoUiGroupForItemId('verb-oreuda')).toBe(
      BON_BOJO_UI_GROUP.SPACE_REQUIRED,
    );
  });

  it('검수창 순서는 붙임 가능 → 붙임 필수 → 띄움 필수', () => {
    const keys = [
      'verb-gada',
      'verb-beorida',
      'verb-jida',
      'verb-hada',
      'verb-oreuda',
      'verb-boida',
      BON_BOJO_LONG_COMPOUND_SPLIT_ID,
    ].map((id) => bonBojoChecklistOrderKey(id));
    for (let i = 1; i < keys.length; i++) {
      const prev = keys[i - 1];
      const next = keys[i];
      expect(
        prev.group < next.group ||
          (prev.group === next.group && prev.item < next.item),
      ).toBe(true);
    }
    expect(keys[0].group).toBe(0);
    expect(keys[1].group).toBe(0);
    expect(keys[2].group).toBe(1);
    expect(keys[3].group).toBe(1);
    expect(keys[4].group).toBe(2);
    expect(keys[5].group).toBe(2);
    expect(keys[6].group).toBe(2);
  });

  it('붙임·띄움 필수 카드에 필수 배지', () => {
    expect(bonBojoRequiredBadgeLabel('verb-jida')).toBe(
      BON_BOJO_GLUE_REQUIRED_BADGE,
    );
    expect(bonBojoRequiredBadgeLabel('verb-hada')).toBe(
      BON_BOJO_GLUE_REQUIRED_BADGE,
    );
    expect(bonBojoRequiredBadgeLabel('verb-boida')).toBe(
      BON_BOJO_SPACE_REQUIRED_BADGE,
    );
    expect(bonBojoRequiredBadgeLabel('verb-oreuda')).toBe(
      BON_BOJO_SPACE_REQUIRED_BADGE,
    );
    expect(bonBojoRequiredBadgeLabel(BON_BOJO_LONG_COMPOUND_SPLIT_ID)).toBe(
      BON_BOJO_SPACE_REQUIRED_BADGE,
    );
    expect(bonBojoRequiredBadgeLabel('verb-gada')).toBe('');
    expect(
      bonBojoRequiredBadgeLabelForUiGroup(BON_BOJO_UI_GROUP.GLUE_REQUIRED),
    ).toBe(BON_BOJO_GLUE_REQUIRED_BADGE);
    expect(
      bonBojoRequiredBadgeLabelForUiGroup(BON_BOJO_UI_GROUP.SPACE_REQUIRED),
    ).toBe(BON_BOJO_SPACE_REQUIRED_BADGE);
    expect(
      bonBojoRequiredBadgeLabelForUiGroup(BON_BOJO_UI_GROUP.GLUE_OPTIONAL),
    ).toBe('');
    expect(showsBonBojoRequiredBadge('verb-jida')).toBe(true);
    expect(showsBonBojoRequiredBadge('verb-gada')).toBe(false);
  });
});

describe('replaceBonBojoRulesData', () => {
  it('bonVerbAllow 갱신', () => {
    const base = bonBojoRulesFingerprint(bonBojoJson);
    expect(base.length).toBeGreaterThan(0);

    const next = structuredClone(bonBojoJson);
    const group = next.groups.find((g) => g.id === 'verb-bon');
    group.bonVerbAllow = ['테스트허용'];

    replaceBonBojoRulesData(next);
    expect(bonVerbAllowForItemId('verb-boda1')).toContain('테스트허용');

    replaceBonBojoRulesData(bonBojoJson);
    expect(bonVerbAllowForItemId('verb-boda1')).not.toContain('테스트허용');
  });
});

describe('구성표 입구', () => {
  it('표본 5행 방향·코드', () => {
    expect(bonBojoDirectionForItemId('verb-gada')).toBe('allow');
    expect(bonBojoDirectionForItemId('verb-jida')).toBe('glue');
    expect(bonBojoDirectionForItemId('verb-hada')).toBe('glue');
    expect(bonBojoDirectionForItemId('verb-oreuda')).toBe('space');
    expect(bonBojoDirectionForItemId('verb-boida')).toBe('space');
    const byId = Object.fromEntries(
      bonBojoConfigJson.rows.map((r) => [r.itemId, r]),
    );
    expect(byId['verb-gada'].targetCode).toBe(707);
    expect(byId['verb-jida'].targetCode).toBe(481022);
    expect(byId['verb-hada'].targetCode).toBe(363685);
    expect(byId['verb-hada'].phraseExcept).toBe(true);
    expect(byId['verb-oreuda'].targetCode).toBeUndefined();
    expect(byId['verb-boida'].dictCompoundExcept).toBe(true);
    expect(bonBojoDictCompoundExceptForItemId('verb-boida')).toBe(true);
    expect(bonBojoDictCompoundExceptForItemId('verb-oreuda')).toBe(true);
    expect(bonBojoDictCompoundExceptForItemId('verb-gada')).toBe(false);
  });

  it('본보조 행은 구성표, stems는 시트, 말다는 시트 잔여', () => {
    const verbBon = getBonBojoGroups().find((g) => g.id === 'verb-bon');
    const ids = (verbBon?.items ?? []).map((it) => it.id);
    expect(ids).toEqual([
      ...bonBojoConfigJson.rows.map((r) => r.itemId),
      'verb-malda',
    ]);
    const gada = verbBon?.items.find((it) => it.id === 'verb-gada');
    const sheetGada = bonBojoJson.groups[0].items.find(
      (it) => it.id === 'verb-gada',
    );
    expect(gada?.stems).toEqual(sheetGada?.stems);
    const deurida = verbBon?.items.find((it) => it.id === 'verb-deurida');
    expect(auxiliarySearchTailsFromBonBojoItem(deurida)).toEqual(
      bonBojoJson.groups[0].items.find((it) => it.id === 'verb-deurida')
        ?.stems,
    );
    expect(auxiliarySearchTailsFromBonBojoItem(deurida)?.length).toBeGreaterThan(
      0,
    );
  });

  it('방향별 카드·엑셀·PDF tip, 3음절은 기존 tip', () => {
    expect(bonBojoListItem('verb-gada')?.tip).toBe(
      BON_BOJO_DIRECTION_TIP.allow,
    );
    expect(bonBojoListItem('verb-jida')?.tip).toBe(
      BON_BOJO_DIRECTION_TIP.glue,
    );
    expect(bonBojoListItem('verb-hada')?.tip).toBe(
      BON_BOJO_DIRECTION_TIP.glue,
    );
    expect(bonBojoListItem('verb-boida')?.tip).toBe(
      BON_BOJO_DIRECTION_TIP.space,
    );
    expect(bonBojoListItem('verb-oreuda')?.tip).toBe(
      BON_BOJO_DIRECTION_TIP.space,
    );
    expect(bonBojoListItem(BON_BOJO_LONG_COMPOUND_SPLIT_ID)?.tip).toBe(
      '본용언 활용형이 3음절 이상인 복합어는 보조용언을 띄어 씁니다.',
    );
  });

  it('지문은 구성표를 포함한다', () => {
    const withConfig = bonBojoRulesFingerprint(bonBojoJson, bonBojoConfigJson);
    const emptyConfig = bonBojoRulesFingerprint(bonBojoJson, { rows: [] });
    expect(withConfig).not.toBe(emptyConfig);
    expect(withConfig).toBe(bonBojoRulesFingerprint(bonBojoJson));
  });

  it('구성표 교체 후 되돌린다', () => {
    try {
      replaceBonBojoConfigData({
        rows: [
          {
            itemId: 'verb-gada',
            lemma: '가다',
            targetCode: 707,
            ending: '-어',
            direction: 'allow',
          },
        ],
      });
      expect(bonBojoDirectionForItemId('verb-jida')).toBeUndefined();
    } finally {
      replaceBonBojoConfigData(bonBojoConfigJson);
    }
    expect(bonBojoDirectionForItemId('verb-jida')).toBe('glue');
  });
});
