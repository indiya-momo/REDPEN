/**
 * 페이지 경계 단어 이음 — 후보 선별·형태소 확정.
 * page.text를 합쳐 굽지 않는다. 찾기 핫패스와 무관.
 * @see project-docs/page-boundary-word-join-2026-11-30.md
 */
import {
  isLikelyPageNumberLine,
  linesFromPdfItems,
  normalizeTxtLineKey,
  stripGluedPageNumber,
} from './pdfTxtBodyClean.js';
import { analyzeLine } from './kiwiMorph/analyze.js';

/** @see pdfTxtBodyClean BAND_RATIO */
export const JOIN_BAND_RATIO = 0.12;
export const JOIN_REPEAT_RATIO = 0.4;
export const JOIN_REPEAT_MIN_PAGES = 2;
export const JOIN_TITLE_FONT_RATIO = 1.18;
export const JOIN_FOOTNOTE_FONT_RATIO = 0.85;

const HANGUL_RUN = /[가-힣]+/u;

/**
 * @param {number} pageNum
 * @returns {0 | 1}
 */
function pageParity(pageNum) {
  return Number.isFinite(pageNum) && Math.abs(pageNum) % 2 === 1 ? 1 : 0;
}

/**
 * @param {{ y?: number }[]} lines
 * @returns {{ yMin: number, yMax: number }}
 */
export function yExtent(lines) {
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const line of lines ?? []) {
    if (Number.isFinite(line?.y)) {
      if (line.y < yMin) yMin = line.y;
      if (line.y > yMax) yMax = line.y;
    }
  }
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || yMax <= yMin) {
    return { yMin: 0, yMax: 1 };
  }
  return { yMin, yMax };
}

/**
 * @param {number} y
 * @param {number} yMin
 * @param {number} yMax
 * @returns {'top' | 'bottom' | 'mid'}
 */
export function bandOf(y, yMin, yMax) {
  const span = yMax - yMin || 1;
  const topCut = yMax - span * JOIN_BAND_RATIO;
  const botCut = yMin + span * JOIN_BAND_RATIO;
  if (y >= topCut) return 'top';
  if (y <= botCut) return 'bottom';
  return 'mid';
}

/**
 * @param {{ fontH?: number }[]} lines
 * @returns {number}
 */
export function medianFontH(lines) {
  const vals = (lines ?? [])
    .map((l) => l?.fontH)
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!vals.length) return 0;
  const mid = Math.floor(vals.length / 2);
  return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
}

/**
 * 제목·각주 판정용. 쪽번호·띠 바깥 줄을 빼고 본문 띠의 글자 크기 중앙값을 쓴다.
 * @param {{ text?: string, y?: number, fontH?: number }[]} lines
 * @param {number} yMin
 * @param {number} yMax
 */
export function medianBodyFontH(lines, yMin, yMax) {
  const list = lines ?? [];
  const midBand = [];
  const notNumber = [];
  for (const line of list) {
    const key = normalizeTxtLineKey(line?.text);
    if (isLikelyPageNumberLine(key)) continue;
    notNumber.push(line);
    if (Number.isFinite(line?.y) && bandOf(line.y, yMin, yMax) === 'mid') {
      midBand.push(line);
    }
  }
  return medianFontH(midBand.length ? midBand : notNumber);
}

/**
 * 머리말·바닥글 비교용. 붙은 쪽수·줄 끝 숫자만 떼어 난외 제목이 장마다 같아지게 한다.
 * @param {string} text
 * @returns {string}
 */
export function chromeLineKey(text) {
  const norm = normalizeTxtLineKey(text);
  if (!norm) return '';
  let s = stripGluedPageNumber(norm);
  s = s.replace(/\s*[\d０-９]+\s*$/u, '');
  // 펼침면 왼쪽 바닥글은 쪽수가 앞에 공백으로 떨어진다: `468 세이노의 가르침`
  s = s.replace(/^[\d０-９]+\s+/u, '');
  return s.replace(/\s+/gu, ' ').trim();
}

function isChromeKey(ctx, raw, key, band) {
  if (band === 'mid' || !ctx?.chromeKeys) return false;
  if (ctx.chromeKeys.has(key)) return true;
  const ckey = chromeLineKey(raw);
  return Boolean(ckey) && ctx.chromeKeys.has(ckey);
}

