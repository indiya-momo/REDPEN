import {
  MANUAL_CATEGORY,
  MANUAL_PATTERN_KIND,
  MANUAL_SOURCE,
} from './types.js';
import { checkIdFromOrigin } from './manualCheckOrigin.js';

/**
 * @param {string} find
 * @param {string} replace
 */
export function manualGroupKey(find, replace) {
  return `manual-add:${find}\0${replace}`;
}

/**
 * 같은 말 묶음(공백·줄바꿈만 다른 원문 포함).
 * @param {string} find
 * @param {string} replace
 */
export function unifyManualListKey(find, replace) {
  return `${String(find ?? '').replace(/\s+/g, '')}\0${String(replace ?? '').trim()}`;
}

/**
 * 목차 타원과 같은 글자 칸. 없으면 빈 객체.
 * @param {{ itemIndexes?: unknown, highlightRound?: unknown } | null | undefined} source
 * @returns {{ itemIndexes?: number[], highlightRound?: true }}
 */
export function manualGlyphShape(source) {
  const raw = source?.itemIndexes;
  const itemIndexes = Array.isArray(raw)
    ? raw.filter((n) => Number.isInteger(n) && n >= 0)
    : [];
  /** @type {{ itemIndexes?: number[], highlightRound?: true }} */
  const shape = {};
  if (itemIndexes.length) shape.itemIndexes = itemIndexes;
  if (source?.highlightRound === true) shape.highlightRound = true;
  return shape;
}

/**
 * 수정 리스트에 같은 자리(쪽·시작)가 있으면 원래 발견은 개수·레이어에서 뺀다.
 * @param {{ pageNum?: number, index?: number, manual?: boolean } | null | undefined} inst
 * @param {import('../ruleEngine.js').GroupedResult[] | null | undefined} manualGroups
 */
function findingSpan(row) {
  const start = Number(row?.index);
  if (!Number.isFinite(start)) return null;
  const len = String(row?.matchedText ?? row?.find ?? '').length;
  const endRaw = Number(row?.end);
  const end =
    Number.isFinite(endRaw) && endRaw > start
      ? endRaw
      : start + len;
  return { start, end, len };
}

export function coveredByManualFinding(inst, manualGroups) {
  if (!inst || inst.manual) return false;
  const pageNum = Number(inst.pageNum);
  const index = Number(inst.index);
  if (!Number.isFinite(pageNum) || !Number.isFinite(index)) return false;
  const instSpan = findingSpan(inst);
  for (const group of manualGroups ?? []) {
    for (const row of group.instances ?? []) {
      if (Number(row.pageNum) !== pageNum) continue;
      const rowIndex = Number(row.index);
      if (!Number.isFinite(rowIndex)) continue;
      if (rowIndex === index) return true;
      const rowSpan = findingSpan(row);
      if (
        instSpan &&
        rowSpan &&
        instSpan.len > 0 &&
        rowSpan.len > 0 &&
        instSpan.start < rowSpan.end &&
        rowSpan.start < instSpan.end
      ) {
        return true;
      }
    }
  }
  return false;
}

/** 수정 리스트 버튼 건수 — 카드가 아니라 인스턴스. */
export function countManualInstances(groups) {
  let n = 0;
  for (const group of groups ?? []) {
    n += group.instances?.length ?? 0;
  }
  return n;
}

/**
 * @param {import('./types.js').ManualFinding} manual
 * @returns {import('../ruleEngine.js').MatchInstance}
 */
export function manualFindingToInstance(manual) {
  const find = String(manual.matchedText ?? '');
  const replace = String(manual.replace ?? '');
  const checkId = checkIdFromOrigin(manual);
  return {
    find,
    replace,
    matchedText: find,
    suggestedText: replace,
    pageNum: manual.pageNum,
    index: manual.start,
    manual: true,
    tip: manual.tip,
    ...(manual.fromUnify === true ? { fromUnify: true } : {}),
    ...(Number.isFinite(Number(manual.unifyGroupCount)) &&
    Number(manual.unifyGroupCount) > 0
      ? { unifyGroupCount: Math.floor(Number(manual.unifyGroupCount)) }
      : {}),
    ...(checkId ? { checkId } : {}),
    ...(String(manual.unifySeriesLabel ?? '').trim()
      ? { unifySeriesLabel: String(manual.unifySeriesLabel).trim() }
      : {}),
    ...manualGlyphShape(manual),
  };
}

