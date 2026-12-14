import bonBojoJson from '../data/bon-bojo-rules.json';
import bonBojoConfigJson from '../data/bon-bojo-config.json';
import { partitionBonVerbAllowPhrases } from './bonNounHaeBlocklist.js';
import {
  assertValidBonBojoConfig,
  assertValidBonBojoRules,
} from './validateDataJson.js';

/** 일관성 탭·확인·결과 요약 — 본조 기능명 */
export const AUXILIARY_VERB_FEATURE_LABEL =
  '본용언(-아/어) + 보조용언 표기 통일';
/** 결과 카드·PDF 말풍선·헤더 배지 */
export const AUXILIARY_VERB_BADGE_LABEL = '본용언+보조용언';
/** 국립국어원 한글 맞춤법 — 본용언·보조용언 관련 조항 */
export const AUXILIARY_VERB_BASIS_URL =
  'https://www.korean.go.kr/kornorms/regltn/regltnView.do#a198';

/**
 * @typedef {'allow' | 'glue' | 'space'} BonBojoDirection
 * @typedef {{ itemId: string, lemma: string, targetCode?: number, ending: string, direction: BonBojoDirection, phraseExcept?: boolean, dictCompoundExcept?: boolean }} BonBojoConfigRow
 * @typedef {{ rows: BonBojoConfigRow[] }} BonBojoConfig
 * @typedef {{ id: string, label: string, stems?: string[], enabled?: boolean, displayLabel?: string, except?: string[], bonBojoDirection?: BonBojoDirection, bonBojoLemma?: string, bonBojoTargetCode?: number | null, bonBojoEnding?: string, bonBojoPhraseExcept?: boolean, bonBojoDictCompoundExcept?: boolean }} BonBojoItem
 * @typedef {{ id: string, title?: string, tip: string, bonVerbAllow?: string[], items: BonBojoItem[] }} BonBojoGroup
 * @typedef {{ itemId: string, primaryTail: string, variantTails: string[], displayLabel?: string, enabled: boolean, tip?: string, direction?: BonBojoDirection, dictCompoundExcept?: boolean }} BonBojoListItem
 */

export const BON_BOJO_DIRECTION = {
  ALLOW: 'allow',
  GLUE: 'glue',
  SPACE: 'space',
};

/** 방향별 카드·엑셀·PDF 안내. 사용자 문장 그대로. */
export const BON_BOJO_DIRECTION_TIP = {
  [BON_BOJO_DIRECTION.ALLOW]: '붙임 허용(제47항)',
  [BON_BOJO_DIRECTION.GLUE]: '붙임 필수(-지다 -하다)',
  [BON_BOJO_DIRECTION.SPACE]: "띄움 필수('-오르다'도 본용언)",
};

/** 시트에 없음 — 아는체하다 등, UI 없이 검사만 */
const BON_BOJO_LOGIC_ONLY_GROUP = {
  id: 'adj-bon',
  tip: '아는체하다·읽은체했다 등 — 관형어(은·는·ㄴ) 뒤 체+하다 붙임.',
  items: [
    {
      id: 'adj-che-hada',
      label: '체하',
      enabled: false,
      stems: ['체하'],
      displayLabel: '아는체하다',
    },
  ],
};

/** 비아/어+보조 띄어쓰기 필수 — 2차 게이트만 (1차 find 없음) */
export const BON_BOJO_NON_AEO_SPACE_ID = 'verb-non-aeo-space';

export const BON_BOJO_NON_AEO_SPACE_LABEL =
  '본용언이 (-아/-어) 가 아닌 경우';

/** 시트에 없음 — UI 체크만, 1차 찾기 규칙 없음 */
const BON_BOJO_GATE_ONLY_GROUP = {
  id: 'gate-bon',
  tip: '본용언 연결이 -아/-어가 아닌 보조용언 구성은 띄어 쓴다(2차 검사 스위치).',
  items: [
    {
      id: BON_BOJO_NON_AEO_SPACE_ID,
      label: '비아어',
      enabled: false,
      stems: [],
      displayLabel: BON_BOJO_NON_AEO_SPACE_LABEL,
    },
  ],
};

/** 붙여 쓴 3음절 이상 복합·파생 본용언을 띄어 쓰라고 보는 체크 */
export const BON_BOJO_LONG_COMPOUND_SPLIT_ID = 'verb-long-compound-split';

