import { LAYOUT_MARK_LABELS } from '../layoutMark/layoutMarkTypes.js';
import { MANUAL_BADGE_LABEL, unifyManualListKind } from './types.js';
import { unifyManualListKey } from './findingsSink.js';
import { formatSystemPageLabel } from '../printedPageDisplay.js';
import {
  checkIdFromOrigin,
  checkOriginLabel,
} from './manualCheckOrigin.js';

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

function rowItemCount(count) {
  const n = Number(count);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

/**
 * @param {{ pageNum: number, find: string, replace: string, inst: object, group: object }} item
 * @param {(pageNum: number) => string} formatPageLabel
 * @param {string} kind
 * @param {boolean} unifyBundle
 * @param {number} [count]
 */
function inferCheckId(item, originGroups) {
  const stored = checkIdFromOrigin({
    ...item?.inst,
    ...item?.group,
    fromUnify:
      item?.inst?.fromUnify === true || item?.group?.fromUnify === true,
  });
  if (stored) return stored;
  const pageNum = Number(item?.pageNum);
  const index = Number(item?.inst?.index);
  if (!Number.isFinite(pageNum) || !Number.isFinite(index)) return '';
  for (const group of originGroups ?? []) {
    for (const row of group.instances ?? []) {
      if (Number(row.pageNum) !== pageNum) continue;
      if (Number(row.index) !== index) continue;
      const id = checkIdFromOrigin({
        ...row,
        ...group,
        fromUnify: row.fromUnify === true || group.fromUnify === true,
      });
      if (id) return id;
    }
  }
  return '';
}

function originKind(item, fallbackKind, originGroups) {
  return checkOriginLabel(inferCheckId(item, originGroups)) || fallbackKind;
}

function manualListRow(
  item,
  formatPageLabel,
  kind,
  unifyBundle,
  count = 1,
  originGroups,
) {
  const { pageNum, find, replace, inst, group } = item;
  return {
    key: `manual:${pageNum}:${inst.index}:${find}`,
    pageNum,
    pageLabel: pageLabelOf(pageNum, formatPageLabel),
    kindId: 'manual-add',
    kind: originKind(item, kind, originGroups),
    count: rowItemCount(count),
    find,
    replace,
    content: `${find} → ${replace}`,
    source: 'manual',
    payload: unifyBundle ? { ...inst, unifyBundle: true } : inst,
    group,
  };
}

/**
 * 사용자가 리스트에 넣은 줄·직접 찍은 조판만. 자동 검수 결과는 넣지 않는다.
 * @param {{
 *   manualGroups?: import('../ruleEngine.js').GroupedResult[],
 *   layoutMarks?: import('../layoutMark/layoutMarkTypes.js').LayoutMark[],
 *   tocGroups?: object[],
 *   formatPageLabel?: (pageNum: number) => string,
 *   originGroups?: import('../ruleEngine.js').GroupedResult[],
 * }} input
 */
export function buildManualListRows(input) {
  const formatPageLabel = input.formatPageLabel ?? formatSystemPageLabel;
  const originGroups = input.originGroups ?? [];
  /** @type {object[]} */
  const rows = [];
  /** @type {Map<string, object[]>} */
  const buckets = new Map();

  for (const group of input.manualGroups ?? []) {
    for (const inst of group.instances ?? []) {
      const pageNum = Number(inst.pageNum);
      if (!Number.isFinite(pageNum)) continue;
      const find = String(inst.matchedText ?? group.find ?? '');
      const replace = String(
        inst.suggestedText ?? inst.replace ?? group.replace ?? '',
      );
      const item = { pageNum, find, replace, inst, group };
      const key = unifyManualListKey(find, replace);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(item);
      else buckets.set(key, [item]);
    }
  }

  for (const bucket of buckets.values()) {
    const fromUnify = bucket.some(
      (item) => item.inst.fromUnify === true || item.group.fromUnify === true,
    );
    const sorted = bucket.toSorted((a, b) => {
      if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
      return Number(a.inst.index) - Number(b.inst.index);
    });
    if (!fromUnify) {
      for (const item of sorted) {
        rows.push(
          manualListRow(
            item,
            formatPageLabel,
            MANUAL_BADGE_LABEL,
            false,
            1,
            originGroups,
          ),
        );
      }
      continue;
    }
    const counted = sorted.length;
    sorted.forEach((item, i) => {
      rows.push(
        manualListRow(
          item,
          formatPageLabel,
          unifyManualListKind(counted, i),
          false,
          1,
          originGroups,
        ),
      );
    });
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
      count: 1,
      content: original || '—',
      source: 'layout',
      payload: mark,
    });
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
 * @param {object} row
 */
export function manualListItemCount(row) {
  return rowItemCount(row?.count);
}

/**
 * @param {object[]} rows
 * @returns {{ pageNum: number, pageLabel: string, rows: object[], count: number }[]}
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
    .map(([pageNum, pageRows]) => {
      const sorted = pageRows.toSorted(
        (a, b) => Number(a.payload?.index ?? 0) - Number(b.payload?.index ?? 0),
      );
      return {
        pageNum,
        pageLabel: pageRows[0]?.pageLabel ?? formatSystemPageLabel(pageNum),
        rows: sorted,
        count: sorted.reduce((sum, row) => sum + manualListItemCount(row), 0),
      };
    });
}
