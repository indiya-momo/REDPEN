import {
  MEANING_SPLIT_TOGGLE_FOLDER,
  MEANING_SPLIT_TOGGLE_ID,
  MEANING_SPLIT_TOGGLE_LABEL,
  isCautionSearchItem,
} from './cautionRules.js';

/**
 * @param {import('./cautionRules.js').CautionItem} item
 * @param {import('./cautionRules.js').CautionGroup} group
 */
export function cautionItemBundleKey(item, group) {
  const fromItem = String(item.groupLabel ?? '').trim();
  if (fromItem) return fromItem;
  const fromGroup = String(group.title ?? '').trim();
  if (fromGroup) return fromGroup;
  return `__group:${group.id}`;
}

/**
 * @param {string} key
 * @param {import('./cautionRules.js').CautionGroup} group
 */
export function cautionBundleLabelFromKey(key, group) {
  if (key.startsWith('__group:')) {
    return String(group.id ?? '').trim();
  }
  return key;
}

/**
 * group_label(item) → 같은 표시 이름끼리 한 폴더. 시트 등장 순서 유지.
 * @param {import('./cautionRules.js').CautionGroup[]} groups
 */
export function buildCautionRuleBundles(groups) {
  /** @type {{ id: string, key: string, label: string, entries: { item: import('./cautionRules.js').CautionItem, group: import('./cautionRules.js').CautionGroup }[], ruleCount: number }[]} */
  const bundles = [];
  /** @type {Map<string, number>} */
  const keyToIndex = new Map();

  for (const group of groups) {
    for (const item of group.items) {
      if (!isCautionSearchItem(item)) continue;

      const key = cautionItemBundleKey(item, group);
      const label = cautionBundleLabelFromKey(key, group);
      const entry = { item, group };

      if (keyToIndex.has(key)) {
        bundles[keyToIndex.get(key)].entries.push(entry);
      } else {
        keyToIndex.set(key, bundles.length);
        bundles.push({
          id: key,
          key,
          label,
          entries: [entry],
          ruleCount: 0,
        });
      }
    }
  }

  return bundles.map((bundle) => ({
    ...bundle,
    ruleCount: bundle.entries.length,
  }));
}

const MEANING_SPLIT_TOGGLE_TIP =
  '사전에서 뜻이 갈리는 명사의 붙임·띄움을 자동으로 찾아 이 폴더에 카드로 보여 줍니다';

/** 「사전 자동 검색(뜻 갈림)」 칸 — 검사 규칙이 아니라 폴더 안 체크박스 */
const MEANING_SPLIT_TOGGLE_ENTRY = {
  item: {
    id: MEANING_SPLIT_TOGGLE_ID,
    label: MEANING_SPLIT_TOGGLE_LABEL,
    displayLabel: MEANING_SPLIT_TOGGLE_LABEL,
    tip: MEANING_SPLIT_TOGGLE_TIP,
  },
  group: { id: MEANING_SPLIT_TOGGLE_ID, title: MEANING_SPLIT_TOGGLE_FOLDER, items: [] },
};

/**
 * 편집자 검토 화면용 폴더. 뜻 갈림 체크박스를 「띄어쓰기로 뜻이 달라지는 경우(명사)」 맨 앞에 둔다.
 * @param {import('./cautionRules.js').CautionGroup[]} groups
 */
export function buildCautionChecklistBundles(groups) {
  const bundles = buildCautionRuleBundles(groups);
  const index = bundles.findIndex(
    (bundle) => bundle.label === MEANING_SPLIT_TOGGLE_FOLDER,
  );
  if (index < 0) {
    return [
      ...bundles,
      {
        id: MEANING_SPLIT_TOGGLE_FOLDER,
        key: MEANING_SPLIT_TOGGLE_FOLDER,
        label: MEANING_SPLIT_TOGGLE_FOLDER,
        entries: [MEANING_SPLIT_TOGGLE_ENTRY],
        ruleCount: 1,
      },
    ];
  }
  return bundles.map((bundle, i) =>
    i === index
      ? {
          ...bundle,
          entries: [MEANING_SPLIT_TOGGLE_ENTRY, ...bundle.entries],
          ruleCount: bundle.ruleCount + 1,
        }
      : bundle,
  );
}
