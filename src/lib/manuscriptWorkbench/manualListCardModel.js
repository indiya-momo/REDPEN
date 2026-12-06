import { LAYOUT_MARK_LABELS } from '../layoutMark/layoutMarkTypes.js';
import { MANUAL_BADGE_LABEL } from './types.js';
import { formatSystemPageLabel } from '../printedPageDisplay.js';

export const MANUAL_LIST_REVIEW_STORAGE_KEY = 'indiya.manualList.reviewed.v1';

export const MANUAL_LIST_TABS = Object.freeze([
  { id: 'unreviewed', label: '미확인' },
  { id: 'reviewed', label: '확인함' },
  { id: 'all', label: '전체' },
]);

export const MANUAL_LIST_KIND_CHIPS = Object.freeze([
  { id: 'manual-add', label: MANUAL_BADGE_LABEL },
  { id: 'paraSplit', label: '줄바꿈' },
  { id: 'paraGap', label: '행갈이' },
  { id: 'indent', label: '들여쓰기' },
  { id: 'spelling', label: '맞춤법' },
]);

const LAYOUT_KIND_IDS = new Set(['paraSplit', 'paraGap', 'indent']);

function memoryStorage() {
  /** @type {Record<string, string>} */
  const store = {};
  return {
    getItem: (key) => (Object.hasOwn(store, key) ? store[key] : null),
    setItem: (key, value) => {
      store[key] = String(value);
    },
  };
}

function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return memoryStorage();
}

/**
 * @param {unknown} storage
 * @returns {{ getItem: (k: string) => string | null, setItem: (k: string, v: string) => void }}
 */
function asStorage(storage) {
  if (
    storage &&
    typeof storage.getItem === 'function' &&
    typeof storage.setItem === 'function'
  ) {
    return storage;
  }
  return defaultStorage();
}

/**
 * @param {string} scope
 * @param {unknown} [storage]
 * @returns {Record<string, boolean>}
 */