/**
 * 엔진 밖에서 수동 발견을 기존 GroupedResult 목록에 합친다.
 * @param {import('../ruleEngine.js').GroupedResult[]} groups
 * @param {import('./types.js').ManualFinding} manual
 * @returns {import('../ruleEngine.js').GroupedResult[]}
 */
export function addManualFindingToGroups(groups, manual) {
  const find = String(manual?.matchedText ?? '');
  if (!find) return groups ?? [];
  const replace = String(manual.replace ?? '');
  const inst = manualFindingToInstance({
    ...manual,
    matchedText: find,
    replace,
    source: MANUAL_SOURCE,
  });
  const key = manualGroupKey(find, replace);
  const prev = groups ?? [];
  const next = prev.map((group) => ({
    ...group,
    instances: [...(group.instances ?? [])],
  }));
  const at = next.findIndex(
    (group) =>
      group.category === MANUAL_CATEGORY &&
      group.cautionId === key,
  );
  if (at >= 0) {
    const already = next[at].instances.some(
      (row) => row.pageNum === inst.pageNum && row.index === inst.index,
    );
    if (already) return groups ?? [];
    next[at].instances.push(inst);
    if (manual.fromUnify === true) next[at].fromUnify = true;
    if (inst.unifySeriesLabel) {
      next[at].unifySeriesLabel = inst.unifySeriesLabel;
    }
    if (inst.unifyGroupCount) {
      const prev = Number(next[at].unifyGroupCount) || 0;
      if (inst.unifyGroupCount > prev) {
        next[at].unifyGroupCount = inst.unifyGroupCount;
      }
    }
    return next;
  }
  next.push({
    find,
    replace,
    label: replace ? `${find} → ${replace}` : find,
    category: MANUAL_CATEGORY,
    patternKind: MANUAL_PATTERN_KIND,
    cautionId: key,
    tip: String(manual.tip ?? '').trim(),
    instances: [inst],
    ...(manual.fromUnify === true ? { fromUnify: true } : {}),
    ...(inst.unifySeriesLabel
      ? { unifySeriesLabel: inst.unifySeriesLabel }
      : {}),
    ...(inst.unifyGroupCount
      ? { unifyGroupCount: inst.unifyGroupCount }
      : {}),
  });
  return next;
}

/**
 * 수동 인스턴스 하나 제거. 그룹이 비면 그룹도 뺀다.
 * @param {import('../ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, index?: number } | null | undefined} inst
 * @returns {import('../ruleEngine.js').GroupedResult[]}
 */
export function removeManualInstance(groups, inst) {
  const pageNum = Number(inst?.pageNum);
  const index = Number(inst?.index);
  if (!Number.isFinite(pageNum) || !Number.isFinite(index)) {
    return groups ?? [];
  }
  /** @type {import('../ruleEngine.js').GroupedResult[]} */
  const next = [];
  for (const group of groups ?? []) {
    if (group.category !== MANUAL_CATEGORY) {
      next.push(group);
      continue;
    }
    const instances = (group.instances ?? []).filter(
      (row) => !(row.pageNum === pageNum && row.index === index),
    );
    if (instances.length === 0) continue;
    next.push({ ...group, instances });
  }
  return next;
}

/**
 * 같은 말 묶음(첫 등장 한 줄)을 통째로 뺀다.
 * @param {import('../ruleEngine.js').GroupedResult[]} groups
 * @param {{ matchedText?: string, find?: string, suggestedText?: string, replace?: string } | null | undefined} inst
 * @returns {import('../ruleEngine.js').GroupedResult[]}
 */
export function removeManualUnifyBundle(groups, inst) {
  const key = unifyManualListKey(
    inst?.matchedText ?? inst?.find,
    inst?.suggestedText ?? inst?.replace,
  );
  if (!key || key === '\0') return groups ?? [];
  /** @type {import('../ruleEngine.js').GroupedResult[]} */
  const next = [];
  for (const group of groups ?? []) {
    if (group.category !== MANUAL_CATEGORY) {
      next.push(group);
      continue;
    }
    const instances = (group.instances ?? []).filter((row) => {
      const rowKey = unifyManualListKey(
        row.matchedText ?? row.find ?? group.find,
        row.suggestedText ?? row.replace ?? group.replace,
      );
      return rowKey !== key;
    });
    if (instances.length === 0) continue;
    next.push({ ...group, instances });
  }
  return next;
}
