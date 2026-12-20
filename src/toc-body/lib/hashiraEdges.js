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
 * @returns {{ text: string, shown?: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]}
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
    edgeItems.push({ x: cx, x0, x1: x0 + 2 * (cx - x0), y, str: it.str, fs: getTextItemFontSize(it) });
  }
  // 띄어쓰기 조각 — 화면에 보일 글(shown)을 쪽에 쓰인 그대로 만들 때만 쓴다
  const spaceItems = (page.items ?? [])
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => typeof it?.str === 'string' && it.str && !it.str.trim());
  edgeItems.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  /** @type {{ text: string, shown: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]} */
  const lines = [];
  /** @type {{ parts: string[], members: { x0: number, x1: number, y: number, str: string }[], xs: number[], x0: number, x1: number, y: number } | null} */
  let cur = null;
  /**
   * 쪽에 쓰인 그대로 — 높이가 조금 다른 기호(◆)도 왼쪽부터 제자리에, 띄어쓰기 조각까지
   * @param {{ members: { x0: number, x1: number, y: number, str: string }[], x0: number, x1: number, y: number }} line
   */
  const shownLineText = (line) => {
    const x0 = Math.min(...line.members.map((m) => m.x0));
    const x1 = Math.max(...line.members.map((m) => m.x1));
    const spaces = spaceItems
      .map(({ it }) => ({ x0: it.transform?.[4] ?? 0, x1: it.transform?.[4] ?? 0, y: it.transform?.[5] ?? 0, str: ' ', fs: 0 }))
      .filter((sp) => Math.abs(sp.y - line.y) <= EDGE_LINE_SLACK && sp.x0 >= x0 && sp.x0 <= x1);
    const parts = [...line.members, ...spaces];
    parts.sort((a, b) => a.x0 - b.x0 || (a.str.trim() ? 1 : 0) - (b.str.trim() ? 1 : 0));
    const isSymbol = (t) => /^[^\p{L}\p{N}]+$/u.test(t);
    /** @type {{ text: string, x0: number, x1: number }[]} 멀리 떨어진 덩이(다른 쪽의 쪽 번호 등)는 따로 */
    const runs = [];
    let out = '';
    let runX0 = null;
    let runX1 = null;
    let prev = null;
    let pendingSpace = false;
    const pushRun = () => {
      if (!out) return;
      runs.push({
        text: out,
        x0: runX0 ?? 0,
        x1: runX1 ?? 0,
      });
      out = '';
      runX0 = null;
      runX1 = null;
    };
    for (const p of parts) {
      if (!p.str.trim()) {
        pendingSpace = true;
        continue;
      }
      if (prev && p.x0 - prev.x1 >= EDGE_X_GAP) {
        pushRun();
        prev = null;
        pendingSpace = false;
      }
      if (prev) {
        const gap = p.x0 - prev.x1;
        const em = Math.max(prev.fs || 0, p.fs || 0) || 8;
        // 띄어쓰기: 글자 사이가 벌어졌거나, 띄어쓰기 조각 + 조금이라도 틈, 또는 기호(◆) 옆 띄어쓰기 조각
        const spaced =
          gap > em * 0.25 ||
          (pendingSpace && (gap > em * 0.09 || isSymbol(prev.str.trim()) || isSymbol(p.str.trim())));
        if (spaced) out += ' ';
      }
      out += p.str;
      runX0 = runX0 == null ? p.x0 : Math.min(runX0, p.x0);
      runX1 = runX1 == null ? p.x1 : Math.max(runX1, p.x1);
      prev = p;
      pendingSpace = false;
    }
    pushRun();
    // 쪽 번호만인 덩이는 뺀다
    const kept = runs
      .map((r) => ({ ...r, text: normSpace(r.text) }))
      .filter((r) => r.text && !/^\d{1,4}$/.test(r.text));
    const shown = kept.map((r) => r.text).join(' ');
    if (!kept.length) return { shown, x0: NaN, x1: NaN };
    return {
      shown,
      x0: Math.min(...kept.map((r) => r.x0)),
      x1: Math.max(...kept.map((r) => r.x1)),
    };
  };
  const flush = () => {
    if (!cur) return;
    const info = shownLineText(cur);
    lines.push({
      text: normSpace(cur.parts.join('')),
      shown: info.shown,
      shownX0: info.x0,
      shownX1: info.x1,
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
      // 줄의 조각은 왼쪽→오른쪽 차례로 이어야 한다 (y가 조금 달라 소팅에서 뒤로 밀린
      // 반대쪽 면 쪽 번호가 음수 간격으로 같은 줄에 섞이지 않게)
      it.x0 >= cur.x0 - 2 &&
      it.x0 - cur.x1 < EDGE_X_GAP
    ) {
      cur.parts.push(it.str);
      cur.members.push(it);
      cur.xs.push(it.x);
      cur.x1 = Math.max(cur.x1, it.x1);
      continue;
    }
    flush();
    cur = { parts: [it.str], members: [it], xs: [it.x], x0: it.x0, x1: it.x1, y: it.y };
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
  // 쪽 크기가 한 쪽 모양(세로형)이면 펼침면으로 잡힌 번호(예: 마지막 496-497)라도 한 쪽으로 본다
  const pageShapeSingle =
    Number.isFinite(page.width) &&
    Number.isFinite(page.height) &&
    page.width <= page.height * 1.15;
  const single = stamp.printStart === stamp.printEnd || pageShapeSingle;
  // 펼침면 가운데 금 — 쪽 너비를 알면 정확히 반으로 나눈다(한쪽이 거의 빈 쪽에서도 자리 판정이 흔들리지 않게)
  const mid = single
    ? null
    : stamp.splitX ??
      (Number.isFinite(page.width) ? page.width / 2 : pageContentMidX(page));
  /** @param {number} x */
  const printAt = (x) =>
    single
      ? stamp.printStart
      : printPageAtX(stamp, x) ??
        (mid == null || x < mid ? stamp.printStart : stamp.printEnd);

  const items = (page.items ?? []).filter((it) => it.str?.trim());
  let pageLo = Infinity;
  let pageHi = -Infinity;
  for (const it of items) {
    const x0 = it.transform?.[4] ?? 0;
    const x1 = x0 + 2 * (itemCenterX(it) - x0);
    pageLo = Math.min(pageLo, x0);
    pageHi = Math.max(pageHi, x1);
  }
  /** 인쇄 쪽마다 지면 가로 범위 — 글자가 적은 쪽(빈 쪽 면주)에서도 자리를 안정되게 재려고 */
  const pageWidth = Number.isFinite(page.width) ? page.width : null;
  /** @type {Map<number, { lo: number, hi: number }>} */
  const pageBounds = new Map();
  for (let p = stamp.printStart; p <= stamp.printEnd; p += 1) {
    if (single) {
      pageBounds.set(
        p,
        pageWidth != null ? { lo: 0, hi: pageWidth } : { lo: pageLo, hi: pageHi },
      );
    } else if (p === stamp.printStart) {
      pageBounds.set(
        p,
        pageWidth != null && mid != null
          ? { lo: 0, hi: mid }
          : { lo: pageLo, hi: mid ?? pageHi },
      );
    } else {
      pageBounds.set(
        p,
        pageWidth != null && mid != null
          ? { lo: mid, hi: pageWidth }
          : { lo: mid ?? pageLo, hi: pageHi },
      );
    }
  }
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
    const printPage = printAt(edge.x);
    const cell = out.get(printPage);
    if (!cell) continue;
    const shownText = stripTrailingHashiraPage(edge.shown ?? edge.text);
    let text = stripTrailingHashiraPage(edge.text);
    // 펼침면 쪽 번호가 붙어 뽑힌 줄(「…!468469」)은 shown 기준으로 정리한 글을 쓴다
    if (/\d$/.test(text) && !/\d$/.test(shownText)) text = normSpace(shownText);
    cell.edgeTexts.push(text);
    // 쪽 번호가 있는 쪽만 본문 쪽으로 본다 (판권·도비라는 보통 쪽 번호가 없다)
    const rawShown = edge.shown ?? edge.text;
    if (
      isPageNumberOnly(edge.text) ||
      text !== normSpace(edge.text) ||
      shownText !== normSpace(rawShown)
    ) {
      cell.hasFolio = true;
    }
    if (!isHashiraCandidate(text, null)) continue;
    /** @type {HashiraSlot['h']} */
    let h = 'unknown';
    const box = pageBounds.get(printPage);
    const hx = Number.isFinite(edge.shownX0) ? (edge.shownX0 + edge.shownX1) / 2 : edge.x;
    // 쪽 너비를 알면 지면 전체(왼쪽 면 0~가운데, 오른쪽 면 가운데~너비) 기준으로 잰다.
    // 글자가 많은 쪽에 휘둘리지 않고, 긴 하시라가 오른쪽 정렬이어도 가운데가 되는 일이 없다.
    const lo = pageWidth != null ? box?.lo : cell.lo;
    const hi = pageWidth != null ? box?.hi : cell.hi;
    if (Number.isFinite(lo) && Number.isFinite(hi) && hi > lo) {
      const rel = (hx - lo) / (hi - lo);
      h =
        rel < (pageWidth != null ? 0.42 : 0.35)
          ? 'left'
          : rel > (pageWidth != null ? 0.58 : 0.65)
            ? 'right'
            : 'center';
    }
    cell.slots.push({ text, shown: shownText, v: edge.side, h });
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

/**
 * 찾은 글이 면주 자리 글인가 — 본문 글씨 줄들보다 위나 아래 바깥에 있고, 책 본문보다 작은 글씨.
 * 장 제목은 본문보다 크게 앉히므로, 이런 글은 제목 후보로 보지 않는다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {{ index: number, matchedText?: string, visualItemIndexes?: number[] }} inst
 * @param {number | null} bodyFont 책 본문 글씨 크기 (모르면 판단하지 않는다)
 */
/**
 * 찾은 글에 걸린 글 조각들 — 글 순서 색인 범위와 눈에 보이는 줄 색인을 합친다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {{ index: number, matchedText?: string, visualItemIndexes?: number[] }} inst
 */
function hitItemsOfInstance(page, inst) {
  const from = inst.index;
  const to = from + Math.max(1, String(inst.matchedText ?? '').length);
  /** @type {Set<number>} */
  const idx = new Set(inst.visualItemIndexes ?? []);
  for (const r of page.itemRefs ?? []) if (r.start < to && r.end > from) idx.add(r.itemIndex);
  return [...idx].map((i) => page.items?.[i]).filter((it) => it?.str?.trim());
}

/**
 * 글 조각의 가로 너비 — pdf.js width가 없으면 글씨 크기로 어림한다.
 * @param {{ width?: number, str?: string }} item
 * @param {number} fs
 */
function itemWidthOf(item, fs) {
  return (item.width ?? 0) > 0 ? item.width : fs * (item?.str?.length ?? 1) * 0.5;
}

export function isRunningHeadText(page, inst, bodyFont) {
  if (!(bodyFont > 0) || !page?.items?.length || !page.itemRefs?.length) return false;
  const hit = hitItemsOfInstance(page, inst);
  if (!hit.length) return false;
  // 글 조각이 모두 본문보다 작아야 면주 (큰 숫자·제목이 섞이면 제목 묶음)
  if (hit.some((it) => !(getTextItemFontSize(it) > 0) || getTextItemFontSize(it) >= bodyFont)) return false;
  // 본문 글씨 줄들의 위아래 바깥 (각주 번호처럼 본문 사이 작은 글씨는 아니다)
  const bodyYs = page.items
    .filter((it) => it.str?.trim() && Math.abs(getTextItemFontSize(it) - bodyFont) <= 0.5)
    .map((it) => it.transform?.[5] ?? 0);
  // 본문 줄이 몇 줄은 있어야 「바깥」을 말할 수 있다
  if (new Set(bodyYs.map((y) => Math.round(y))).size < 3) return false;
  const lo = Math.min(...bodyYs) - EDGE_LINE_SLACK;
  const hi = Math.max(...bodyYs) + EDGE_LINE_SLACK;
  return hit.every((it) => {
    const y = it.transform?.[5] ?? 0;
    return y < lo || y > hi;
  });
}

/**
 * 찾은 글이 놓인 면주 자리 — 면주 검사(readHashiraEdgesByPrintPage)와 같은 방법으로 잰다.
 * 쪽(펼침면이면 글 가로 위치로 인쇄 쪽을 고름) · 위/아래 · 왼/가운데/오른쪽.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {{ index: number, matchedText?: string, visualItemIndexes?: number[] }} inst
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @returns {{ printPage: number, v: 'top' | 'bottom', h: 'left' | 'center' | 'right' | 'unknown' } | null}
 */
export function edgeSlotOfInstance(page, inst, stamp) {
  const hit = hitItemsOfInstance(page, inst);
  const items = (page?.items ?? []).filter((it) => it.str?.trim());
  if (!hit.length || !items.length || !stamp) return null;
  const single = stamp.printStart === stamp.printEnd;
  const mid = single ? null : stamp.splitX ?? pageContentMidX(page);
  /** @param {number} x */
  const printAt = (x) =>
    single
      ? stamp.printStart
      : printPageAtX(stamp, x) ??
        (mid == null || x < mid ? stamp.printStart : stamp.printEnd);
  const ys = items.map((it) => it.transform?.[5] ?? 0);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const lineY = Math.max(...hit.map((it) => it.transform?.[5] ?? 0));
  const v = lineY >= (yMin + yMax) / 2 ? 'top' : 'bottom';
  const x0 = Math.min(...hit.map((it) => it.transform?.[4] ?? 0));
  const x1 = Math.max(
    ...hit.map((it) => (it.transform?.[4] ?? 0) + itemWidthOf(it, getTextItemFontSize(it))),
  );
  const cx = (x0 + x1) / 2;
  const printPage = printAt(cx);
  let lo = Infinity;
  let hi = -Infinity;
  for (const it of items) {
    if (printAt(itemCenterX(it)) !== printPage) continue;
    const ix0 = it.transform?.[4] ?? 0;
    lo = Math.min(lo, ix0);
    hi = Math.max(hi, ix0 + itemWidthOf(it, getTextItemFontSize(it)));
  }
  /** @type {'left' | 'center' | 'right' | 'unknown'} */
  let h = 'unknown';
  if (Number.isFinite(lo) && hi > lo) {
    const rel = (cx - lo) / (hi - lo);
    h = rel < 0.35 ? 'left' : rel > 0.65 ? 'right' : 'center';
  }
  return { printPage, v, h };
}

/**
 * 찾은 글이 이 책의 면주 홈 자리에 놓인 글인가 — 제목 후보에서 뺄 면주인지.
 * 홈 자리(learnHashiraHome)를 알면 작은 글씨라도 홈 자리(홀/짝 × 위·아래 × 좌·우)에 있을 때만 면주로 본다.
 * 홈 자리를 못 배운 책(home 없음)은 예전 기준(isRunningHeadText)만으로 판단한다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {{ index: number, matchedText?: string, visualItemIndexes?: number[] }} inst
 * @param {number | null} bodyFont
 * @param {Record<'odd' | 'even', { v: 'top' | 'bottom', h: 'left' | 'center' | 'right' | 'unknown' }> | null} home
 * @param {import('./printPageIndex.js').PrintPageStamp | null} [stamp]
 */
export function isRunningHeadTextAtHome(page, inst, bodyFont, home, stamp = null) {
  if (!isRunningHeadText(page, inst, bodyFont)) return false;
  if (!home || !stamp) return true;
  const slot = edgeSlotOfInstance(page, inst, stamp);
  if (!slot) return true;
  const want = home[slot.printPage % 2 ? 'odd' : 'even'];
  if (!want) return true;
  if (slot.v !== want.v) return false;
  return slot.h === 'unknown' || want.h === 'unknown' || slot.h === want.h;
}