export function readReviewedMap(scope, storage) {
  const id = String(scope ?? '');
  if (!id) return {};
  try {
    const raw = asStorage(storage).getItem(MANUAL_LIST_REVIEW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const map = parsed?.[id];
    if (!map || typeof map !== 'object') return {};
    /** @type {Record<string, boolean>} */
    const out = {};
    for (const [key, value] of Object.entries(map)) {
      if (value) out[key] = true;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * @param {string} scope
 * @param {Record<string, boolean>} map
 * @param {unknown} [storage]
 */
export function writeReviewedMap(scope, map, storage) {
  const id = String(scope ?? '');
  if (!id) return;
  try {
    const box = asStorage(storage);
    let all = {};
    try {
      const raw = box.getItem(MANUAL_LIST_REVIEW_STORAGE_KEY);
      if (raw) all = JSON.parse(raw) ?? {};
    } catch {
      all = {};
    }
    if (!all || typeof all !== 'object') all = {};
    all[id] = map;
    box.setItem(MANUAL_LIST_REVIEW_STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

/**
 * @param {number} pageNum
 * @param {(pageNum: number) => string} [formatPageLabel]
 */
function pageLabelOf(pageNum, formatPageLabel) {
  const format = formatPageLabel ?? formatSystemPageLabel;
  return format(pageNum);
}

/**
 * @param {{
 *   manualGroups?: import('../ruleEngine.js').GroupedResult[],
 *   layoutMarks?: import('../layoutMark/layoutMarkTypes.js').LayoutMark[],
 *   spellingGroups?: import('../ruleEngine.js').GroupedResult[],
 *   tocGroups?: object[],
 *   formatPageLabel?: (pageNum: number) => string,
 * }} input
 */
export function buildManualListRows(input) {
  const formatPageLabel = input.formatPageLabel ?? formatSystemPageLabel;
  /** @type {object[]} */
  const rows = [];

  for (const group of input.manualGroups ?? []) {
    for (const inst of group.instances ?? []) {
      const pageNum = Number(inst.pageNum);
      if (!Number.isFinite(pageNum)) continue;
      const find = String(inst.matchedText ?? group.find ?? '');
      const replace = String(
        inst.suggestedText ?? inst.replace ?? group.replace ?? '',
      );
      rows.push({
        key: `manual:${pageNum}:${inst.index}:${find}`,
        pageNum,
        pageLabel: pageLabelOf(pageNum, formatPageLabel),
        kindId: 'manual-add',
        kind: MANUAL_BADGE_LABEL,
        content: `${find} → ${replace}`,
        source: 'manual',
        payload: inst,
        group,
      });
    }
  }

  for (const mark of input.layoutMarks ?? []) {
    const pageNum = Number(mark.pageNum);
    if (!Number.isFinite(pageNum)) continue;
    const kindId = String(mark.kind ?? '');
    if (!LAYOUT_KIND_IDS.has(kindId)) continue;
    const original = `${String(mark.before ?? '')}${String(mark.after ?? '')}`.trim();
    rows.push({
      key: `layout:${mark.id}`,
      pageNum,
      pageLabel: pageLabelOf(pageNum, formatPageLabel),
      kindId,
      kind: LAYOUT_MARK_LABELS[kindId] ?? kindId,
      content: original || '—',
      source: 'layout',
      payload: mark,
    });
  }

  for (const group of input.spellingGroups ?? []) {
    const category = String(group.category ?? '');
    if (category === 'manual' || category === 'manuscript-search') continue;
    for (const inst of group.instances ?? []) {
      const pageNum = Number(inst.pageNum);
      if (!Number.isFinite(pageNum)) continue;
      const find = String(inst.matchedText ?? group.find ?? '');
      const replace = String(
        inst.suggestedText ?? inst.replace ?? group.replace ?? '',
      );
      rows.push({
        key: `spelling:${pageNum}:${inst.index}:${find}`,
        pageNum,
        pageLabel: pageLabelOf(pageNum, formatPageLabel),
        kindId: 'spelling',
        kind: '맞춤법',
        content: replace ? `${find} → ${replace}` : find,
        source: 'spelling',
        payload: inst,
        group,
      });
    }
  }

  return rows;
}

/**
 * @param {object[]} tocGroups
 * @returns {Map<number, string>}
 */
export function chapterTitleByPage(tocGroups) {
  const map = new Map();
  for (const group of tocGroups ?? []) {
    const title = String(group.label ?? group.replace ?? '').trim();
    if (!title) continue;
    for (const inst of group.instances ?? []) {
      const pageNum = Number(inst.pageNum);
      if (!Number.isFinite(pageNum) || map.has(pageNum)) continue;
      map.set(pageNum, title);
    }
  }
  return map;
}

function normalizeQuery(query) {
  return String(query ?? '').trim();
}

function pageQueryDigits(query) {
  const q = normalizeQuery(query);
  const digits = q.replace(/[Pp쪽.\s]/g, '');
  return /^\d+$/.test(digits) ? digits : '';
}

/**
 * @param {object} row
 * @param {string} query
 */
export function rowMatchesQuery(row, query) {
  const q = normalizeQuery(query);
  if (!q) return true;
  const hay = `${row.content ?? ''} ${row.kind ?? ''} ${row.pageLabel ?? ''}`;
  if (hay.includes(q)) return true;
  const digits = pageQueryDigits(q);
  if (!digits) return false;
  if (String(row.pageNum) === digits) return true;
  return String(row.pageLabel ?? '').replace(/P$/i, '') === digits;
}

/**
 * @param {object} row
 * @param {string} tab
 * @param {Record<string, boolean>} reviewedMap
 */
export function rowMatchesTab(row, tab, reviewedMap) {
  if (tab === 'all') return true;
  const reviewed = Boolean(reviewedMap?.[row.key]);
  if (tab === 'reviewed') return reviewed;
  return !reviewed;
}

/**
 * @param {object} row
 * @param {string[]} kindIds
 */
export function rowMatchesKinds(row, kindIds) {
  if (!kindIds?.length) return true;
  return kindIds.includes(row.kindId);
}

/**
 * @param {{
 *   rows: object[],
 *   query?: string,
 *   tab?: string,
 *   kindIds?: string[],
 *   reviewedMap?: Record<string, boolean>,
 * }} input
 */
export function filterManualListRows({
  rows,
  query = '',
  tab = 'unreviewed',
  kindIds = [],
  reviewedMap = {},
}) {
  return (rows ?? []).filter(
    (row) =>
      rowMatchesQuery(row, query) &&
      rowMatchesTab(row, tab, reviewedMap) &&
      rowMatchesKinds(row, kindIds),
  );
}

/**
 * @param {object[]} rows
 * @param {string} query
 * @param {string[]} kindIds
 * @param {Record<string, boolean>} reviewedMap
 */
export function countManualListTabs(rows, query, kindIds, reviewedMap) {
  const base = (rows ?? []).filter(
    (row) => rowMatchesQuery(row, query) && rowMatchesKinds(row, kindIds),
  );
  let unreviewed = 0;
  let reviewed = 0;
  for (const row of base) {
    if (reviewedMap?.[row.key]) reviewed += 1;
    else unreviewed += 1;
  }
  return { unreviewed, reviewed, all: base.length };
}

/**
 * @param {object[]} rows
 * @param {string} query
 * @param {string} tab
 * @param {Record<string, boolean>} reviewedMap
 */
export function countManualListKinds(rows, query, tab, reviewedMap) {
  const base = (rows ?? []).filter(
    (row) => rowMatchesQuery(row, query) && rowMatchesTab(row, tab, reviewedMap),
  );
  /** @type {Record<string, number>} */
  const out = {};
  for (const chip of MANUAL_LIST_KIND_CHIPS) out[chip.id] = 0;
  for (const row of base) {
    if (out[row.kindId] == null) continue;
    out[row.kindId] += 1;
  }
  return out;
}

/**
 * @param {object[]} rows
 * @returns {{ pageNum: number, pageLabel: string, rows: object[] }[]}
 */
export function groupManualListRowsByPage(rows) {
  /** @type {Map<number, object[]>} */
  const byPage = new Map();
  for (const row of rows ?? []) {
    const list = byPage.get(row.pageNum);
    if (list) list.push(row);
    else byPage.set(row.pageNum, [row]);
  }
  return [...byPage.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([pageNum, pageRows]) => ({
      pageNum,
      pageLabel: pageRows[0]?.pageLabel ?? formatSystemPageLabel(pageNum),
      rows: pageRows.toSorted(
        (a, b) => Number(a.payload?.index ?? 0) - Number(b.payload?.index ?? 0),
      ),
    }));
}