/**
 * @param {{ text?: string, y?: number, fontH?: number }} line
 * @param {{ yMin: number, yMax: number, medianFont: number, chromeKeys: Set<string> }} ctx
 * @returns {'page-number' | 'chrome' | 'title' | 'footnote' | 'body' | 'empty'}
 */
export function classifyJoinLine(line, ctx) {
  const raw = String(line?.text ?? '');
  const key = normalizeTxtLineKey(raw);
  if (!key) return 'empty';
  if (isLikelyPageNumberLine(key)) return 'page-number';
  const y = line?.y;
  const fontH = line?.fontH;
  const band =
    Number.isFinite(y) && ctx
      ? bandOf(y, ctx.yMin, ctx.yMax)
      : 'mid';
  // 반복 머리말·바닥글을 제목·각주 크기 규칙보다 먼저 가른다.
  if (isChromeKey(ctx, raw, key, band)) return 'chrome';
  const median = ctx?.medianFont ?? 0;
  if (median > 0 && Number.isFinite(fontH) && fontH > median * JOIN_TITLE_FONT_RATIO) {
    return 'title';
  }
  if (
    band === 'bottom' &&
    median > 0 &&
    Number.isFinite(fontH) &&
    fontH < median * JOIN_FOOTNOTE_FONT_RATIO
  ) {
    return 'footnote';
  }
  return 'body';
}

/**
 * @param {Array<{ pageNum?: number, lines?: Array<{ text?: string, y?: number }> }>} pages
 * @returns {Set<string>}
 */
export function collectChromeKeys(pages) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @type {Map<string, number>} */
  const strippedCounts = new Map();
  let pageCount = 0;
  for (const page of pages ?? []) {
    const lines = page?.lines ?? [];
    if (!lines.length) continue;
    pageCount += 1;
    const { yMin, yMax } = yExtent(lines);
    const seen = new Set();
    const seenStripped = new Set();
    const parity = pageParity(page.pageNum);
    for (const line of lines) {
      const key = normalizeTxtLineKey(line?.text);
      if (!key) continue;
      const band = Number.isFinite(line?.y) ? bandOf(line.y, yMin, yMax) : 'mid';
      if (band === 'mid') continue;
      const pk = `${parity}:${key}`;
      if (!seen.has(pk)) {
        seen.add(pk);
        counts.set(pk, (counts.get(pk) ?? 0) + 1);
      }
      const ckey = chromeLineKey(line.text);
      if (!ckey) continue;
      const sk = `${parity}:${ckey}`;
      if (seenStripped.has(sk)) continue;
      seenStripped.add(sk);
      strippedCounts.set(sk, (strippedCounts.get(sk) ?? 0) + 1);
    }
  }
  /** @type {Set<string>} */
  const out = new Set();
  if (pageCount < JOIN_REPEAT_MIN_PAGES) return out;
  const need = Math.max(JOIN_REPEAT_MIN_PAGES, Math.ceil(pageCount * JOIN_REPEAT_RATIO));
  for (const [pk, n] of counts) {
    if (n >= need) out.add(pk.slice(2));
  }
  // 난외 제목은 장 안에서만 반복되므로 책 전체 비율이 아니라 같은 키의 반복으로 가른다.
  for (const [sk, n] of strippedCounts) {
    if (n >= JOIN_REPEAT_MIN_PAGES) out.add(sk.slice(2));
  }
  return out;
}

/** 쪽 가장자리에서 건너뛰는 줄. 각주·제목은 건너뛰지 않는다. */
const JOIN_EDGE_SKIP = new Set(['chrome', 'page-number', 'empty']);

/**
 * 쪽 끝(또는 처음)에서 본문 끝점. 머리말·바닥글·쪽번호만 건너뛴다.
 * 각주·제목이 본문보다 먼저 나오면 -1 — 위로 올라가지 않는다.
 * @param {Array<{ text?: string, y?: number, fontH?: number }>} lines
 * @param {{ yMin: number, yMax: number, medianFont: number, chromeKeys: Set<string> }} ctx
 * @param {boolean} fromEnd
 * @returns {number}
 */
export function joinBodyIndexFromEdge(lines, ctx, fromEnd) {
  const list = Array.isArray(lines) ? lines : [];
  if (fromEnd) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const kind = classifyJoinLine(list[i], ctx);
      if (JOIN_EDGE_SKIP.has(kind)) continue;
      return kind === 'body' ? i : -1;
    }
    return -1;
  }
  for (let i = 0; i < list.length; i += 1) {
    const kind = classifyJoinLine(list[i], ctx);
    if (JOIN_EDGE_SKIP.has(kind)) continue;
    return kind === 'body' ? i : -1;
  }
  return -1;
}

