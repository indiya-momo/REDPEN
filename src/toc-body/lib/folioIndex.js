/**
 * 면주 쪽 번호 읽기 — 지면에 실제로 인쇄된 쪽 번호로 쪽 대장을 만든다.
 *
 * 1) 각 장 맨 위·맨 아래 줄에 따로 놓인 숫자(「19」, 「24 • 25」, 펼침면 좌우 「24」「25」)를 읽는다.
 * 2) 책 전체 규칙을 다수결로 정한다.
 *    - 한 쪽짜리 PDF: 인쇄 쪽 = 파일 쪽 + n
 *    - 펼침면 PDF:  왼쪽 인쇄 쪽 = 2 × 파일 쪽 + n, 오른쪽 = 그다음 쪽
 * 3) 숫자가 없는 장(장 시작 쪽 등)도 이 규칙으로 채운다.
 * 읽은 숫자가 너무 적거나 규칙이 뚜렷하지 않으면 null — 호출하는 쪽이 「쪽 맞추기」 설정을 쓴다.
 *
 * 한계: 책 중간에 쪽 번호가 새로 시작하는 경우(앞붙이 로마 숫자 → 1 등)는 다수 규칙 하나로만 본다.
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */
import { getTextItemFontSize } from './pdfHeadingExtract.js';

/** 맨 위·맨 아래 줄로 보는 높이 차(pt) */
const EDGE_LINE_SLACK = 3;
/** 규칙으로 인정할 최소 표 수·비율 */
const MIN_VOTES = 3;
const MIN_SHARE = 0.6;

const SINGLE_RE = /^\s*(\d{1,4})\s*$/u;
const PAIR_RE = /^\s*(\d{1,4})\s*[•·・∙\-–—|/]\s*(\d{1,4})\s*$/u;

/**
 * @typedef {{ num: number, x: number }} FolioMark
 * @typedef {{ pageNum: number, marks: FolioMark[], pair: { left: number, right: number, x: number } | null, mid: number }} PageFolios
 */

/**
 * @param {{ str?: string, width?: number, transform?: number[] }} item
 */
function itemCenterX(item) {
  const x0 = item.transform?.[4] ?? 0;
  const w = (item.width ?? 0) > 0 ? item.width : getTextItemFontSize(item) * (item.str?.length ?? 1) * 0.5;
  return x0 + w / 2;
}

/**
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {PageFolios | null}
 */
function readPageFolios(page) {
  const items = (page.items ?? []).filter((it) => it.str?.trim());
  if (!items.length) return null;
  const ys = items.map((it) => it.transform?.[5] ?? 0);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const x0s = items.map((it) => it.transform?.[4] ?? 0);
  const x1s = items.map((it) => (it.transform?.[4] ?? 0) + (it.width ?? 0));
  const mid = (Math.min(...x0s) + Math.max(...x1s)) / 2;

  /** @type {FolioMark[]} */
  const marks = [];
  /** @type {PageFolios['pair']} */
  let pair = null;
  for (const it of items) {
    const y = it.transform?.[5] ?? 0;
    if (y > yMin + EDGE_LINE_SLACK && y < yMax - EDGE_LINE_SLACK) continue;
    const single = it.str.match(SINGLE_RE);
    if (single) {
      marks.push({ num: Number(single[1]), x: itemCenterX(it) });
      continue;
    }
    const p = it.str.match(PAIR_RE);
    if (p && Number(p[2]) === Number(p[1]) + 1) {
      pair = { left: Number(p[1]), right: Number(p[2]), x: itemCenterX(it) };
    }
  }
  if (!marks.length && !pair) return null;
  return { pageNum: page.pageNum, marks, pair, mid };
}

/**
 * 펼침면 가운데 금 — 좌우 쪽 번호가 함께 읽힌 장들의 가운데 값
 * @param {PageFolios[]} read
 */
function findSpreadSplitX(read) {
  const mids = [];
  for (const r of read) {
    const sorted = [...r.marks].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].num === sorted[i - 1].num + 1) {
        mids.push((sorted[i].x + sorted[i - 1].x) / 2);
      }
    }
  }
  if (!mids.length) return null;
  mids.sort((a, b) => a - b);
  return mids[Math.floor(mids.length / 2)];
}

/**
 * @typedef {{
 *   index: import('./printPageIndex.js').PrintPageIndex,
 *   layout: 'single' | 'spread',
 *   offset: number,
 *   splitX: number | null,
 * }} FolioIndexResult
 */

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @returns {FolioIndexResult | null}
 */
export function buildFolioPrintIndex(pages) {
  const read = pages.map(readPageFolios).filter(Boolean);
  if (read.length < MIN_VOTES) return null;
  const splitX = findSpreadSplitX(/** @type {PageFolios[]} */ (read));

  /** @type {Map<string, number>} */
  const votes = new Map();
  const vote = (key, w = 1) => votes.set(key, (votes.get(key) ?? 0) + w);

  for (const r of /** @type {PageFolios[]} */ (read)) {
    const p = r.pageNum;
    /** @type {Set<string>} 한 장은 규칙마다 한 표 */
    const keys = new Set();
    for (const m of r.marks) {
      keys.add(`single:${m.num - p}`);
      const right = splitX != null ? m.x > splitX : m.x > r.mid;
      keys.add(`spread:${(right ? m.num - 1 : m.num) - 2 * p}`);
    }
    if (r.pair) {
      // 한 쪽에 「24 • 25」 — 바깥쪽(오른쪽)이면 뒤 번호가 이 쪽
      const own = r.pair.x > r.mid ? r.pair.right : r.pair.left;
      keys.add(`single:${own - p}`);
      keys.add(`spread:${r.pair.left - 2 * p}`);
    }
    keys.forEach((k) => vote(k));
  }

  let bestKey = null;
  let bestVotes = 0;
  for (const [k, v] of votes) {
    if (v > bestVotes) {
      bestKey = k;
      bestVotes = v;
    }
  }
  if (!bestKey || bestVotes < MIN_VOTES || bestVotes < read.length * MIN_SHARE) {
    return null;
  }
  const [layout, offsetText] = bestKey.split(':');
  const offset = Number(offsetText);

  /** @type {import('./printPageIndex.js').PrintPageIndex} */
  const index = new Map();
  for (const page of pages) {
    const p = page.pageNum;
    const start = layout === 'spread' ? 2 * p + offset : p + offset;
    const end = layout === 'spread' ? start + 1 : start;
    index.set(p, {
      pageNum: p,
      printStart: start,
      printEnd: end,
      ...(layout === 'spread' && splitX != null ? { splitX } : {}),
    });
  }
  return {
    index,
    layout: /** @type {'single' | 'spread'} */ (layout),
    offset,
    splitX: layout === 'spread' ? splitX : null,
  };
}