export const BON_BOJO_LONG_COMPOUND_SPLIT_LABEL =
  '본용언이 3음절 이상 복합어';

/** 시트 sync에 안 지워지게 런타임만 주입 */
const BON_BOJO_LONG_COMPOUND_GROUP = {
  id: 'split-bon',
  tip: '본용언 활용형이 3음절 이상인 복합어는 보조용언을 띄어 씁니다.',
  items: [
    {
      id: BON_BOJO_LONG_COMPOUND_SPLIT_ID,
      label: '3음절복합',
      enabled: false,
      stems: [],
      displayLabel: BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
    },
  ],
};

/** @param {string} payload */
function fingerprintPayload(payload) {
  let hash = 0;
  for (let i = 0; i < payload.length; i += 1) {
    hash = (Math.imul(31, hash) + payload.charCodeAt(i)) | 0;
  }
  return `${payload.length}:${hash}`;
}

/**
 * 시트 stems + 구성표. 구성표가 바뀌면 저장 지문도 바뀐다.
 * @param {typeof bonBojoJson} sheet
 * @param {BonBojoConfig} [config]
 */
export function bonBojoRulesFingerprint(sheet, config = bonBojoConfigSource) {
  return fingerprintPayload(JSON.stringify({ sheet, config }));
}

/** @param {BonBojoGroup[]} sheetGroups */
function sheetItemsById(sheetGroups) {
  /** @type {Map<string, BonBojoItem>} */
  const byId = new Map();
  for (const group of sheetGroups) {
    for (const item of group.items ?? []) {
      const id = String(item.id ?? '').trim();
      if (id) byId.set(id, item);
    }
  }
  return byId;
}

/**
 * @param {BonBojoConfigRow} row
 * @param {BonBojoItem | undefined} sheetItem
 * @returns {BonBojoItem}
 */
function itemFromConfigRow(row, sheetItem) {
  const itemId = String(row.itemId ?? '').trim();
  const lemma = String(row.lemma ?? '').trim();
  const direction = row.direction;
  const meta = {
    bonBojoDirection: direction,
    bonBojoLemma: lemma,
    bonBojoTargetCode:
      typeof row.targetCode === 'number' ? row.targetCode : null,
    bonBojoEnding: String(row.ending ?? '').trim(),
    bonBojoPhraseExcept: row.phraseExcept === true,
    bonBojoDictCompoundExcept: row.dictCompoundExcept === true,
  };
  if (sheetItem) {
    return { ...sheetItem, id: itemId, ...meta };
  }
  const label = lemma.replace(/다$/u, '') || lemma;
  return {
    id: itemId,
    label,
    enabled: false,
    stems: [],
    ...(lemma ? { displayLabel: `(아/어) + ${lemma}` } : {}),
    ...meta,
  };
}

/**
 * 본보조 행은 구성표, stems는 시트.
 * @param {typeof bonBojoJson} sheet
 * @param {BonBojoConfig} config
 */
