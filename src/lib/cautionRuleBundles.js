import { isCautionSearchItem } from './cautionRules.js';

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

/** 편집자 검토 폴더 표시 순서. 시트 첫 등장과 달라도 이 순서로 보인다. */
export const CAUTION_BUNDLE_DISPLAY_ORDER = [
  '붙여 쓰는 경우',
  '띄어 쓰는 경우',
  '앞말에 따라 띄어쓰기가 달라지는 경우',
  '띄어쓰기로 뜻이 달라지는 경우(용언 등)',
  '띄어쓰기로 뜻이 달라지는 경우(명사)',
  '헷갈리기 쉬운 경우',
];

/**
 * @param {string} label
 */
function cautionBundleDisplayRank(label) {
  const i = CAUTION_BUNDLE_DISPLAY_ORDER.indexOf(label);
  return i === -1 ? CAUTION_BUNDLE_DISPLAY_ORDER.length : i;
}

/**
 * @param {{ label: string }[]} bundles
 */
function sortCautionBundles(bundles) {
  return bundles.toSorted(
    (a, b) => cautionBundleDisplayRank(a.label) - cautionBundleDisplayRank(b.label),
  );
}

/**
 * group_label(item) → 같은 표시 이름끼리 한 폴더. 표시는 CAUTION_BUNDLE_DISPLAY_ORDER.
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

  return sortCautionBundles(
    bundles.map((bundle) => ({
      ...bundle,
      ruleCount: bundle.entries.length,
    })),
  );
}
