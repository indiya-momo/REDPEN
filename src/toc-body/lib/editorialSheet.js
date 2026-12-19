/**
 * 편집배열표 — 구간·도비라·32칸 줄. 목차·면주 검수의 기준 데이터.
 */
import {
  buildChapterRanges,
  expectedChapterRange,
  trimRangesBeforeToc,
} from './chapterRanges.js';
import { continueLeadingPageNumbers } from './leadingPageNumbers.js';
import { getPrintStamp, stampCoversPrint } from './printPageIndex.js';
import { parseTocBodyStartPage } from './tocSource.js';
import { prepareTocBodyContext } from './tocBodyContext.js';

export const EDITORIAL_SHEET_COLS = 32;

/** @typedef {'named' | 'bu' | 'dovira' | 'jang' | 'gap' | 'other'} EditorialKind */
/** @typedef {{
 *   title: string,
 *   label: string,
 *   kind: EditorialKind,
 *   start: number,
 *   end: number | null,
 *   tocPage: number,
 * }} EditorialRange */

/**
 * 부 시작 ~ 그 부 안 첫 장 직전 = 도비라
 * @param {EditorialRange[]} ranges
 * @returns {EditorialRange[]}
 */
export function addDoviraRanges(ranges) {
  const bus = ranges.filter((r) => r.kind === 'bu');
  const jangs = ranges.filter((r) => r.kind === 'jang');
  /** @type {EditorialRange[]} */
  const doviras = [];
  for (const bu of bus) {
    const firstJang = jangs
      .filter(
        (j) =>
          j.start > bu.start &&
          (bu.end == null || j.start <= bu.end),
      )
      .sort((a, b) => a.start - b.start)[0];
    const end = firstJang ? firstJang.start - 1 : bu.start;
    if (end < bu.start) continue;
    doviras.push({
      title: `${bu.label} 도비라`,
      label: bu.label,
      kind: 'dovira',
      start: bu.start,
      end,
      tocPage: bu.start,
    });
  }
  return [...ranges, ...doviras].sort(
    (a, b) => a.start - b.start || a.title.localeCompare(b.title, 'ko'),
  );
}

/** 판권 쪽 표시: ISBN, 펴낸이·펴낸곳, 발행인·발행처, ○쇄 발행 */
const COPYRIGHT_PAGE_MARK_RE =
  /ISBN|펴낸\s*(?:이|곳)|발행\s*(?:인|처)|\d\s*쇄\s*(?:발행|펴냄)/giu;

const FRONT_MATTER_LABELS = new Set(['표1', '판권', '표2']);

/** 표제지로 볼 만큼 글이 적은 쪽(글자 수). 제목을 그림으로 넣어 글자가 없어도 된다. */
const TITLE_PAGE_MAX_LETTERS = 120;

/**
 * 판권 쪽인지. ISBN이 있거나, 판권 표시가 두 가지 이상이면 판권이다.
 * @param {import('../../lib/pdfService.js').PageData} page
 */
export function isCopyrightPage(page) {
  const text = String(page?.text ?? '');
  const marks = new Set(
    [...text.matchAll(COPYRIGHT_PAGE_MARK_RE)].map((m) =>
      m[0].replace(/\s+/g, '').replace(/\d/g, ''),
    ),
  );
  return marks.has('ISBN') || marks.size >= 2;
}

/**
 * @param {import('../../lib/pdfService.js').PageData} page
 */
function isTitlePageLike(page) {
  const letters = String(page?.text ?? '').replace(/[^\p{L}]+/gu, '');
  return letters.length <= TITLE_PAGE_MAX_LETTERS;
}

/**
 * 목차·첫 구간 앞에서 판권 쪽을 찾고, 바로 앞 쪽을 표1, 바로 뒤 쪽을 표2로 둔다.
 * 표제지는 글이 적거나 그림뿐이라, 글이 많은 쪽(서평 등)이면 이름을 달지 않는다.
 * 판권이 책 뒤에 있으면 아무것도 두지 않는다.
 * @param {EditorialRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex | null} index
 * @param {import('../../lib/pdfService.js').PageData[]} [tocSourcePages]
 * @returns {EditorialRange[]}
 */