/**
 * 두 쪽의 본문 끝점을 고른다. 제목이 사이에 끼면 null.
 * 각주가 쪽 가장자리에서 본문보다 먼저 나오면 그 쪽 끝점은 없다.
 * @param {Array<{ text?: string, y?: number, fontH?: number }>} leftLines
 * @param {Array<{ text?: string, y?: number, fontH?: number }>} rightLines
 * @param {{ chromeKeys: Set<string> }} shared
 */
export function pickJoinEndpoints(leftLines, rightLines, shared) {
  const left = Array.isArray(leftLines) ? leftLines : [];
  const right = Array.isArray(rightLines) ? rightLines : [];
  if (!left.length || !right.length) return null;
  if (!left.every((l) => Number.isFinite(l?.y) && Number.isFinite(l?.fontH))) {
    return null;
  }
  if (!right.every((l) => Number.isFinite(l?.y) && Number.isFinite(l?.fontH))) {
    return null;
  }

  const leftExt = yExtent(left);
  const rightExt = yExtent(right);
  const leftCtx = {
    ...leftExt,
    medianFont: medianBodyFontH(left, leftExt.yMin, leftExt.yMax),
    chromeKeys: shared?.chromeKeys ?? new Set(),
  };
  const rightCtx = {
    ...rightExt,
    medianFont: medianBodyFontH(right, rightExt.yMin, rightExt.yMax),
    chromeKeys: shared?.chromeKeys ?? new Set(),
  };

  const leftIndex = joinBodyIndexFromEdge(left, leftCtx, true);
  const rightIndex = joinBodyIndexFromEdge(right, rightCtx, false);
  if (leftIndex < 0 || rightIndex < 0) return null;
  return { leftIndex, rightIndex, leftLine: left[leftIndex], rightLine: right[rightIndex] };
}

/**
 * 앞줄 끝 한글 덩어리 · 뒤줄 첫 한글 덩어리. 앞줄이 공백으로 끝나면 단어가 끝난 것으로 본다.
 * @param {string} leftText
 * @param {string} rightText
 * @returns {{ leftFrag: string, rightFrag: string, joinedText: string } | null}
 */
export function extractJoinFragments(leftText, rightText) {
  const left = String(leftText ?? '').normalize('NFC');
  const right = String(rightText ?? '').normalize('NFC');
  if (/\s$/u.test(left)) return null;
  const leftTrim = stripGluedPageNumber(left);
  const rightTrim = stripGluedPageNumber(right.replace(/^\s+/u, ''));
  const leftM = leftTrim.match(/([가-힣]+)$/u);
  const rightM = rightTrim.match(/^([가-힣]+)/u);
  if (!leftM || !rightM) return null;
  const leftFrag = leftM[1];
  const rightFrag = rightM[1];
  if (leftFrag.length < 1 || rightFrag.length < 1) return null;
  return { leftFrag, rightFrag, joinedText: `${leftFrag}${rightFrag}` };
}

/**
 * 이음 자리에 형태소가 끊기면 true (합치지 않음).
 * 한 토큰이 이음 자리를 가로지르면 false (한 형태소 → 합침).
 * @param {string} joinedText
 * @param {number} splitAt
 * @param {{ tokens?: Array<{ position?: number, length?: number }>, surface1to1?: boolean } | null} analyzed
 */
export function joinHasMorphemeBoundary(joinedText, splitAt, analyzed) {
  const joined = String(joinedText ?? '');
  if (!joined || !Number.isFinite(splitAt) || splitAt <= 0 || splitAt >= joined.length) {
    return true;
  }
  const tokens = analyzed?.tokens;
  if (!Array.isArray(tokens) || !tokens.length) return true;
  if (analyzed.surface1to1 === false) return true;
  let spans = false;
  for (const t of tokens) {
    const start = Number(t?.position) || 0;
    const end = start + (Number(t?.length) || 0);
    if (start < splitAt && end > splitAt) spans = true;
  }
  if (spans) return false;
  return true;
}

/**
 * @param {string} pageText
 * @param {string} lineText
 * @param {string} frag
 * @param {'start' | 'end'} side
 * @returns {{ start: number, end: number } | null}
 */
