/**
 * 편집배열표 — 구간·도비라·32칸 줄. 목차·면주 검수의 기준 데이터.
 */
import { buildHashiraChapterRanges, expectedHashiraChapter } from './hashiraCheck.js';
import {
  buildPrintPageIndex,
  getPrintStamp,
  stampCoversPrint,
} from './printPageIndex.js';
import {
  filterPagesForTocBodyCheck,
  pagesMatchingTocRange,
  parseTocBodyEntries,
  parseTocBodyExcludePages,
  resolveTocBodySearchStart,
  selectTocListingEntries,
} from './tocBodyCheck.js';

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
 * 목차 인쇄 쪽 직전에서 named 등을 끊는다.
 * @param {EditorialRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} tocSourcePages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 */
export function trimRangesBeforeToc(ranges, tocSourcePages, index) {
  if (!ranges.length || !tocSourcePages?.length || !index) return ranges;
  let tocMin = Infinity;
  for (const p of tocSourcePages) {
    const stamp = getPrintStamp(index, p.pageNum);
    tocMin = Math.min(tocMin, stamp.printStart);
  }
  if (!Number.isFinite(tocMin)) return ranges;
  return ranges
    .map((r) => {
      if (r.start >= tocMin) return r;
      if (r.end != null && r.end < tocMin) return r;
      return { ...r, end: tocMin - 1 };
    })
    .filter((r) => r.end == null || r.end >= r.start);
}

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
 * 표 소속(기대 구간) — hashiraCheck의 기대 장과 같은 규칙 (장 > 도비라 > 부 > 이름표).
 * @param {EditorialRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 * @returns {EditorialRange | null}
 */
/**
 * 표 소속(기대 구간) — hashiraCheck의 기대 장과 같은 규칙 (장 > 도비라 > 부 > 이름표).
 * @param {EditorialRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 * @returns {EditorialRange | null}
 */
export function expectedSheetRange(ranges, printPage, foundHashira = null) {
  return /** @type {EditorialRange | null} */ (
    expectedHashiraChapter(ranges, printPage, foundHashira)
  );
}

/**
 * @param {number} printPageCount
 * @param {number} [cols]
 * @returns {{ rowIndex: number, start: number, end: number, pages: number[] }[]}
 */
export function buildSheetRows(printPageCount, cols = EDITORIAL_SHEET_COLS) {
  const n = Math.max(0, Math.floor(printPageCount));
  /** @type {{ rowIndex: number, start: number, end: number, pages: number[] }[]} */
  const rows = [];
  for (let start = 1; start <= n; start += cols) {
    const end = Math.min(start + cols - 1, n);
    const pages = [];
    for (let p = start; p <= end; p += 1) pages.push(p);
    rows.push({
      rowIndex: rows.length,
      start,
      end,
      pages,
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
 * @param {import('./tocBodyCheck.js').TocBodyEntry[] | { title: string, tocPage: number | null }[]} entries
 * @param {import('../../lib/pdfService.js').PageData[]} [pages]
 * @param {import('./printPageIndex.js').PrintPageIndex} [index]
 * @param {import('../../lib/pdfService.js').PageData[]} [tocSourcePages]
 * @param {number | null} [totalPrintPages]
 */
export function buildEditorialSheet(
  entries,
  pages = [],
  index = null,
  tocSourcePages = [],
  totalPrintPages = null,
) {
  const base = trimRangesBeforeToc(
    buildHashiraChapterRanges(entries, pages, index),
    tocSourcePages,
    index,
  );
  const withDovira = addDoviraRanges(base);
  const ranges = addGapRanges(withDovira, tocSourcePages, index, 1);
  const fromRanges = maxPrintPage(ranges);
  const printPageCount =
    totalPrintPages != null && Number.isFinite(totalPrintPages)
      ? Math.max(fromRanges, Math.floor(totalPrintPages))
      : fromRanges;
  return {
    cols: EDITORIAL_SHEET_COLS,
    printPageCount,
    ranges,
    rows: buildSheetRows(printPageCount),
  };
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
 */
export function listEditorialSheet(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  totalPrintPages = null,
) {
  if (!pages?.length) {
    return {
      cols: EDITORIAL_SHEET_COLS,
      printPageCount: 0,
      ranges: [],
      rows: [],
      index: /** @type {import('./printPageIndex.js').PrintPageIndex} */ (
        new Map()
      ),
    };
  }
  const parsed = parseTocBodyEntries(tocBodyText);
  const entries =
    parseTocBodyExcludePages(excludePdfTocPages).size > 0
      ? selectTocListingEntries(parsed)
      : parsed;
  const index = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  const tocSourcePages = pagesMatchingTocRange(
    pages,
    excludePdfTocPages,
    filePageToPrintLabel,
  );
  const tocFileNums = new Set(tocSourcePages.map((p) => p.pageNum));
  const searchPages = filterPagesForTocBodyCheck(
    pages,
    resolveTocBodySearchStart(bodyStartPage, entries),
    excludePdfTocPages,
    index,
  ).filter((p) => !tocFileNums.has(p.pageNum));
  const sheet = buildEditorialSheet(
    entries,
    searchPages,
    index,
    tocSourcePages,
    totalPrintPages,
  );
  return { ...sheet, index };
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
      colStart: a - rowStart + 1,
      colEnd: b - rowStart + 1,
      showLabel,
    });
  }
  return out;
}