function buildRuntimeFromSource(sheet, config) {
  /** @type {BonBojoGroup[]} */
  const sheetGroups = sheet.groups ?? [];
  const bySheetId = sheetItemsById(sheetGroups);
  /** @type {Set<string>} */
  const configItemIds = new Set();
  /** @type {BonBojoItem[]} */
  const configItems = [];
  for (const row of config.rows ?? []) {
    const itemId = String(row.itemId ?? '').trim();
    if (!itemId || configItemIds.has(itemId)) continue;
    configItemIds.add(itemId);
    configItems.push(itemFromConfigRow(row, bySheetId.get(itemId)));
  }
  /** @type {BonBojoItem[]} */
  const leftoverSheetItems = [];
  for (const [id, item] of bySheetId) {
    if (configItemIds.has(id)) continue;
    leftoverSheetItems.push(item);
  }
  const verbBon = sheetGroups.find((g) => String(g.id ?? '') === 'verb-bon');
  /** @type {Set<string>} */
  const assembledIds = new Set([
    ...configItemIds,
    ...leftoverSheetItems.map((it) => String(it.id ?? '').trim()),
  ]);
  const verbBonGroup = {
    id: 'verb-bon',
    tip: String(verbBon?.tip ?? ''),
    ...(Array.isArray(verbBon?.bonVerbAllow)
      ? { bonVerbAllow: verbBon.bonVerbAllow }
      : {}),
    items: [...configItems, ...leftoverSheetItems],
  };
  /** @type {BonBojoGroup[]} */
  const groups = [
    verbBonGroup,
    BON_BOJO_LOGIC_ONLY_GROUP,
    BON_BOJO_GATE_ONLY_GROUP,
    ...(assembledIds.has(BON_BOJO_LONG_COMPOUND_SPLIT_ID)
      ? []
      : [BON_BOJO_LONG_COMPOUND_GROUP]),
  ];

  /** @type {Map<string, readonly string[]>} */
  const allowByItemId = new Map();
  for (const group of groups) {
    const rawAllow = Array.isArray(group.bonVerbAllow)
      ? group.bonVerbAllow.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const { kept: allow } = partitionBonVerbAllowPhrases(rawAllow);
    if (!allow.length) continue;
    for (const item of group.items) {
      allowByItemId.set(item.id, allow);
    }
  }
  // 3음절 칸은 시트 verb-bon allow를 공유(합성 그룹에는 bonVerbAllow 없음)
  if (!allowByItemId.has(BON_BOJO_LONG_COMPOUND_SPLIT_ID)) {
    const verbBon = sheetGroups.find((g) => String(g.id ?? '') === 'verb-bon');
    const rawAllow = Array.isArray(verbBon?.bonVerbAllow)
      ? verbBon.bonVerbAllow.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const { kept: allow } = partitionBonVerbAllowPhrases(rawAllow);
    if (allow.length) {
      allowByItemId.set(BON_BOJO_LONG_COMPOUND_SPLIT_ID, allow);
    }
  }

  /** @type {BonBojoListItem[]} */
  const listItems = groups.flatMap((group) => {
    const tip = String(group.tip ?? '').trim();
    return group.items.map((item) => {
      const tails = tailWordsFromBonBojoItem(item);
      const primaryTail = String(item.label ?? '').trim();
      return {
        itemId: item.id,
        primaryTail,
        variantTails: tails.filter((t) => t !== primaryTail),
        displayLabel: item.displayLabel?.trim() || undefined,
        enabled: item.enabled === true,
        ...(item.bonBojoDirection ? { direction: item.bonBojoDirection } : {}),
        ...(item.bonBojoDictCompoundExcept ? { dictCompoundExcept: true } : {}),
        ...(item.bonBojoDirection &&
        BON_BOJO_DIRECTION_TIP[item.bonBojoDirection]
          ? { tip: BON_BOJO_DIRECTION_TIP[item.bonBojoDirection] }
          : tip
            ? { tip }
            : {}),
      };
    });
  });

  return {
    groups,
    allowByItemId,
    listItems,
    byItemId: new Map(listItems.map((item) => [item.itemId, item])),
  };
}

/** @type {typeof bonBojoJson} */
let bonBojoSource = bonBojoJson;
/** @type {BonBojoConfig} */
let bonBojoConfigSource = bonBojoConfigJson;
let runtime = buildRuntimeFromSource(bonBojoSource, bonBojoConfigSource);

export const BON_BOJO_RULES_FP = bonBojoRulesFingerprint(
  bonBojoSource,
  bonBojoConfigSource,
);

/** 시트 enabled:false·옛 상시켜짐·전체 체크로 꺼진 저장을 기본 켬(말다·게이트 제외)으로 맞춘다. */
export const BON_BOJO_ENABLED_POLICY_VERSION = 2;

/** @returns {BonBojoGroup[]} */
export function getBonBojoGroups() {
  return runtime.groups;
}

/**
 * sync 후 dev에서 반영 시 호출
 * @param {typeof bonBojoJson} data
 */
export function replaceBonBojoRulesData(data) {
  assertValidBonBojoRules(data, 'replaceBonBojoRulesData');
  bonBojoSource = data;
  runtime = buildRuntimeFromSource(bonBojoSource, bonBojoConfigSource);
}

/**
 * @param {BonBojoConfig} data
 */
export function replaceBonBojoConfigData(data) {
  assertValidBonBojoConfig(data, 'replaceBonBojoConfigData');
  bonBojoConfigSource = data;
  runtime = buildRuntimeFromSource(bonBojoSource, bonBojoConfigSource);
}

