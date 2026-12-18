import { addManualFindingToGroups, manualGlyphShape } from './findingsSink.js';
import { checkIdFromOrigin } from './manualCheckOrigin.js';
import { MANUAL_SOURCE } from './types.js';

/**
 * @typedef {{
 *   pageNum: number,
 *   start: number,
 *   end: number,
 *   matchedText: string,
 *   replace: string,
 *   tip?: string,
 *   source?: 'manual',
 *   manuscript?: string,
 *   fromUnify?: true,
 *   checkId?: 'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify',
 *   unifyGroupCount?: number,
 *   unifySeriesLabel?: string,
 *   itemIndexes?: number[],
 *   highlightRound?: true,
 * }} StoredManualFinding
 * `manuscript`는 항목을 만든 원고(PDF 파일명). 없는 옛 항목은 어느 원고에도 불러오지 않는다.
 */

/**
 * @param {unknown} raw
 * @returns {StoredManualFinding[]}
 */
export function normalizeManualFindings(raw) {
  if (!Array.isArray(raw)) return [];
  /** @type {StoredManualFinding[]} */
  const out = [];
  const seen = new Set();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const matchedText = String(
      /** @type {{ matchedText?: unknown }} */ (row).matchedText ?? '',
    );
    if (!matchedText) continue;
    const pageNum = Number(/** @type {{ pageNum?: unknown }} */ (row).pageNum);
    const start = Number(/** @type {{ start?: unknown }} */ (row).start);
    if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
    const endRaw = Number(/** @type {{ end?: unknown }} */ (row).end);
    const end =
      Number.isFinite(endRaw) && endRaw > start
        ? Math.floor(endRaw)
        : Math.floor(start) + matchedText.length;
    const replace = String(
      /** @type {{ replace?: unknown }} */ (row).replace ?? '',
    );
    const tip = String(/** @type {{ tip?: unknown }} */ (row).tip ?? '').trim();
    const manuscript = String(
      /** @type {{ manuscript?: unknown }} */ (row).manuscript ?? '',
    ).trim();
    const key = `${manuscript}\0${Math.floor(pageNum)}\0${Math.floor(start)}\0${matchedText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    /** @type {StoredManualFinding} */
    const next = {
      pageNum: Math.floor(pageNum),
      start: Math.floor(start),
      end,
      matchedText,
      replace,
      source: MANUAL_SOURCE,
    };
    if (tip) next.tip = tip;
    if (manuscript) next.manuscript = manuscript;
    if (/** @type {{ fromUnify?: unknown }} */ (row).fromUnify === true) {
      next.fromUnify = true;
    }
    const checkId = checkIdFromOrigin(row);
    if (checkId) next.checkId = checkId;
    const unifyGroupCount = Number(
      /** @type {{ unifyGroupCount?: unknown }} */ (row).unifyGroupCount,
    );
    if (Number.isFinite(unifyGroupCount) && unifyGroupCount > 0) {
      next.unifyGroupCount = Math.floor(unifyGroupCount);
    }
    const unifySeriesLabel = String(
      /** @type {{ unifySeriesLabel?: unknown }} */ (row).unifySeriesLabel ?? '',
    ).trim();
    if (unifySeriesLabel) next.unifySeriesLabel = unifySeriesLabel;
    Object.assign(next, manualGlyphShape(row));
    out.push(next);
  }
  return out;
}

/**
 * @param {import('../ruleEngine.js').GroupedResult[] | null | undefined} groups
 * @param {string} [manuscript] 항목에 붙일 원고(PDF 파일명)
 * @returns {StoredManualFinding[]}
 */
export function serializeManualGroups(groups, manuscript = '') {
  const owner = String(manuscript ?? '').trim();
  /** @type {StoredManualFinding[]} */
  const rows = [];
  for (const group of groups ?? []) {
    for (const inst of group.instances ?? []) {
      const matchedText = String(inst.matchedText ?? inst.find ?? '');
      if (!matchedText) continue;
      const pageNum = Number(inst.pageNum);
      const start = Number(inst.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const replace = String(
        inst.suggestedText ?? inst.replace ?? group.replace ?? '',
      );
      const tip = String(inst.tip ?? group.tip ?? '').trim();
      /** @type {StoredManualFinding} */
      const row = {
        pageNum: Math.floor(pageNum),
        start: Math.floor(start),
        end: Math.floor(start) + matchedText.length,
        matchedText,
        replace,
        source: MANUAL_SOURCE,
      };
      if (tip) row.tip = tip;
      if (owner) row.manuscript = owner;
      if (inst.fromUnify === true || group.fromUnify === true) {
        row.fromUnify = true;
      }
      const checkId = checkIdFromOrigin({
        ...inst,
        ...group,
        fromUnify: inst.fromUnify === true || group.fromUnify === true,
      });
      if (checkId) row.checkId = checkId;
      const unifyGroupCount = Number(
        inst.unifyGroupCount ?? group.unifyGroupCount,
      );
      if (Number.isFinite(unifyGroupCount) && unifyGroupCount > 0) {
        row.unifyGroupCount = Math.floor(unifyGroupCount);
      }
      const unifySeriesLabel = String(
        inst.unifySeriesLabel ?? group.unifySeriesLabel ?? '',
      ).trim();
      if (unifySeriesLabel) row.unifySeriesLabel = unifySeriesLabel;
      Object.assign(row, manualGlyphShape(inst));
      rows.push(row);
    }
  }
  return rows;
}

/**
 * @param {unknown} raw
 * @param {string} [manuscript] 주면 이 원고에서 만든 항목만 올린다. 생략하면 전부.
 * @returns {import('../ruleEngine.js').GroupedResult[]}
 */
export function hydrateManualGroups(raw, manuscript) {
  const owner = manuscript === undefined ? null : String(manuscript).trim();
  let groups = [];
  for (const manual of normalizeManualFindings(raw)) {
    if (owner !== null && (!owner || manual.manuscript !== owner)) continue;
    groups = addManualFindingToGroups(groups, manual);
  }
  return groups;
}

/**
 * 저장본에서 이 원고 항목만 현재 항목으로 바꾼다. 다른 원고·옛 항목은 그대로 둔다.
 * @param {unknown} saved
 * @param {string} manuscript
 * @param {StoredManualFinding[]} current serializeManualGroups(groups, manuscript) 결과
 * @returns {StoredManualFinding[]}
 */
export function mergeManualFindingsForManuscript(saved, manuscript, current) {
  const owner = String(manuscript ?? '').trim();
  const others = normalizeManualFindings(saved).filter(
    (row) => row.manuscript !== owner,
  );
  return normalizeManualFindings([...others, ...current]);
}

/** @param {unknown} raw */
export function countStoredManualFindings(raw) {
  return normalizeManualFindings(raw).length;
}

/**
 * @param {unknown} raw
 * @param {{ pageNum?: number, start?: number, index?: number } | null | undefined} target
 */
export function removeStoredManualFinding(raw, target) {
  const pageNum = Number(target?.pageNum);
  const start = Number(target?.start ?? target?.index);
  if (!Number.isFinite(pageNum) || !Number.isFinite(start)) {
    return normalizeManualFindings(raw);
  }
  const owner = String(
    /** @type {{ manuscript?: unknown }} */ (target)?.manuscript ?? '',
  ).trim();
  return normalizeManualFindings(raw).filter(
    (row) =>
      !(
        row.pageNum === pageNum &&
        row.start === start &&
        (row.manuscript ?? '') === owner
      ),
  );
}

/**
 * @param {unknown} a
 * @param {unknown} b
 */
export function manualFindingsEqual(a, b) {
  return (
    JSON.stringify(normalizeManualFindings(a)) ===
    JSON.stringify(normalizeManualFindings(b))
  );
}
