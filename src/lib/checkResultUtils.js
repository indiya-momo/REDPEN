import { SPELLING_RULES_FP } from './builtInRules.js';
import { CAUTION_RULES_FP } from './cautionRules.js';
import {
  BON_BOJO_DIRECTION,
  BON_BOJO_UI_GROUP,
  bonBojoChecklistOrderKey,
  bonBojoDictCompoundExceptForItemId,
  bonBojoDirectionForItemId,
  bonBojoListItem,
  bonBojoUiGroupForItemId,
} from './bonBojoRules.js';
import { findNonAeoAuxSpacingHits } from './nonAeoAuxSpacing.js';
import { ruleDisplayLabel } from './regexFromFind.js';
import { isAuxiliaryResultPatternKind } from './auxiliaryVerbPairUnify.js';

/** 일관성 결과 목록 — 발견 0건이어도 표시 */
const CONSISTENCY_LIST_PATTERN_KINDS = new Set([
  'compound-find',
  'compound-tail',
  'compound-spacing',
  'phrase-slot-find',
  'auxiliary-verb',
]);

/** @param {import('./ruleTypes.js').Rule} rule */
function isConsistencyListRule(rule) {
  return CONSISTENCY_LIST_PATTERN_KINDS.has(rule.patternKind ?? '');
}

/** @param {import('./ruleTypes.js').Rule} rule */
function shouldShowZeroFindGroup(rule) {
  return (
    isConsistencyListRule(rule) && rule.patternKind !== 'auxiliary-verb'
  );
}

/** @param {{ find: string, replace: string }} row */
function consistencyResultKey(row) {
  return `${row.find}\0${row.replace}`;
}

/**
 * @param {{
 *   spellingRulesFingerprint?: string,
 *   cautionRulesFingerprint?: string,
 *   groupedResults?: unknown[],
 *   consistencyGroupedResults?: unknown[],
 * }} saved
 */
export function restoreCheckResults(saved) {
  const rulesMatch =
    saved.spellingRulesFingerprint === SPELLING_RULES_FP &&
    saved.cautionRulesFingerprint === CAUTION_RULES_FP;
  const spelling = rulesMatch ? (saved.groupedResults ?? []) : [];
  const rawConsistency = saved.consistencyGroupedResults ?? [];
  const tocFromLegacy = rawConsistency.filter(
    (g) => g?.patternKind === 'toc-body',
  );
  const consistency = rawConsistency.filter((g) => g?.patternKind !== 'toc-body');
  const tocBody =
    (saved.tocBodyGroupedResults?.length ?? 0) > 0
      ? saved.tocBodyGroupedResults
      : tocFromLegacy;
  const staleRules = !rulesMatch && (saved.groupedResults?.length ?? 0) > 0;
  return { spelling, consistency, tocBody, staleRules };
}

/** @param {import('./ruleEngine.js').GroupedResult} group */
export function groupKey(group) {
  if (group.cautionId) return `caution:${group.cautionId}`;
  if (
    group.patternKind === 'auxiliary-verb' &&
    group.groupDisplayLabel?.trim()
  ) {
    return `auxiliary-item:${group.groupDisplayLabel.trim()}`;
  }
  return `${group.find}\0${group.replace}`;
}

/** @typedef {'spelling' | 'consistency' | 'toc-body'} ResultSource */

/** @param {ResultSource} source */
/** @param {import('./ruleEngine.js').GroupedResult} group */
export function resultVisibilityKey(source, group) {
  return `${source}:${groupKey(group)}`;
}

/**
 * @typedef {Object} ResultVisibilityState
 * @property {Record<string, true>} hiddenGroups
 * @property {Record<string, Record<string, true>>} hiddenInstances
 */

/** @returns {ResultVisibilityState} */
export function emptyResultVisibilityState() {
  return { hiddenGroups: {}, hiddenInstances: {} };
}

/** @param {import('./ruleEngine.js').MatchInstance} inst */
export function instanceVisibilityKey(inst) {
  return `${inst.pageNum}:${inst.index}:${inst.matchedText}`;
}

/**
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @returns {ResultVisibilityState}
 */