/** @param {string | undefined} itemId */
export function bonVerbAllowForItemId(itemId) {
  if (itemId == null) return [];
  return runtime.allowByItemId.get(String(itemId).trim()) ?? [];
}

/** @param {BonBojoItem} item */
export function tailWordsFromBonBojoItem(item) {
  const label = String(item.label ?? '').trim();
  const stems = Array.isArray(item.stems)
    ? item.stems.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const tails = [];
  if (label) tails.push(label);
  for (const s of stems) {
    if (!tails.includes(s)) tails.push(s);
  }
  return tails;
}

/**
 * bon-bojo 1음절 stem — 항목 label(가·보·주…)와 같을 때만 허용.
 * @param {BonBojoItem} item
 * @param {string} stem
 */
export function isAllowedBonBojoSearchStem(item, stem) {
  const s = stem.trim();
  if (!/^[\uAC00-\uD7A3]$/.test(s)) return true;
  const label = String(item.label ?? '').trim();
  return s === label;
}

/** @param {BonBojoItem} item */
export function auxiliarySearchTailsFromBonBojoItem(item) {
  const stems = Array.isArray(item.stems)
    ? item.stems
        .map((s) => String(s).trim())
        .filter(Boolean)
        .filter((s) => isAllowedBonBojoSearchStem(item, s))
    : [];
  if (stems.length > 0) return [...new Set(stems)];
  return [];
}

/** @param {string} tailWord */
export function bonBojoItemIdForSearchTail(tailWord) {
  const t = tailWord.trim();
  for (const group of runtime.groups) {
    for (const item of group.items) {
      if (auxiliarySearchTailsFromBonBojoItem(item).includes(t)) {
        return item.id;
      }
    }
  }
  return undefined;
}

/**
 * 본조 원고 stem 집계용 — 시트 stems (띄움·붙임 쌍).
 * @returns {readonly { spaced: string, glued: string, itemId: string, displayLabel?: string }[]}
 */
