import { buildAuxiliaryVerbFindRules, buildLongCompoundSplitRules } from './auxiliaryVerbPattern.js';
import {
  getBonBojoGroups,
  bonBojoDisplayLabelForItem,
  bonBojoListItem,
  auxiliarySearchTailsFromBonBojoItem,
  isBonBojoLogicOnlyItem,
  isBonBojoGateOnlyItem,
  isBonBojoNonAeoAuxItem,
  isBonBojoRequiredItem,
  listBonBojoBundleDefinitions,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
  BON_BOJO_NON_AEO_SPACE_ID,
  BON_BOJO_NON_AEO_SPACE_LABEL,
} from './bonBojoRules.js';
import { encodeSpacesVisible } from './spaceVisibleText.js';

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @returns {Map<string, boolean>}
 */
function enabledByItemIdFromRules(rules) {
  /** @type {Map<string, boolean>} */
  const map = new Map();
  for (const r of rules) {
    if (r.patternKind !== 'auxiliary-verb') continue;
    const id = r.bonBojoItemId?.trim();
    if (!id) continue;
    if (r.enabled === true) map.set(id, true);
    else if (!map.has(id)) map.set(id, false);
  }
  return map;
}

/**
 * 같은 UI 묶음에서 이미 켜진 item만 알고 있으면, 새로 생긴 형제 item도 켠다.
 * (보이다 추가 후 3음절만 on인 저장 → 마스터 체크가 풀리는 것 방지)
 * @param {Map<string, boolean>} enabledByItem
 */
function inheritEnabledForNewBundleItems(enabledByItem) {
  for (const bundle of listBonBojoBundleDefinitions()) {
    const known = bundle.itemIds.filter((id) => enabledByItem.has(id));
    if (known.length === 0) continue;
    if (!known.every((id) => enabledByItem.get(id) === true)) continue;
    for (const id of bundle.itemIds) {
      if (!enabledByItem.has(id)) enabledByItem.set(id, true);
    }
  }
}

/**
 * 다른 본조 항목의 띄움 stem(`져 주`)만 — 3음절 복합어 칸 1차 찾기용.
 * 지다·하다(붙여쓰기 필수) stem은 넣지 않는다 — 붙여 쓴 올바른 형태를 띄우라고 올리지 않기 위함.
 */
function spacedStemsFromGroups() {
  /** @type {string[]} */
  const stems = [];
  for (const group of getBonBojoGroups()) {
    for (const item of group.items) {
      if (item.id === BON_BOJO_LONG_COMPOUND_SPLIT_ID) continue;
      if (isBonBojoGateOnlyItem(item.id)) continue;
      if (isBonBojoRequiredItem(item.id)) continue;
      for (const tail of auxiliarySearchTailsFromBonBojoItem(item)) {
        const parts = String(tail ?? '')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        if (parts.length === 2) stems.push(`${parts[0]} ${parts[1]}`);
      }
    }
  }
  return [...new Set(stems)];
}

/**
 * 본조 규칙을 시트 stems에서 매번 재생성 — 저장된 옛 find·tailWord(해왔 등)로 오다만 0건인 문제 방지
 * @param {import('./ruleTypes.js').Rule[]} nonAux
 * @param {Map<string, boolean>} enabledByItem
 */
function rebuildAuxiliaryVerbRulesFromSheet(nonAux, enabledByItem) {
  /** @type {import('./ruleTypes.js').Rule[]} */
  const aux = [];
  const spacedStems = spacedStemsFromGroups();

  for (const group of getBonBojoGroups()) {
    for (const item of group.items) {
      const itemId = item.id;
      const listLabel =
        item.displayLabel?.trim() ||
        bonBojoDisplayLabelForItem(itemId) ||
        encodeSpacesVisible(item.label);
      const listTip = String(bonBojoListItem(itemId)?.tip ?? '').trim();

      const logicOnly = isBonBojoLogicOnlyItem(itemId);
      const gateOnly = isBonBojoGateOnlyItem(itemId);
      // 비아/어 게이트·말다: 맞춤법 띄어쓰기 폴더가 대신하므로 ④에서는 끈다.
      // 나머지 본조는 키가 없으면 기본 켬, 사용자가 끈 값은 유지.
      const enabled = logicOnly
        ? true
        : gateOnly || isBonBojoNonAeoAuxItem(itemId)
          ? false
          : enabledByItem.has(itemId)
            ? enabledByItem.get(itemId) === true
            : true;

      if (gateOnly) {
        aux.push({
          enabled: Boolean(enabled),
          pattern: 'regex',
          patternKind: 'auxiliary-verb',
          bonBojoItemId: BON_BOJO_NON_AEO_SPACE_ID,
          auxNonAeoGate: true,
          // 1차 엔진에 안 넣음(useRuleCheck 필터). enabled 토글용 자리만.
          find: '(?![\\s\\S])',
          replace: '$0',
          tailWord: BON_BOJO_NON_AEO_SPACE_ID,
          label: listLabel || BON_BOJO_NON_AEO_SPACE_LABEL,
          tip: '본용언 연결이 -아/-어가 아니면 보조용언을 띄어 씁니다.',
        });
        continue;
      }

      if (itemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID) {
        for (const row of buildLongCompoundSplitRules(spacedStems)) {
          aux.push({
            ...row,
            enabled: Boolean(enabled),
            label: listLabel || BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
            bonBojoItemId: itemId,
            ...(listTip ? { tip: listTip } : {}),
          });
        }
        continue;
      }

      for (const tail of auxiliarySearchTailsFromBonBojoItem(item)) {
        for (const row of buildAuxiliaryVerbFindRules(tail)) {
          aux.push({
            ...row,
            enabled: Boolean(enabled),
            label: listLabel,
            bonBojoItemId: itemId,
            ...(listTip ? { tip: listTip } : {}),
          });
        }
      }
    }
  }

  return [...nonAux, ...aux];
}