export function normalizeResultVisibilityState(visibility) {
  if (
    visibility &&
    typeof visibility === 'object' &&
    'hiddenGroups' in visibility &&
    'hiddenInstances' in visibility
  ) {
    return /** @type {ResultVisibilityState} */ (visibility);
  }
  /** @type {Record<string, boolean>} */
  const legacy = visibility && typeof visibility === 'object' ? visibility : {};
  /** @type {Record<string, true>} */
  const hiddenGroups = {};
  for (const [key, val] of Object.entries(legacy)) {
    if (val === false) hiddenGroups[key] = true;
  }
  return { hiddenGroups, hiddenInstances: {} };
}

/**
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleEngine.js').MatchInstance} inst
 */
export function isInstanceVisible(visibility, source, group, inst) {
  const state = normalizeResultVisibilityState(visibility);
  const gKey = resultVisibilityKey(source, group);
  if (state.hiddenGroups[gKey]) return false;
  const iKey = instanceVisibilityKey(inst);
  return !state.hiddenInstances[gKey]?.[iKey];
}

/**
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @returns {'visible' | 'partial' | 'hidden'}
 */
export function getGroupVisibilityMode(visibility, source, group) {
  const state = normalizeResultVisibilityState(visibility);
  const gKey = resultVisibilityKey(source, group);
  if (state.hiddenGroups[gKey]) return 'hidden';
  const { instances } = group;
  if (!instances.length) return 'visible';
  const visibleCount = instances.filter((inst) =>
    isInstanceVisible(state, source, group, inst),
  ).length;
  if (visibleCount === 0) return 'hidden';
  if (visibleCount < instances.length) return 'partial';
  return 'visible';
}

/**
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
export function isResultGroupVisible(visibility, source, group) {
  return getGroupVisibilityMode(visibility, source, group) !== 'hidden';
}

/**
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
export function countVisibleInstances(visibility, source, group) {
  return group.instances.filter((inst) =>
    isInstanceVisible(visibility, source, group, inst),
  ).length;
}

/**
 * @param {ResultVisibilityState} state
 * @param {ResultSource} source
 */
export function clearVisibilityForSource(state, source) {
  const prefix = `${source}:`;
  const next = {
    hiddenGroups: { ...state.hiddenGroups },
    hiddenInstances: { ...state.hiddenInstances },
  };
  for (const key of Object.keys(next.hiddenGroups)) {
    if (key.startsWith(prefix)) delete next.hiddenGroups[key];
  }
  for (const key of Object.keys(next.hiddenInstances)) {
    if (key.startsWith(prefix)) delete next.hiddenInstances[key];
  }
  return next;
}

/**
 * @param {ResultVisibilityState} state
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
export function clearVisibilityForGroup(state, source, group) {
  const gKey = resultVisibilityKey(source, group);
  const next = {
    hiddenGroups: { ...state.hiddenGroups },
    hiddenInstances: { ...state.hiddenInstances },
  };
  delete next.hiddenGroups[gKey];
  delete next.hiddenInstances[gKey];
  return next;
}

/**
 * @param {ResultVisibilityState} state
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
export function toggleGroupVisibilityState(state, source, group) {
  const mode = getGroupVisibilityMode(state, source, group);
  const gKey = resultVisibilityKey(source, group);
  const next = {
    hiddenGroups: { ...state.hiddenGroups },
    hiddenInstances: { ...state.hiddenInstances },
  };
  if (mode === 'visible') {
    next.hiddenGroups[gKey] = true;
    delete next.hiddenInstances[gKey];
    return next;
  }
  delete next.hiddenGroups[gKey];
  delete next.hiddenInstances[gKey];
  return next;
}

/**
 * @param {ResultVisibilityState} state
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleEngine.js').MatchInstance} inst
 */
export function toggleInstanceVisibilityState(state, source, group, inst) {
  const gKey = resultVisibilityKey(source, group);
  const iKey = instanceVisibilityKey(inst);
  const next = {
    hiddenGroups: { ...state.hiddenGroups },
    hiddenInstances: { ...state.hiddenInstances },
  };
  delete next.hiddenGroups[gKey];
  const hidden = { ...(next.hiddenInstances[gKey] ?? {}) };
  if (hidden[iKey]) delete hidden[iKey];
  else hidden[iKey] = true;
  if (Object.keys(hidden).length === 0) delete next.hiddenInstances[gKey];
  else next.hiddenInstances[gKey] = hidden;
  return next;
}