export function listBonBojoUnifyReviewStems() {
  /** @type {{ spaced: string, glued: string, itemId: string, displayLabel?: string }[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const group of runtime.groups) {
    for (const item of group.items ?? []) {
      const itemId = String(item.id ?? '').trim();
      if (!itemId) continue;
      const displayLabel =
        item.displayLabel?.trim() || item.label?.trim() || undefined;
      for (const raw of item.stems ?? []) {
        const spaced = String(raw ?? '')
          .trim()
          .replace(/\s+/g, ' ');
        if (!spaced || !/\s/.test(spaced)) continue;
        const glued = spaced.replace(/\s+/g, '');
        const dedupe = `${itemId}\0${glued}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        out.push({ spaced, glued, itemId, displayLabel });
      }
    }
  }
  return out;
}

/** 시트·UI에서 기본 체크·「필수」 표시 대상 */
export const BON_BOJO_REQUIRED_ITEM_IDS_LIST = ['verb-jida', 'verb-hada'];

export const BON_BOJO_REQUIRED_ITEM_IDS = new Set(BON_BOJO_REQUIRED_ITEM_IDS_LIST);

export const BON_BOJO_LOGIC_ONLY_ITEM_IDS_LIST = ['adj-che-hada'];

export const BON_BOJO_LOGIC_ONLY_ITEM_IDS = new Set(
  BON_BOJO_LOGIC_ONLY_ITEM_IDS_LIST,
);

export const BON_BOJO_GATE_ONLY_ITEM_IDS_LIST = [BON_BOJO_NON_AEO_SPACE_ID];

export const BON_BOJO_GATE_ONLY_ITEM_IDS = new Set(
  BON_BOJO_GATE_ONLY_ITEM_IDS_LIST,
);

/** @param {string | undefined} itemId */
export function isBonBojoLogicOnlyItem(itemId) {
  return (
    itemId != null && BON_BOJO_LOGIC_ONLY_ITEM_IDS.has(String(itemId).trim())
  );
}

/** @param {string | undefined} itemId */
export function isBonBojoGateOnlyItem(itemId) {
  return (
    itemId != null && BON_BOJO_GATE_ONLY_ITEM_IDS.has(String(itemId).trim())
  );
}

/** @param {string | undefined} itemId */
export function isBonBojoRequiredItem(itemId) {
  const id = String(itemId ?? '').trim();
  if (!id) return false;
  const direction = bonBojoDirectionForItemId(id);
  if (direction === BON_BOJO_DIRECTION.GLUE) return true;
  if (direction) return false;
  return BON_BOJO_REQUIRED_ITEM_IDS.has(id);
}

/** 일관성 탭 체크 목록 — 그룹 제목(엔진·결과 묶음과 무관) */
export const BON_BOJO_UI_GROUP = {
  GLUE_OPTIONAL: 'glue-optional',
  GLUE_REQUIRED: 'glue-required',
  SPACE_REQUIRED: 'space-required',
  /** 2차 게이트 전용 — 3음절 복합어와 item 공유하지 않음 */
  SPACE_REQUIRED_NON_AEO: 'space-required-non-aeo',
};

/** @type {Readonly<Record<string, string>>} */
export const BON_BOJO_UI_GROUP_TITLES = {
  [BON_BOJO_UI_GROUP.GLUE_OPTIONAL]:
    '본용언(-아/-어) + 보조용언 붙임 가능(합성어는 필수)',
  [BON_BOJO_UI_GROUP.GLUE_REQUIRED]: '본용언(-아/-어) + 지다·하다',
  [BON_BOJO_UI_GROUP.SPACE_REQUIRED_NON_AEO]: BON_BOJO_NON_AEO_SPACE_LABEL,
  [BON_BOJO_UI_GROUP.SPACE_REQUIRED]: BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
};

/**
 * 일관성 탭 체크 줄 순서.
 * 2026-11-19: 「본용언이 (-아/-어) 가 아닌 경우 : 띄어쓰기 필수」 줄(말다·게이트)은 뺐다.
 * 비아/어 붙임은 맞춤법 탭 「띄어쓰기」 폴더(`nonAeoAuxSpacing.js`)가 낸다.
 * `SPACE_REQUIRED_NON_AEO` 상수·제목은 옛 결과·저장 호환용으로 남긴다.
 * @type {readonly string[]}
 */
export const BON_BOJO_UI_GROUP_ORDER = [
  BON_BOJO_UI_GROUP.GLUE_OPTIONAL,
  BON_BOJO_UI_GROUP.GLUE_REQUIRED,
  BON_BOJO_UI_GROUP.SPACE_REQUIRED,
];

/**
 * 비아/어 띄어쓰기 줄에 묶던 보조 (말다 등).
 * 2026-11-19부터 본조 탭에서 검사하지 않는다(규칙은 만들되 항상 꺼짐, 결과에서도 뺌).
 */
export const BON_BOJO_NON_AEO_AUX_ITEM_IDS = Object.freeze(['verb-malda']);

/** @param {string | undefined} itemId */
export function isBonBojoNonAeoAuxItem(itemId) {
  const id = String(itemId ?? '').trim();
  return BON_BOJO_NON_AEO_AUX_ITEM_IDS.includes(id);
}

/** @param {string | undefined} itemId */
export function bonBojoUiGroupForItemId(itemId) {
  const id = String(itemId ?? '').trim();
  if (id === BON_BOJO_NON_AEO_SPACE_ID || isBonBojoNonAeoAuxItem(id)) {
    return BON_BOJO_UI_GROUP.SPACE_REQUIRED_NON_AEO;
  }
  if (id === BON_BOJO_LONG_COMPOUND_SPLIT_ID) {
    return BON_BOJO_UI_GROUP.SPACE_REQUIRED;
  }
  const direction = bonBojoDirectionForItemId(id);
  if (direction === BON_BOJO_DIRECTION.SPACE) {
    return BON_BOJO_UI_GROUP.SPACE_REQUIRED;
  }
  if (direction === BON_BOJO_DIRECTION.GLUE) {
    return BON_BOJO_UI_GROUP.GLUE_REQUIRED;
  }
  if (direction === BON_BOJO_DIRECTION.ALLOW) {
    return BON_BOJO_UI_GROUP.GLUE_OPTIONAL;
  }
  if (BON_BOJO_REQUIRED_ITEM_IDS.has(id)) {
    return BON_BOJO_UI_GROUP.GLUE_REQUIRED;
  }
  return BON_BOJO_UI_GROUP.GLUE_OPTIONAL;
}

export const BON_BOJO_GLUE_REQUIRED_BADGE = '붙임 필수';
export const BON_BOJO_SPACE_REQUIRED_BADGE = '띄움 필수';

/** @param {string | undefined} uiGroup */
export function bonBojoRequiredBadgeLabelForUiGroup(uiGroup) {
  if (uiGroup === BON_BOJO_UI_GROUP.GLUE_REQUIRED) {
    return BON_BOJO_GLUE_REQUIRED_BADGE;
  }
  if (uiGroup === BON_BOJO_UI_GROUP.SPACE_REQUIRED) {
    return BON_BOJO_SPACE_REQUIRED_BADGE;
  }
  return '';
}

/** @param {string | undefined} itemId */
export function bonBojoRequiredBadgeLabel(itemId) {
  return bonBojoRequiredBadgeLabelForUiGroup(bonBojoUiGroupForItemId(itemId));
}

/** 결과 카드 필수 배지 — 붙임·띄움 필수 칸. 3음절 복합어도 띄움 칸. */
export function showsBonBojoRequiredBadge(itemId) {
  return Boolean(bonBojoRequiredBadgeLabel(itemId));
}

/**
 * UI 마스터 체크 줄 — 각 줄이 켜면 묶인 itemId 규칙 전부 on
 * @returns {readonly { id: string, label: string, itemIds: readonly string[] }[]}
 */
export function listBonBojoBundleDefinitions() {
  /** @type {Map<string, string[]>} */
  const itemIdsByGroup = new Map(
    BON_BOJO_UI_GROUP_ORDER.map((g) => [g, /** @type {string[]} */ ([])]),
  );
  for (const group of getBonBojoGroups()) {
    for (const item of group.items ?? []) {
      const id = String(item.id ?? '').trim();
      if (!id || isBonBojoLogicOnlyItem(id)) continue;
      const uiGroup = bonBojoUiGroupForItemId(id);
      itemIdsByGroup.get(uiGroup)?.push(id);
    }
  }
  return BON_BOJO_UI_GROUP_ORDER.map((groupId) => ({
    id: groupId,
    label: BON_BOJO_UI_GROUP_TITLES[groupId] ?? '',
    itemIds: itemIdsByGroup.get(groupId) ?? [],
  }));
}

/**
 * 검수창 묶음 순서 — 붙임 가능 → 붙임 필수 → 띄움 필수, 묶음 안은 검수창 item 순.
 * @param {string | undefined} itemId
 * @returns {{ group: number, item: number }}
 */
export function bonBojoChecklistOrderKey(itemId) {
  const id = String(itemId ?? '').trim();
  const bundles = listBonBojoBundleDefinitions();
  for (let gi = 0; gi < bundles.length; gi++) {
    const ii = bundles[gi].itemIds.indexOf(id);
    if (ii >= 0) return { group: gi, item: ii };
  }
  const ui = bonBojoUiGroupForItemId(id);
  const gi = BON_BOJO_UI_GROUP_ORDER.indexOf(ui);
  return {
    group: gi >= 0 ? gi : Number.POSITIVE_INFINITY,
    item: Number.POSITIVE_INFINITY,
  };
}

/** @param {string} itemId */
export function bonBojoListItem(itemId) {
  return runtime.byItemId.get(itemId.trim());
}

/** @param {string} tailWord */
export function bonBojoItemIdForTail(tailWord) {
  const t = tailWord.trim();
  for (const item of runtime.listItems) {
    if (item.primaryTail === t || item.variantTails.includes(t)) {
      return item.itemId;
    }
  }
  return undefined;
}

/** @param {string} itemId */
export function bonBojoDisplayLabelForItem(itemId) {
  return bonBojoListItem(itemId)?.displayLabel;
}

/** @param {string | undefined} itemId */
export function bonBojoDirectionForItemId(itemId) {
  const id = String(itemId ?? '').trim();
  if (!id) return undefined;
  return runtime.byItemId.get(id)?.direction;
}

/** @param {string | undefined} itemId */
export function bonBojoDictCompoundExceptForItemId(itemId) {
  const id = String(itemId ?? '').trim();
  if (!id) return false;
  return runtime.byItemId.get(id)?.dictCompoundExcept === true;
}