export function locateFragInPageText(pageText, lineText, frag, side) {
  const hay = String(pageText ?? '');
  const line = String(lineText ?? '');
  const piece = String(frag ?? '');
  if (!hay || !line || !piece) return null;
  const lineAt = side === 'end' ? hay.lastIndexOf(line) : hay.indexOf(line);
  if (lineAt < 0) return null;
  const local = side === 'end' ? line.lastIndexOf(piece) : line.indexOf(piece);
  if (local < 0) return null;
  return { start: lineAt + local, end: lineAt + local + piece.length };
}

/**
 * @param {import('./pdfService.js').PageData} page
 * @returns {Array<{ text: string, y: number, fontH: number, col?: number }> | null}
 */
export function linesForJoinPage(page) {
  if (Array.isArray(page?.joinLines) && page.joinLines.length) return page.joinLines;
  if (!Array.isArray(page?.items) || !page.items.length) return null;
  const lines = linesFromPdfItems(page.items);
  if (!lines.length) return null;
  if (!lines.every((l) => Number.isFinite(l?.y) && Number.isFinite(l?.fontH))) {
    return null;
  }
  return lines;
}

/**
 * @typedef {{
 *   pairId: string,
 *   leftPageNum: number,
 *   rightPageNum: number,
 *   leftFrag: string,
 *   rightFrag: string,
 *   joinedText: string,
 *   leftRange: { start: number, end: number },
 *   rightRange: { start: number, end: number },
 *   status: 'candidate' | 'confirmed',
 * }} PageBoundaryJoin
 */

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @returns {PageBoundaryJoin[]}
 */
export function collectPageBoundaryJoinCandidates(pages) {
  const list = Array.isArray(pages) ? pages : [];
  /** @type {Array<{ page: object, lines: NonNullable<ReturnType<typeof linesForJoinPage>> }>} */
  const ready = [];
  for (const page of list) {
    const lines = linesForJoinPage(page);
    if (!lines) continue;
    ready.push({ page, lines });
  }
  const chromeKeys = collectChromeKeys(
    ready.map(({ page, lines }) => ({ pageNum: page.pageNum, lines })),
  );
  /** @type {PageBoundaryJoin[]} */
  const out = [];
  for (let i = 0; i < ready.length - 1; i += 1) {
    const left = ready[i];
    const right = ready[i + 1];
    if ((right.page.pageNum ?? 0) !== (left.page.pageNum ?? 0) + 1) continue;
    const ends = pickJoinEndpoints(left.lines, right.lines, { chromeKeys });
    if (!ends) continue;
    const frags = extractJoinFragments(ends.leftLine.text, ends.rightLine.text);
    if (!frags) continue;
    const leftText = String(left.page.visualText ?? left.page.text ?? '');
    const rightText = String(right.page.visualText ?? right.page.text ?? '');
    const leftRange = locateFragInPageText(
      leftText,
      String(ends.leftLine.text ?? ''),
      frags.leftFrag,
      'end',
    );
    const rightRange = locateFragInPageText(
      rightText,
      String(ends.rightLine.text ?? ''),
      frags.rightFrag,
      'start',
    );
    if (!leftRange || !rightRange) continue;
    out.push({
      pairId: `pbj:${left.page.pageNum}:${right.page.pageNum}:${leftRange.start}:${rightRange.start}`,
      leftPageNum: left.page.pageNum,
      rightPageNum: right.page.pageNum,
      leftFrag: frags.leftFrag,
      rightFrag: frags.rightFrag,
      joinedText: frags.joinedText,
      leftRange,
      rightRange,
      status: 'candidate',
    });
  }
  return out;
}

/**
 * Kiwi가 없으면 후보로 남긴다. 경계가 있으면 버린다.
 * @param {PageBoundaryJoin[]} candidates
 * @param {{ analyze?: typeof analyzeLine, ready?: () => boolean }} [opts]
 * @returns {PageBoundaryJoin[]}
 */
export function confirmPageBoundaryJoins(candidates, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  const ready = opts.ready;
  return (candidates ?? []).flatMap((c) => {
    if (typeof ready === 'function' && !ready()) {
      return [{ ...c, status: 'candidate' }];
    }
    const analyzed = analyze(c.joinedText);
    if (!analyzed?.tokens?.length) return [{ ...c, status: 'candidate' }];
    if (joinHasMorphemeBoundary(c.joinedText, c.leftFrag.length, analyzed)) {
      return [];
    }
    return [{ ...c, status: 'confirmed' }];
  });
}

export { HANGUL_RUN };