/**
 * 같은 그룹 안 instance 묶음을 한꺼번에 표시/숨김.
 * 그룹 전체가 hiddenGroups면 개별 숨김으로 펼친 뒤, 지정 묶음만 맞춘다.
 * @param {ResultVisibilityState} state
 * @param {ResultSource} source
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleEngine.js').MatchInstance[]} instances
 * @param {boolean} visible
 */
export function setInstancesVisibilityState(
  state,
  source,
  group,
  instances,
  visible,
) {
  const gKey = resultVisibilityKey(source, group);
  const next = {
    hiddenGroups: { ...state.hiddenGroups },
    hiddenInstances: { ...state.hiddenInstances },
  };
  if (next.hiddenGroups[gKey]) {
    delete next.hiddenGroups[gKey];
    /** @type {Record<string, true>} */
    const allHidden = {};
    for (const inst of group.instances ?? []) {
      allHidden[instanceVisibilityKey(inst)] = true;
    }
    next.hiddenInstances[gKey] = allHidden;
  }
  const hidden = { ...(next.hiddenInstances[gKey] ?? {}) };
  for (const inst of instances ?? []) {
    const iKey = instanceVisibilityKey(inst);
    if (visible) delete hidden[iKey];
    else hidden[iKey] = true;
  }
  if (Object.keys(hidden).length === 0) delete next.hiddenInstances[gKey];
  else next.hiddenInstances[gKey] = hidden;
  return next;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} _groups
 * @param {ResultSource} _source
 */
export function defaultVisibilityForGroups(_groups, _source) {
  return emptyResultVisibilityState();
}

/**
 * 저장·복원용 — 빈 상태면 null(세션 payload 생략)
 * @param {ResultVisibilityState | Record<string, boolean> | null | undefined} visibility
 * @returns {ResultVisibilityState | null}
 */
export function serializeResultVisibility(visibility) {
  const state = normalizeResultVisibilityState(visibility);
  const hasGroups = Object.keys(state.hiddenGroups).length > 0;
  const hasInstances = Object.keys(state.hiddenInstances).length > 0;
  if (!hasGroups && !hasInstances) return null;
  return state;
}

/**
 * @param {unknown} raw
 * @returns {ResultVisibilityState}
 */
export function parseStoredResultVisibility(raw) {
  if (!raw || typeof raw !== 'object') return emptyResultVisibilityState();
  return normalizeResultVisibilityState(/** @type {ResultVisibilityState} */ (raw));
}

/**
 * 복원 시 없어진 그룹·instance 키 제거
 * @param {ResultVisibilityState} state
 * @param {import('./ruleEngine.js').GroupedResult[]} spellingResults
 * @param {import('./ruleEngine.js').GroupedResult[]} consistencyResults
 */
export function pruneResultVisibility(state, spellingResults, consistencyResults) {
  const normalized = normalizeResultVisibilityState(state);
  /** @type {ResultVisibilityState} */
  const next = emptyResultVisibilityState();
  /** @type {{ source: ResultSource, group: import('./ruleEngine.js').GroupedResult }[]} */
  const rows = [
    ...spellingResults.map((group) => ({ source: /** @type {const} */ ('spelling'), group })),
    ...consistencyResults.map((group) => ({
      source: /** @type {const} */ ('consistency'),
      group,
    })),
  ];

  for (const { source, group } of rows) {
    const gKey = resultVisibilityKey(source, group);
    if (normalized.hiddenGroups[gKey]) {
      next.hiddenGroups[gKey] = true;
    }
    const hiddenInst = normalized.hiddenInstances[gKey];
    if (!hiddenInst) continue;
    for (const inst of group.instances) {
      const iKey = instanceVisibilityKey(inst);
      if (!hiddenInst[iKey]) continue;
      if (!next.hiddenInstances[gKey]) next.hiddenInstances[gKey] = {};
      next.hiddenInstances[gKey][iKey] = true;
    }
  }

  return next;
}

