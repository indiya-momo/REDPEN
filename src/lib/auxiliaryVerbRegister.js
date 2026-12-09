import { normalizeConsistencyVariant } from './compoundPairRegister.js';
import {
  buildAuxiliaryVerbFindRules,
  hasAuxiliaryVerbFind,
  removeAuxiliaryVerbFind,
} from './auxiliaryVerbPattern.js';
import { parseCommaList } from './matchFilters.js';
import {
  auxiliarySearchTailsFromBonBojoItem,
  bonBojoListItem,
  getBonBojoGroups,
  isBonBojoLogicOnlyItem,
  isBonBojoGateOnlyItem,
  isBonBojoNonAeoAuxItem,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  listBonBojoBundleDefinitions,
} from './bonBojoRules.js';

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {string} tailWord
 */
export function buildRulesForAuxiliaryEntry(rules, tailWord) {
  const t = normalizeConsistencyVariant(tailWord);
  if (hasAuxiliaryVerbFind(rules, t)) return [];
  return buildAuxiliaryVerbFindRules(t);
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {string} itemId
 */
function rulesForBonBojoItem(rules, itemId) {
  return rules.filter(
    (r) =>
      r.patternKind === 'auxiliary-verb' && r.bonBojoItemId?.trim() === itemId,
  );
}

/** @param {import('./ruleTypes.js').Rule[]} customRules */
export function listAuxiliaryVerbEntries(customRules) {
  const seenTails = new Set();
  const seenItems = new Set();
  /** @type {{ tailWord: string, displayLabel?: string, bonBojoItemId?: string }[]} */
  const entries = [];

  for (const r of customRules) {
    if (r.patternKind !== 'auxiliary-verb') continue;
    const itemId = r.bonBojoItemId?.trim();
    if (itemId) {
      if (isBonBojoLogicOnlyItem(itemId) || isBonBojoGateOnlyItem(itemId)) {
        continue;
      }
      if (seenItems.has(itemId)) continue;
      seenItems.add(itemId);
      const group = rulesForBonBojoItem(customRules, itemId);
      const primary =
        bonBojoListItem(itemId)?.primaryTail ||
        group[0]?.tailWord?.trim() ||
        '';
      const displayLabel = group[0]?.label?.trim() || undefined;
      entries.push({
        bonBojoItemId: itemId,
        tailWord: primary,
        ...(displayLabel ? { displayLabel } : {}),
      });
      continue;
    }

    const tw = r.tailWord?.trim();
    if (!tw || seenTails.has(tw)) continue;
    seenTails.add(tw);
    const group = customRules.filter(
      (row) => row.patternKind === 'auxiliary-verb' && row.tailWord === tw,
    );
    const displayLabel = group[0]?.label?.trim() || undefined;
    entries.push({
      tailWord: tw,
      ...(displayLabel ? { displayLabel } : {}),
    });
  }

  return entries.sort((a, b) => {
    const aSplit = a.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID;
    const bSplit = b.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID;
    if (aSplit !== bSplit) return aSplit ? 1 : -1;
    const la = a.displayLabel || a.tailWord;
    const lb = b.displayLabel || b.tailWord;
    return la.localeCompare(lb, 'ko');
  });
}

export function removeAuxiliaryVerbEntry(rules, tailWord) {
  return removeAuxiliaryVerbFind(rules, tailWord.trim());
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {{ tailWord: string, bonBojoItemId?: string }} entry
 * @param {boolean} enabled
 */
export function toggleAuxiliaryVerbEntry(rules, entry, enabled) {
  const itemId = entry.bonBojoItemId?.trim();
  if (itemId && isBonBojoLogicOnlyItem(itemId)) return rules;
  if (itemId) {
    return rules.map((r) =>
      r.patternKind === 'auxiliary-verb' && r.bonBojoItemId?.trim() === itemId
        ? { ...r, enabled }
        : r,
    );
  }
  const t = entry.tailWord.trim();
  return rules.map((r) =>
    r.patternKind === 'auxiliary-verb' && r.tailWord === t
      ? { ...r, enabled }
      : r,
  );
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {{ tailWord: string, bonBojoItemId?: string }} entry
 */
export function isAuxiliaryVerbEntryEnabled(rules, entry) {
  const itemId = entry.bonBojoItemId?.trim();
  const group = itemId
    ? rulesForBonBojoItem(rules, itemId)
    : rules.filter(
        (r) =>
          r.patternKind === 'auxiliary-verb' &&
          r.tailWord === entry.tailWord.trim(),
      );
  return group.length > 0 && group.every((r) => r.enabled);
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {{ tailWord: string, bonBojoItemId?: string }[]} entries
 * @param {boolean} enabled
 */
export function setAllAuxiliaryVerbEntries(rules, entries, enabled) {
  /** @type {Set<string>} */
  const itemIds = new Set();
  /** @type {Set<string>} */
  const tailWords = new Set();
  for (const entry of entries) {
    const itemId = entry.bonBojoItemId?.trim();
    if (itemId) {
      if (!isBonBojoLogicOnlyItem(itemId)) itemIds.add(itemId);
      continue;
    }
    const tail = entry.tailWord?.trim();
    if (tail) tailWords.add(tail);
  }
  return rules.map((r) => {
    if (r.patternKind !== 'auxiliary-verb') return r;
    const itemId = r.bonBojoItemId?.trim();
    if (itemId && itemIds.has(itemId)) return { ...r, enabled };
    const tail = r.tailWord?.trim();
    if (!itemId && tail && tailWords.has(tail)) return { ...r, enabled };
    return r;
  });
}

export function parseAuxiliaryInput(input) {
  return parseCommaList(input);
}

/** @returns {readonly { bundleId: string, label: string, itemIds: readonly string[] }[]} */
export function listAuxiliaryVerbBundles() {
  return listBonBojoBundleDefinitions().map((b) => ({
    bundleId: b.id,
    label: b.label,
    itemIds: b.itemIds,
  }));
}

/** @param {string} bundleId */
function bundleDef(bundleId) {
  return listBonBojoBundleDefinitions().find((b) => b.id === bundleId);
}

/** @param {string} itemId */
function bonBojoSheetItem(itemId) {
  for (const group of getBonBojoGroups()) {
    const item = (group.items ?? []).find((it) => it.id === itemId);
    if (item) return item;
  }
  return undefined;
}

/**
 * 시트 1차 stems가 있는 item만 칸 켜짐에 센다.
 * (stems가 비면 칸이 영원히 꺼진 것처럼 보임. 규칙 배열에 없는 항목은 끈 것으로 본다.)
 * @param {readonly string[]} itemIds
 */
function checkableBundleItemIds(itemIds) {
  return itemIds.filter((itemId) => {
    if (itemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID) return true;
    const item = bonBojoSheetItem(itemId);
    if (!item) return false;
    return auxiliarySearchTailsFromBonBojoItem(item).length > 0;
  });
}

/** @param {import('./ruleTypes.js').Rule[]} rules @param {string} bundleId */
export function isAuxiliaryVerbBundleEnabled(rules, bundleId) {
  const def = bundleDef(bundleId);
  if (!def?.itemIds.length) return false;
  const ids = checkableBundleItemIds(def.itemIds);
  if (!ids.length) return false;
  return ids.every((itemId) => {
    const primary = bonBojoListItem(itemId)?.primaryTail ?? '';
    return isAuxiliaryVerbEntryEnabled(rules, {
      bonBojoItemId: itemId,
      tailWord: primary,
    });
  });
}

/** @param {import('./ruleTypes.js').Rule[]} rules @param {string} bundleId */
export function isAuxiliaryVerbBundlePartial(rules, bundleId) {
  const def = bundleDef(bundleId);
  if (!def?.itemIds.length) return false;
  const ids = checkableBundleItemIds(def.itemIds);
  if (!ids.length) return false;
  let on = 0;
  for (const itemId of ids) {
    const primary = bonBojoListItem(itemId)?.primaryTail ?? '';
    if (
      isAuxiliaryVerbEntryEnabled(rules, {
        bonBojoItemId: itemId,
        tailWord: primary,
      })
    ) {
      on += 1;
    }
  }
  return on > 0 && on < ids.length;
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {string} bundleId
 * @param {boolean} enabled
 */
export function toggleAuxiliaryVerbBundle(rules, bundleId, enabled) {
  const def = bundleDef(bundleId);
  if (!def) return rules;
  let next = rules;
  for (const itemId of def.itemIds) {
    const primary = bonBojoListItem(itemId)?.primaryTail ?? '';
    next = toggleAuxiliaryVerbEntry(
      next,
      { bonBojoItemId: itemId, tailWord: primary },
      enabled,
    );
  }
  return next;
}

/** @param {import('./ruleTypes.js').Rule[]} rules @param {boolean} enabled */
export function setAllAuxiliaryVerbBundles(rules, enabled) {
  let next = rules;
  for (const b of listAuxiliaryVerbBundles()) {
    next = toggleAuxiliaryVerbBundle(next, b.bundleId, enabled);
  }
  return next;
}

/** @param {import('./ruleTypes.js').Rule[]} rules */
export function countAuxiliaryVerbBundlesActive(rules) {
  return listAuxiliaryVerbBundles().filter((b) =>
    isAuxiliaryVerbBundleEnabled(rules, b.bundleId),
  ).length;
}

/**
 * ④ 검수에 넣을지 — 묶음이 일부만 켜져 있어도 켠 항목은 돈다.
 * (묶음 3개가 모두 부분 켜짐이면 countAuxiliaryVerbBundlesActive는 0이라 ④가 빠졌다.)
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
export function hasEnabledAuxiliaryVerbRules(rules) {
  return (rules ?? []).some((r) => {
    if (r.patternKind !== 'auxiliary-verb' || r.enabled !== true) return false;
    if (r.auxNonAeoGate) return false;
    const itemId = r.bonBojoItemId?.trim();
    if (!itemId) return true;
    if (isBonBojoLogicOnlyItem(itemId)) return false;
    if (isBonBojoGateOnlyItem(itemId) || isBonBojoNonAeoAuxItem(itemId)) {
      return false;
    }
    return true;
  });
}