export function addFrontMatterRanges(ranges, pages, index, tocSourcePages = []) {
  if (!pages?.length || !index) return ranges;
  let limit = Infinity;
  for (const r of ranges) {
    if (r.kind !== 'gap' && r.start != null) limit = Math.min(limit, r.start);
  }
  for (const p of tocSourcePages ?? []) {
    limit = Math.min(limit, getPrintStamp(index, p.pageNum).printStart);
  }
  if (!Number.isFinite(limit)) return ranges;
  const front = [...pages]
    .sort((a, b) => a.pageNum - b.pageNum)
    .filter((p) => getPrintStamp(index, p.pageNum).printEnd < limit);
  const at = front.findIndex(isCopyrightPage);
  if (at < 0) return ranges;
  /** @type {[import('../../lib/pdfService.js').PageData | undefined, string][]} */
  const named = [
    [front[at - 1], '표1'],
    [front[at], '판권'],
    [front[at + 1], '표2'],
  ];
  /** @type {EditorialRange[]} */
  const out = [];
  for (const [page, label] of named) {
    if (!page) continue;
    if (label !== '판권' && !isTitlePageLike(page)) continue;
    const stamp = getPrintStamp(index, page.pageNum);
    out.push({
      title: label,
      label,
      kind: 'gap',
      start: stamp.printStart,
      end: stamp.printEnd,
      tocPage: stamp.printStart,
    });
  }
  return [...ranges, ...out].sort(
    (a, b) => a.start - b.start || a.title.localeCompare(b.title, 'ko'),
  );
}

/**
 * 목차 쪽·맨 앞 빈 칸을 gap으로 채운다.
 * @param {EditorialRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} tocSourcePages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @param {number} [pageStart=1]
 */
export function addGapRanges(
  ranges,
  tocSourcePages = [],
  index = null,
  pageStart = 1,
) {
  /** @type {EditorialRange[]} */
  const gaps = [];
  let tocMin = Infinity;
  let tocMax = -Infinity;
  if (tocSourcePages?.length && index) {
    for (const p of tocSourcePages) {
      const stamp = getPrintStamp(index, p.pageNum);
      tocMin = Math.min(tocMin, stamp.printStart);
      tocMax = Math.max(tocMax, stamp.printEnd);
    }
  }
  if (Number.isFinite(tocMin) && tocMax >= tocMin) {
    gaps.push({
      title: '목차',
      label: '목차',
      kind: 'gap',
      start: tocMin,
      end: tocMax,
      tocPage: tocMin,
    });
  }

  const occupied = [...ranges, ...gaps]
    .filter((r) => r.start != null)
    .sort((a, b) => a.start - b.start);
  let cursor = pageStart;
  for (const r of occupied) {
    if (r.start > cursor) {
      gaps.push({
        title: '',
        label: '',
        kind: 'gap',
        start: cursor,
        end: r.start - 1,
        tocPage: cursor,
      });
    }
    const rEnd = r.end == null ? r.start : r.end;
    cursor = Math.max(cursor, rEnd + 1);
  }

  return [...ranges, ...gaps].sort(
    (a, b) => a.start - b.start || a.title.localeCompare(b.title, 'ko'),
  );
}

/**
 * 표 소속(기대 구간) — 쪽마다 기대 구간을 고르는 규칙 (장 > 도비라 > 부 > 이름표).
 * @param {EditorialRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 * @returns {EditorialRange | null}
 */
/**
 * 표 소속(기대 구간) — 쪽마다 기대 구간을 고르는 규칙 (장 > 도비라 > 부 > 이름표).
 * @param {EditorialRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 * @returns {EditorialRange | null}
 */
export function expectedSheetRange(ranges, printPage, foundHashira = null) {
  return /** @type {EditorialRange | null} */ (
    expectedChapterRange(ranges, printPage, foundHashira)
  );
}

/**
 * 쪽 대장에 있는 마이너스 인쇄 쪽. 없으면 null.
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 * @returns {{ start: number, end: number } | null}
 */
export function negativePrintSpan(index) {
  if (!index?.size) return null;
  let start = 0;
  let end = 0;
  let any = false;
  for (const stamp of index.values()) {
    const lo = Math.min(stamp.printStart, stamp.printEnd);
    const hi = Math.max(stamp.printStart, stamp.printEnd);
    for (let page = lo; page <= hi; page += 1) {
      if (page >= 0) continue;
      if (!any || page < start) start = page;
      if (!any || page > end) end = page;
      any = true;
    }
  }
  return any ? { start, end } : null;
}

/**
 * 줄 칸 번호. 0쪽은 없으므로 음수와 양수가 한 줄이면 양수 칸을 하나 당긴다.
 * @param {number} page
 * @param {number} rowStart
 */
export function editorialSheetPageCol(page, rowStart) {
  const skipZero = rowStart < 0 && page > 0 ? 1 : 0;
  return page - rowStart + 1 - skipZero;
}

/**
 * @param {number} printPageCount
 * @param {number} [cols]
 * @param {number} [pageStart] 표 시작 인쇄 쪽. 0보다 작으면 그 쪽~-1 뒤 1쪽부터
 * @param {number} [negativeEnd]
 * @returns {{ rowIndex: number, start: number, end: number, pages: number[] }[]}
 */