/**
 * @param {ResultVisibilityState} state
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {ResultSource} source
 */
export function pruneResultVisibilityForSource(state, results, source) {
  if (source === 'spelling') {
    return pruneResultVisibility(state, results, []);
  }
  if (source === 'consistency') {
    return pruneResultVisibility(state, [], results);
  }
  return pruneResultVisibilityForToc(state, results);
}

/**
 * @param {ResultVisibilityState} state
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 */
export function pruneResultVisibilityForToc(state, results) {
  const normalized = normalizeResultVisibilityState(state);
  /** @type {ResultVisibilityState} */
  const next = emptyResultVisibilityState();
  for (const group of results) {
    const gKey = resultVisibilityKey('toc-body', group);
    if (normalized.hiddenGroups[gKey]) {
      next.hiddenGroups[gKey] = true;
    }
    const hiddenInst = normalized.hiddenInstances[gKey];
    if (!hiddenInst) continue;
    for (const inst of group.instances) {
      const iKey = instanceVisibilityKey(inst);
      if (!hiddenInst[iKey]) continue;
      if (!next.hiddenInstances[gKey]) next.hiddenInstances[gKey] = {};
      next.hiddenInstances[gKey][iKey] = true;
    }
  }
  return next;
}

/** @param {import('./ruleEngine.js').MatchInstance} a */
/** @param {import('./ruleEngine.js').MatchInstance} b */
export function instancesMatch(a, b) {
  if (!a || !b) return false;
  if (
    a.pageNum !== b.pageNum ||
    a.matchedText !== b.matchedText ||
    a.find !== b.find ||
    a.replace !== b.replace
  ) {
    return false;
  }
  // 표기통일 B: itemIndexes가 있으면 index(합성값)보다 bbox 정체성을 우선
  if (
    Array.isArray(a.itemIndexes) &&
    Array.isArray(b.itemIndexes) &&
    a.itemIndexes.length &&
    b.itemIndexes.length
  ) {
    if (a.itemIndexes.length !== b.itemIndexes.length) return false;
    return a.itemIndexes.every((v, i) => v === b.itemIndexes[i]);
  }
  return a.index === b.index;
}

/**
 * 같은 자리(쪽·구간이 겹침)면 찾기·수정 리스트가 달라도 같은 키워드로 본다.
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} a
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} b
 */
export function instancesHighlightTogether(a, b) {
  if (instancesMatch(a, b)) return true;
  if (!a || !b) return false;
  if (Number(a.pageNum) !== Number(b.pageNum)) return false;
  const aStart = Number(a.index);
  const bStart = Number(b.index);
  if (!Number.isFinite(aStart) || !Number.isFinite(bStart)) return false;
  const aLen = Math.max(String(a.matchedText ?? a.find ?? '').length, 1);
  const bLen = Math.max(String(b.matchedText ?? b.find ?? '').length, 1);
  const aEndRaw = Number(a.end);
  const bEndRaw = Number(b.end);
  const aEnd =
    Number.isFinite(aEndRaw) && aEndRaw > aStart ? aEndRaw : aStart + aLen;
  const bEnd =
    Number.isFinite(bEndRaw) && bEndRaw > bStart ? bEndRaw : bStart + bLen;
  return aStart < bEnd && bStart < aEnd;
}

