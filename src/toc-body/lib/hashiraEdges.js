/**
 * 면주 가장자리 읽기 — PDF 글자 위치에서 쪽 맨 위·맨 아래 줄과 그 자리(위·아래, 왼·가운데·오른쪽)를 읽는다.
 */
import { getTextItemFontSize } from '../../lib/pdfHeadingExtract.js';
import { printPageAtX } from './printPageIndex.js';
import { normSpace } from './chapterRanges.js';
import {
  isHashiraCandidate,
  isPageNumberOnly,
  stripTrailingHashiraPage,
} from './hashiraRules.js';

/** @typedef {import('./hashiraCheck.js').HashiraSlot} HashiraSlot */
/** @typedef {import('./hashiraCheck.js').HashiraPageEdges} HashiraPageEdges */

const EDGE_LINE_SLACK = 3;

/** 같은 높이라도 가로로 이만큼 떨어지면 다른 줄 */
const EDGE_X_GAP = 40;

/**
 * 펼침면 좌우 나눔 — 장 전체 글 가운데(가장자리만 쓰면 한쪽 면주·쪽수에 끌림)
 * @param {import('../../lib/pdfService.js').PageData} page
 */
function pageContentMidX(page) {
  const items = (page.items ?? []).filter((it) => it.str?.trim());
  if (!items.length) return null;
  const xs = items.map((it) => it.transform?.[4] ?? 0);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * @param {{ str?: string, width?: number, transform?: number[] }} item
 */
function itemCenterX(item) {
  const x0 = item.transform?.[4] ?? 0;
  const w =
    (item.width ?? 0) > 0
      ? item.width
      : getTextItemFontSize(item) * (item.str?.length ?? 1) * 0.5;
  return x0 + w / 2;
}

/**
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {{ text: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]}
 */
export function readEdgeLines(page) {
  const items = (page.items ?? []).filter((it) => it.str?.trim());
  if (!items.length) {
    // items 없으면 text 첫·끝 줄로 폴백 (시험·텍스트만 있는 쪽)
    const lines = String(page.text ?? '')
      .split(/\r?\n/)
      .map((t) => normSpace(t))
      .filter(Boolean);
    if (!lines.length) return [];
    const edge = [];
    if (lines[0]) edge.push({ text: lines[0], x: 0, y: 1000, x0: 0, x1: 0, side: 'top' });
    if (lines.length > 1 && lines[lines.length - 1] !== lines[0]) {
      edge.push({ text: lines[lines.length - 1], x: 0, y: 0, x0: 0, x1: 0, side: 'bottom' });
    }
    return edge;
  }
  const ys = items.map((it) => it.transform?.[5] ?? 0);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  /** @type {{ x: number, x0: number, x1: number, y: number, str: string }[]} */
  const edgeItems = [];
  for (const it of items) {
    const y = it.transform?.[5] ?? 0;
    if (y > yMin + EDGE_LINE_SLACK && y < yMax - EDGE_LINE_SLACK) continue;
    const x0 = it.transform?.[4] ?? 0;
    const cx = itemCenterX(it);
    edgeItems.push({ x: cx, x0, x1: x0 + 2 * (cx - x0), y, str: it.str });
  }
  edgeItems.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  /** @type {{ text: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]} */
  const lines = [];
  /** @type {{ parts: string[], xs: number[], x0: number, x1: number, y: number } | null} */
  let cur = null;
  const flush = () => {
    if (!cur) return;
    lines.push({
      text: normSpace(cur.parts.join('')),
      x: (cur.x0 + cur.x1) / 2,
      y: cur.y,
      x0: cur.x0,
      x1: cur.x1,
      side: cur.y >= (yMin + yMax) / 2 ? 'top' : 'bottom',
    });
  };
  for (const it of edgeItems) {
    // 조각 끝과 다음 조각 시작 사이로 잰다 — 가운데끼리 재면 짧은 「Ⅱ」와 긴 제목이 갈린다
    if (
      cur &&
      Math.abs(cur.y - it.y) <= EDGE_LINE_SLACK &&
      it.x0 - cur.x1 < EDGE_X_GAP
    ) {
      cur.parts.push(it.str);
      cur.xs.push(it.x);
      cur.x1 = Math.max(cur.x1, it.x1);
      continue;
    }
    flush();
    cur = { parts: [it.str], xs: [it.x], x0: it.x0, x1: it.x1, y: it.y };
  }
  flush();
  return lines;
}

/**
 * 쪽(펼침면이면 인쇄 쪽마다) 가장자리를 한 번 읽는다.
 * - slots: 면주 후보와 자리(위·아래, 왼·가운데·오른쪽) — 자리 조사용
 * - edgeTexts: 가장자리 줄 글(쪽 번호 뗌) 전부 — 기대 장과 맞춰 볼 면주 고르기용
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @returns {Map<number, HashiraPageEdges>}
 */
export function readHashiraEdgesByPrintPage(page, stamp) {
  /** @type {Map<number, HashiraPageEdges & { lo: number, hi: number }>} */
  const out = new Map();
  for (let p = stamp.printStart; p <= stamp.printEnd; p++) {
    out.set(p, {
      slots: [],
      edgeTexts: [],
      hasText: false,
      hasFolio: false,
      lo: Infinity,
      hi: -Infinity,
    });
  }
  const single = stamp.printStart === stamp.printEnd;
  const mid = single ? null : stamp.splitX ?? pageContentMidX(page);
  /** @param {number} x */
  const printAt = (x) =>
    single
      ? stamp.printStart
      : printPageAtX(stamp, x) ??
        (mid == null || x < mid ? stamp.printStart : stamp.printEnd);

  const items = (page.items ?? []).filter((it) => it.str?.trim());
  for (const it of items) {
    const cell = out.get(printAt(itemCenterX(it)));
    if (!cell) continue;
    const x0 = it.transform?.[4] ?? 0;
    const x1 = x0 + 2 * (itemCenterX(it) - x0);
    cell.hasText = true;
    cell.lo = Math.min(cell.lo, x0);
    cell.hi = Math.max(cell.hi, x1);
  }
  if (!items.length && String(page.text ?? '').trim()) {
    for (const cell of out.values()) cell.hasText = true;
  }

  for (const edge of readEdgeLines(page)) {
    const cell = out.get(printAt(edge.x));
    if (!cell) continue;
    const text = stripTrailingHashiraPage(edge.text);
    cell.edgeTexts.push(text);
    // 쪽 번호가 있는 쪽만 본문 쪽으로 본다 (판권·도비라는 보통 쪽 번호가 없다)
    if (isPageNumberOnly(edge.text) || text !== normSpace(edge.text)) cell.hasFolio = true;
    if (!isHashiraCandidate(text, null)) continue;
    /** @type {HashiraSlot['h']} */
    let h = 'unknown';
    if (items.length && cell.hi > cell.lo) {
      const rel = (edge.x - cell.lo) / (cell.hi - cell.lo);
      h = rel < 0.35 ? 'left' : rel > 0.65 ? 'right' : 'center';
    }
    cell.slots.push({ text, v: edge.side, h });
  }
  /** @type {Map<number, HashiraPageEdges>} */
  const res = new Map();
  for (const [p, c] of out) {
    res.set(p, {
      slots: c.slots,
      edgeTexts: c.edgeTexts,
      hasText: c.hasText,
      hasFolio: c.hasFolio,
    });
  }
  return res;
}