export function buildSheetRows(
  printPageCount,
  cols = EDITORIAL_SHEET_COLS,
  pageStart = 1,
  negativeEnd = -1,
) {
  const n = Math.max(0, Math.floor(printPageCount));
  const startPage = Math.floor(pageStart);
  /** @type {number[]} */
  const pages = [];
  if (startPage < 0) {
    const endNeg = Math.min(-1, Math.floor(negativeEnd));
    for (let page = startPage; page <= endNeg; page += 1) pages.push(page);
    for (let page = 1; page <= n; page += 1) pages.push(page);
  } else {
    const from = Math.max(1, startPage);
    for (let page = from; page <= n; page += 1) pages.push(page);
  }
  /** @type {{ rowIndex: number, start: number, end: number, pages: number[] }[]} */
  const rows = [];
  for (let i = 0; i < pages.length; i += cols) {
    const slice = pages.slice(i, i + cols);
    if (!slice.length) continue;
    rows.push({
      rowIndex: rows.length,
      start: slice[0],
      end: slice[slice.length - 1],
      pages: slice,
    });
  }
  return rows;
}

/**
 * @param {EditorialRange[]} ranges
 */
function maxPrintPage(ranges) {
  let max = 0;
  for (const r of ranges) {
    if (r.start > max) max = r.start;
    if (r.end != null && r.end > max) max = r.end;
  }
  return max;
}

/**
 * 끝 페이지를 비워 둔 확인은 쪽 대장의 마지막 인쇄 쪽까지 표를 채운다.
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 */
function maxIndexedPrintPage(index) {
  let max = 0;
  if (!index) return max;
  for (const stamp of index.values()) {
    const hi = Math.max(stamp.printStart, stamp.printEnd);
    if (hi > max) max = hi;
  }
  return max;
}

/**
 * @param {import('./tocBodyCheck.js').TocBodyEntry[] | { title: string, tocPage: number | null }[]} entries
 * @param {import('../../lib/pdfService.js').PageData[]} [pages]
 * @param {import('./printPageIndex.js').PrintPageIndex} [index]
 * @param {import('../../lib/pdfService.js').PageData[]} [tocSourcePages]
 * @param {number | null} [totalPrintPages]
 * @param {unknown} [bodyStartPage] 시작 페이지 — 표는 이 인쇄 쪽부터
 * @param {import('../../lib/pdfService.js').PageData[]} [allPages] 표1·판권·표2를 찾을 전체 쪽
 */
export function buildEditorialSheet(
  entries,
  pages = [],
  index = null,
  tocSourcePages = [],
  totalPrintPages = null,
  bodyStartPage = null,
  allPages = pages,
) {
  const sheetStart =
    parseTocBodyStartPage(bodyStartPage) ??
    negativePrintSpan(index)?.start ??
    1;
  const base = trimRangesBeforeToc(
    buildChapterRanges(entries, pages, index),
    tocSourcePages,
    index,
  );
  const withDovira = addDoviraRanges(base);
  const withFront = addFrontMatterRanges(
    withDovira,
    allPages,
    index,
    tocSourcePages,
  );
  const ranges = addGapRanges(
    withFront,
    tocSourcePages,
    index,
    sheetStart < 0 ? sheetStart : 1,
  );
  const fromRanges = maxPrintPage(ranges);
  const printPageCount =
    totalPrintPages != null && Number.isFinite(totalPrintPages)
      ? Math.max(fromRanges, Math.floor(totalPrintPages))
      : Math.max(fromRanges, maxIndexedPrintPage(index));
  return {
    cols: EDITORIAL_SHEET_COLS,
    printPageCount,
    ranges,
    rows: buildSheetRows(
      printPageCount,
      EDITORIAL_SHEET_COLS,
      sheetStart,
      -1,
    ),
  };
}

/**
 * 본문 글자가 거의 없는 쪽(백면). 쪽수·공백·기호만 있으면 백면이다.
 * 글자층이 없어도 가운데에 그림·윤곽선 글자가 그려져 있으면 백면이 아니다.
 * @param {import('../../lib/pdfService.js').PageData | null | undefined} page
 */
export function isEditorialBlankPage(page) {
  const letters = String(page?.text ?? '').replace(/[^\p{L}]+/gu, '');
  if (letters.length >= 2) return false;
  return page?.centerInk !== true;
}

/**
 * 꼭지(띠가 없는 목차 항목)가 시작하는 인쇄 쪽. 띠가 시작하는 쪽은 뺀다.
 * @param {{ tocPage: number | null }[]} entries
 * @param {EditorialRange[]} ranges
 * @returns {Set<number>}
 */