/**
 * @param {import('./ruleTypes.js').Rule[]} customRules
 * @param {{ resetEnabledToDefault?: boolean }} [options]
 * @returns {import('./ruleTypes.js').Rule[]}
 */
export function ensureDefaultAuxiliaryVerbs(customRules, options = {}) {
  const rules = [...(customRules ?? [])];
  const nonAux = rules.filter((r) => r.patternKind !== 'auxiliary-verb');
  const enabledByItem = options.resetEnabledToDefault
    ? new Map()
    : enabledByItemIdFromRules(rules);
  inheritEnabledForNewBundleItems(enabledByItem);
  let next = rebuildAuxiliaryVerbRulesFromSheet(nonAux, enabledByItem);

  return applyBonBojoDisplayLabels(
    forceRetiredNonAeoAuxiliaryDisabled(forceLogicOnlyAuxiliaryEnabled(next)),
  );
}

/**
 * ④ 시트 기본값과 같은 본조 규칙은 저장하지 않는다.
 * 사용자가 켠·끈 항목만 남기고, 본조가 아닌 규칙은 그대로 둔다.
 * @param {import('./ruleTypes.js').Rule[]} customRules
 * @returns {import('./ruleTypes.js').Rule[]}
 */
export function compactCustomRulesForStorage(customRules) {
  const rules = customRules ?? [];
  /** @type {import('./ruleTypes.js').Rule[]} */
  const kept = [];
  for (const rule of rules) {
    if (rule.patternKind !== 'auxiliary-verb') {
      kept.push(rule);
      continue;
    }
    if (!String(rule.bonBojoItemId ?? '').trim()) kept.push(rule);
  }
  const actualEnabled = enabledByItemIdFromRules(
    ensureDefaultAuxiliaryVerbs(rules),
  );
  const defaultEnabled = enabledByItemIdFromRules(
    ensureDefaultAuxiliaryVerbs([]),
  );
  const ids = new Set([...actualEnabled.keys(), ...defaultEnabled.keys()]);
  for (const id of ids) {
    const actual = actualEnabled.get(id) === true;
    const fallback = defaultEnabled.get(id) === true;
    if (actual === fallback) continue;
    kept.push({
      enabled: actual,
      find: '',
      replace: '',
      patternKind: 'auxiliary-verb',
      bonBojoItemId: id,
    });
  }
  return kept;
}

/**
 * 비아/어 줄(말다·게이트)은 2026-11-19부터 본조 탭에서 검사하지 않는다.
 * 옛 저장에 켜져 있어도 끈다 — 맞춤법 탭 「띄어쓰기」 폴더가 대신 낸다.
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
function forceRetiredNonAeoAuxiliaryDisabled(rules) {
  return rules.map((r) => {
    if (r.patternKind !== 'auxiliary-verb') return r;
    const itemId = r.bonBojoItemId?.trim();
    if (!itemId) return r;
    if (isBonBojoGateOnlyItem(itemId) || isBonBojoNonAeoAuxItem(itemId)) {
      return r.enabled === false ? r : { ...r, enabled: false };
    }
    return r;
  });
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
function forceLogicOnlyAuxiliaryEnabled(rules) {
  return rules.map((r) => {
    if (r.patternKind !== 'auxiliary-verb') return r;
    const itemId = r.bonBojoItemId?.trim();
    if (itemId && isBonBojoLogicOnlyItem(itemId)) return { ...r, enabled: true };
    return r;
  });
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
function applyBonBojoDisplayLabels(rules) {
  return rules.map((r) => {
    if (r.patternKind !== 'auxiliary-verb' || !r.bonBojoItemId) return r;
    const display = bonBojoDisplayLabelForItem(r.bonBojoItemId);
    if (!display) return r;
    return { ...r, label: display };
  });
}