/** @param {import('./ruleEngine.js').GroupedResult[]} results */
/** @param {import('./ruleEngine.js').GroupedResult} group */
export function groupContainsInstance(group, inst) {
  return group.instances.some((i) => instancesMatch(i, inst));
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {import('./ruleEngine.js').MatchInstance | null} inst
 */
export function findActiveGroup(results, inst) {
  if (!inst) return null;
  const direct = results.find(
    (g) => g.find === inst.find && g.replace === inst.replace,
  );
  if (direct) return direct;
  return results.find((g) => groupContainsInstance(g, inst)) ?? null;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} spellingResults
 * @param {import('./ruleEngine.js').GroupedResult[]} consistencyResults
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @returns {'spelling' | 'consistency'}
 */
export function findResultSource(
  spellingResults,
  consistencyResults,
  inst,
  tocBodyResults = [],
) {
  if (spellingResults.some((g) => groupContainsInstance(g, inst))) {
    return 'spelling';
  }
  if (tocBodyResults.some((g) => groupContainsInstance(g, inst))) {
    return 'toc-body';
  }
  if (consistencyResults.some((g) => groupContainsInstance(g, inst))) {
    return 'consistency';
  }
  return 'spelling';
}

/**
 * 일관성 검사 — 활성 문자열/공통문자열 규칙 중 매칭이 없으면 instances=[] 그룹 추가
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {import('./ruleTypes.js').Rule[]} activeRules
 */
/** @param {import('./ruleTypes.js').Rule} rule */
function zeroFindGroupFromRule(rule) {
  return {
    find: rule.find,
    replace: rule.replace,
    label: ruleDisplayLabel(rule),
    category: 'consistency',
    ...(rule.patternKind ? { patternKind: rule.patternKind } : {}),
    ...(rule.patternKind === 'auxiliary-verb' && rule.tailWord
      ? {
          tailWord: rule.tailWord,
          ...(rule.label?.trim()
            ? { groupDisplayLabel: rule.label.trim() }
            : {}),
          ...(rule.bonBojoItemId?.trim()
            ? { bonBojoItemId: rule.bonBojoItemId.trim() }
            : {}),
        }
      : {}),
    instances: [],
  };
}

/**
 * 일관성 결과 정렬 — 1) 일관성 찾기(등록 순) 2) 본용언+보조용언(등록 순)
 * @param {import('./ruleTypes.js').Rule[]} activeRules
 * @returns {Map<string, { tier: 0 | 1, index: number }>}
 */
function buildConsistencyResultOrder(activeRules) {
  /** @type {Map<string, { tier: 0 | 1, index: number }>} */
  const order = new Map();
  let userIdx = 0;
  let auxIdx = 0;
  for (const rule of activeRules) {
    if (!rule.enabled || !isConsistencyListRule(rule)) continue;
    const key = consistencyResultKey(rule);
    if (order.has(key)) continue;
    const isAux = rule.patternKind === 'auxiliary-verb';
    order.set(key, {
      tier: isAux ? 1 : 0,
      index: isAux ? auxIdx++ : userIdx++,
    });
  }
  return order;
}

/** @param {import('./ruleEngine.js').GroupedResult} group */
/** @param {Map<string, { tier: 0 | 1, index: number }>} order */
function consistencyGroupSortRank(group, order) {
  const mapped = order.get(consistencyResultKey(group));
  if (mapped) return mapped;
  if (isAuxiliaryResultPatternKind(group.patternKind)) {
    return { tier: 1, index: Number.POSITIVE_INFINITY };
  }
  return { tier: 0, index: Number.POSITIVE_INFINITY };
}

/**
 * ④ 카드 묶음 순서 — 검수창과 같게 붙임 가능 → 붙임 필수 → 띄움 필수.
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
function bonBojoAuxResultOrderKey(group) {
  if (group?.patternKind !== 'auxiliary-verb') {
    return {
      group: Number.POSITIVE_INFINITY,
      item: Number.POSITIVE_INFINITY,
    };
  }
  return bonBojoChecklistOrderKey(group.bonBojoItemId);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {import('./ruleTypes.js').Rule[]} activeRules
 */
export function sortConsistencyGroupedResults(results, activeRules) {
  const order = buildConsistencyResultOrder(activeRules);
  return [...results].sort((a, b) => {
    const ra = consistencyGroupSortRank(a, order);
    const rb = consistencyGroupSortRank(b, order);
    if (ra.tier !== rb.tier) return ra.tier - rb.tier;
    if (ra.tier === 1) {
      const oa = bonBojoAuxResultOrderKey(a);
      const ob = bonBojoAuxResultOrderKey(b);
      if (oa.group !== ob.group) return oa.group - ob.group;
      if (oa.item !== ob.item) return oa.item - ob.item;
    }
    if (ra.index !== rb.index) return ra.index - rb.index;
    return (a.label ?? '').localeCompare(b.label ?? '', 'ko');
  });
}

/**
 * 본용언+보조용언 결과 — stem별 줄이 아니라 시트 11항목(displayLabel)당 1줄
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 */
function auxiliaryInstanceDedupeKey(inst) {
  const page = inst?.pageNum ?? 0;
  const index = inst?.index ?? 0;
  const text = String(inst?.matchedText ?? '').replace(/\s+/g, '');
  return `${page}\0${index}\0${text}`;
}

export function mergeAuxiliaryResultsByBonBojoItem(results) {
  /** @type {Map<string, import('./ruleEngine.js').GroupedResult>} */
  const merged = new Map();
  /** @type {Map<string, Set<string>>} */
  const seenByTag = new Map();
  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const rest = [];

  for (const g of results) {
    if (g.patternKind !== 'auxiliary-verb') {
      rest.push(g);
      continue;
    }
    const itemId = g.bonBojoItemId?.trim() || '';
    const labelTag =
      g.groupDisplayLabel?.trim() ||
      g.label?.trim() ||
      g.tailWord?.trim() ||
      '';
    const tag = itemId
      ? `bonBojoItemId:${itemId}`
      : labelTag
        ? `label:${labelTag}`
        : '';
    if (!tag) {
      rest.push(g);
      continue;
    }
    const display = labelTag || itemId;
    const existing = merged.get(tag);
    if (!existing) {
      const { tailWord: _dropTail, ...base } = g;
      const seen = new Set(
        (g.instances ?? []).map((inst) => auxiliaryInstanceDedupeKey(inst)),
      );
      seenByTag.set(tag, seen);
      const listTip = String(bonBojoListItem(itemId)?.tip ?? '').trim();
      const tip = String(g.tip ?? '').trim() || listTip;
      merged.set(tag, {
        ...base,
        find: `auxiliary-item:${display || tag}`,
        label: display || tag,
        groupDisplayLabel: display || tag,
        ...(itemId ? { bonBojoItemId: itemId } : {}),
        ...(tip ? { tip } : {}),
        instances: [...(g.instances ?? [])],
      });
      continue;
    }
    const seen = seenByTag.get(tag) ?? new Set();
    for (const inst of g.instances ?? []) {
      const key = auxiliaryInstanceDedupeKey(inst);
      if (seen.has(key)) continue;
      seen.add(key);
      existing.instances.push(inst);
    }
    seenByTag.set(tag, seen);
    if (!existing.bonBojoItemId && itemId) {
      existing.bonBojoItemId = itemId;
    }
    if (!String(existing.tip ?? '').trim()) {
      const listTip = String(bonBojoListItem(itemId)?.tip ?? '').trim();
      const tip = String(g.tip ?? '').trim() || listTip;
      if (tip) existing.tip = tip;
    }
  }

  return [...rest, ...merged.values()];
}

/**
 * ① 제47항(비아/어+보조) 구간과 겹치는 ④ 인스턴스를 뺀다. ①은 그대로 둔다.
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {readonly { pageNum?: number, text?: string }[]} [pageTexts]
 */
export function pruneAuxiliaryOverlappingNonAeoSpacing(results, pageTexts) {
  if (!pageTexts?.length) return results ?? [];
  /** @type {Map<number, { start: number, end: number }[]>} */
  const byPage = new Map();
  for (const page of pageTexts) {
    const n = Number(page?.pageNum);
    if (!Number.isFinite(n)) continue;
    const hits = findNonAeoAuxSpacingHits(String(page?.text ?? ''));
    byPage.set(
      n,
      hits.map((h) => ({
        start: h.index,
        end: h.index + String(h.matchedText ?? '').length,
      })),
    );
  }
  return (results ?? []).flatMap((g) => {
    if (g?.patternKind !== 'auxiliary-verb') return [g];
    const ranges = byPage.get(Number(g.instances?.[0]?.pageNum));
    const instances = (g.instances ?? []).filter((inst) => {
      const list = byPage.get(Number(inst.pageNum)) ?? ranges ?? [];
      if (!list.length) return true;
      const start = Number(inst.index) || 0;
      const end = start + String(inst.matchedText ?? '').length;
      return !list.some((r) => start < r.end && end > r.start);
    });
    if (!instances.length) return [];
    return [{ ...g, instances }];
  });
}

/**
 * 띄어쓰기 필수 줄 — 이미 띄운(올바른) 건은 빼고, 붙임→띄움 교정만 남긴다.
 * 붙여쓰기 필수 줄 — 이미 붙인 건은 빼고, 띄운 것만 남긴다.
 * 띄움 + dictCompoundExcept — 붙인 형태가 사전 등재 합성어면 뺀다.
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 */
export function pruneAuxiliarySpaceRequiredCorrectInstances(results) {
  return (results ?? []).flatMap((g) => {
    if (g?.patternKind !== 'auxiliary-verb') return [g];
    const ui = bonBojoUiGroupForItemId(g.bonBojoItemId);
    const direction = bonBojoDirectionForItemId(g.bonBojoItemId);
    const spaceRequired =
      g.auxSplitLongCompound ||
      g.auxNonAeoSpace ||
      ui === BON_BOJO_UI_GROUP.SPACE_REQUIRED ||
      ui === BON_BOJO_UI_GROUP.SPACE_REQUIRED_NON_AEO;
    const glueRequired =
      !spaceRequired &&
      (direction === BON_BOJO_DIRECTION.GLUE ||
        ui === BON_BOJO_UI_GROUP.GLUE_REQUIRED);
    if (!spaceRequired && !glueRequired) return [g];
    const dropDictCompound =
      spaceRequired && bonBojoDictCompoundExceptForItemId(g.bonBojoItemId);
    const instances = (g.instances ?? []).filter((inst) => {
      if (dropDictCompound && inst?.auxDictSolid) return false;
      const matched = String(inst?.matchedText ?? '');
      if (glueRequired) return Boolean(matched) && /\s/.test(matched);
      if (!matched || /\s/.test(matched)) return false;
      const suggested = String(inst?.suggestedText ?? '').trim();
      if (!suggested || !/\s/.test(suggested)) return false;
      return suggested.replace(/\s+/g, '') === matched.replace(/\s+/g, '');
    });
    if (!instances.length) return [];
    return [{ ...g, instances }];
  });
}

/**
 * 일관성 검사 결과 — 항목별 병합·0건 문자열 보강·정렬
 * 본+보는 발견이 있는 항목만 남긴다(다른 결과 카드와 동일).
 * @param {import('./ruleEngine.js').GroupedResult[]} grouped
 * @param {import('./ruleTypes.js').Rule[]} activeRules
 */
export function finalizeConsistencyCheckResults(grouped, activeRules) {
  return sortConsistencyGroupedResults(
    pruneAuxiliarySpaceRequiredCorrectInstances(
      mergeAuxiliaryResultsByBonBojoItem(
        mergeConsistencyZeroFindGroups(grouped, activeRules),
      ),
    ),
    activeRules,
  );
}

/**
 * 본+보 결과 — 발견 0건 줄은 제외하고 정렬만 유지한다.
 * @param {import('./ruleEngine.js').GroupedResult[]} results
 * @param {import('./ruleTypes.js').Rule[]} activeRules
 */
export function mergeAuxiliaryZeroFindByItem(results, activeRules) {
  return sortConsistencyGroupedResults(
    results.filter(
      (g) =>
        !isAuxiliaryResultPatternKind(g.patternKind) ||
        g.instances.length > 0,
    ),
    activeRules,
  );
}

export function mergeConsistencyZeroFindGroups(results, activeRules) {
  const merged = [...results];
  const seen = new Set(merged.map((g) => consistencyResultKey(g)));

  for (const rule of activeRules) {
    if (!rule.enabled) continue;
    if (!shouldShowZeroFindGroup(rule)) continue;

    const key = consistencyResultKey(rule);
    if (seen.has(key)) continue;
    seen.add(key);

    merged.push(zeroFindGroupFromRule(rule));
  }

  return sortConsistencyGroupedResults(merged, activeRules);
}