export function editorialSheetItemPages(entries, ranges) {
  const starts = new Set((ranges ?? []).map((r) => r.start));
  /** @type {Set<number>} */
  const out = new Set();
  for (const e of entries ?? []) {
    if (e.tocPage == null || !Number.isFinite(e.tocPage)) continue;
    const page = Math.floor(e.tocPage);
    if (!starts.has(page)) out.add(page);
  }
  return out;
}

/**
 * 인쇄 쪽으로 백면 묶음.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {PrintPageIndex | null | undefined} index
 * @returns {Set<number>}
 */
export function editorialSheetBlankPrintPages(pages, index) {
  /** @type {Set<number>} */
  const set = new Set();
  for (const page of pages ?? []) {
    if (!isEditorialBlankPage(page)) continue;
    const stamp = index?.get?.(page.pageNum);
    if (!stamp) {
      set.add(page.pageNum);
      continue;
    }
    for (let print = stamp.printStart; print <= stamp.printEnd; print += 1) {
      set.add(print);
    }
  }
  return set;
}

/**
 * @param {PrintPageIndex} index
 * @param {number} printPage
 * @returns {number | null}
 */
export function filePageForPrint(index, printPage) {
  if (!index?.size) return null;
  for (const stamp of index.values()) {
    if (stampCoversPrint(stamp, printPage)) return stamp.pageNum;
  }
  return null;
}

/**
 * 검수와 같은 입력으로 편집배열표 생성
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null} [bodyStartPage]
 * @param {unknown} [excludePdfTocPages]
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @param {number | null} [totalPrintPages]
 * @param {{ joinAcrossLines?: boolean, context?: import('./tocBodyContext.js').TocBodyContext }} [options]
 *   context: 원고 준비를 이미 했으면 그대로 쓴다
 */
export function listEditorialSheet(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  totalPrintPages = null,
  options = {},
) {
  if (!pages?.length) {
    return {
      cols: EDITORIAL_SHEET_COLS,
      printPageCount: 0,
      ranges: [],
      rows: [],
      blankPages: new Set(),
      index: /** @type {import('./printPageIndex.js').PrintPageIndex} */ (
        new Map()
      ),
    };
  }
  const {
    bookPages,
    entries,
    index: contextIndex,
    tocSourcePages,
    searchPages,
  } =
    options.context ??
    prepareTocBodyContext(
      pages,
      tocBodyText,
      bodyStartPage,
      excludePdfTocPages,
      filePageToPrintLabel,
      options,
    );
  // 맞춘 곳 앞 번호가 뒤와 겹치면 배열표에서만 같은 간격으로 잇는다
  const index = continueLeadingPageNumbers(contextIndex) ?? contextIndex;
  const sheet = buildEditorialSheet(
    entries,
    searchPages,
    index,
    tocSourcePages,
    totalPrintPages,
    bodyStartPage,
    bookPages,
  );
  const blankPages = editorialSheetBlankPrintPages(bookPages, index);
  // 표1·판권·표2는 제목이 그림이라 글자가 없어도 백면이 아니다
  for (const r of sheet.ranges) {
    if (r.kind !== 'gap' || !FRONT_MATTER_LABELS.has(r.label)) continue;
    for (let p = r.start; p <= (r.end ?? r.start); p += 1) blankPages.delete(p);
  }
  return {
    ...sheet,
    index,
    blankPages,
    itemPages: editorialSheetItemPages(entries, sheet.ranges),
  };
}

/**
 * 한 줄에서 구간이 덮는 칸 조각 (격자 그리기용)
 * @param {EditorialRange[]} ranges
 * @param {number} rowStart
 * @param {number} rowEnd
 * @param {{ onceKinds?: Set<string> }} [opts]
 */
export function rowRangeSegments(ranges, rowStart, rowEnd, opts = {}) {
  const onceKinds = opts.onceKinds ?? new Set(['bu']);
  /** @type {{ range: EditorialRange, colStart: number, colEnd: number, showLabel: boolean }[]} */
  const out = [];
  for (const r of ranges) {
    const rEnd = r.end == null ? rowEnd : r.end;
    const a = Math.max(r.start, rowStart);
    const b = Math.min(rEnd, rowEnd);
    if (a > b) continue;
    let showLabel = Boolean(r.title);
    if (onceKinds.has(r.kind) && r.title) {
      const mid = Math.floor((r.start + (r.end ?? r.start)) / 2);
      showLabel = mid >= rowStart && mid <= rowEnd;
    }
    out.push({
      range: r,
      colStart: editorialSheetPageCol(a, rowStart),
      colEnd: editorialSheetPageCol(b, rowStart),
      showLabel,
    });
  }
  return out;
}
