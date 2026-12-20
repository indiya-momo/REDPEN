/**
 * 편집배열표 — 구간·도비라·32칸 줄. 목차·면주 검수의 기준 데이터.
 */
import { getTextItemFontSize } from '../../lib/pdfHeadingExtract.js';
import { readHashiraEdgesByPrintPage } from './hashiraEdges.js';
import {
  buMatchOnBlob,
  compactTitleText,
  buildChapterRanges,
  expectedChapterRange,
  trimRangesBeforeToc,
} from './chapterRanges.js';
import { continueLeadingPageNumbers } from './leadingPageNumbers.js';
import { pageLeaves } from './spreadLeaves.js';
import { getPrintStamp, stampCoversPrint } from './printPageIndex.js';
import { parseTocBodyStartPage } from './tocSource.js';
import { prepareTocBodyContext } from './tocBodyContext.js';
import { printedLeafOfTitle } from './tocBodyCheck.js';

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

/** 도비라를 머리 시작 쪽 앞에서 찾아볼 쪽 수 */
const DOVIRA_LOOKBACK = 4;

/**
 * 머리(부·장 띠) 시작점의 도비라. 이름과 상관없이 책이 정한 층마다:
 * 쪽 번호가 없고 그 머리의 이름표·제목이 있는 쪽(뒤에 붙은 백면까지)이 도비라다.
 * 한 층의 시작점 가운데 절반 이상에 도비라가 있으면 그 층은 도비라가 있는 층으로 보고,
 * 도비라가 목차 쪽수보다 앞에 있으면 도비라 쪽부터 구간을 시작한다(앞 구간은 그 앞에서 끊는다).
 * 어느 층에서도 못 찾으면 예전처럼 부 시작~첫 장 앞을 부 도비라로 둔다.
 * @param {EditorialRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex | null} index
 * @returns {EditorialRange[]}
 */
export function addHeadingDoviras(ranges, pages, index) {
  if (!pages?.length || !index) return addDoviraRanges(ranges);
  /** @type {Map<number, { folio: boolean, text: boolean, blank: boolean, blob: string, spreadBlob: string }>} */
  const info = new Map();
  for (const page of pages) {
    const stamp = getPrintStamp(index, page.pageNum);
    const blankPage = isEditorialBlankPage(page);
    // 펼침면은 인쇄 쪽별 글을 따로 본다 — 반대쪽 면 제목을 이 쪽 제목으로 오인하지 않게
    const leafBlobs = new Map(
      pageLeaves(page, stamp).map((leaf) => [
        leaf.printPage,
        compactTitleText(leaf.text ?? ''),
      ]),
    );
    // 제목이 펼침면 양쪽에 걸쳐 놓인 도비라(예: 왼쪽 「E.E.A.S.Y」 + 오른쪽 「9장 .로 하는 …」)
    const spreadBlob = [...leafBlobs.values()].join('');
    for (const [p, e] of readHashiraEdgesByPrintPage(page, stamp)) {
      if (info.has(p)) continue;
      info.set(p, {
        folio: e.hasFolio,
        text: e.hasText,
        blank: blankPage || !e.hasText,
        blob: leafBlobs.get(p) ?? '',
        spreadBlob,
      });
    }
  }
  /** @param {EditorialRange} r @param {number} p */
  const isOpener = (r, p) => {
    const cell = info.get(p);
    if (!cell || cell.folio || !cell.text) return false;
    const own = buMatchOnBlob(r, cell.blob);
    if (own.strong || own.weak) return true;
    if (cell.spreadBlob && cell.spreadBlob !== cell.blob) {
      // 본문이 빽빽한 쪽은 펼침면 도비라로 보지 않는다 (첫 꼭지 제목이 장 제목 머리와 겹쳐도)
      if (!isTitlePageLike({ text: cell.blob }) || !isTitlePageLike({ text: cell.spreadBlob })) {
        return false;
      }
      // 이 쪽 글 자체가 제목의 한 조각(이름표 또는 제목 머리)을 가져야 펼침면 도비라로 본다
      // (면주·쪽수만 있는 쪽이 반대쪽 제목에 끌리지 않게)
      const lab = compactTitleText(r.label);
      const restStart = r.title.indexOf(r.label);
      const restHead = compactTitleText(
        restStart >= 0 ? r.title.slice(restStart + r.label.length) : r.title,
      ).slice(0, 6);
      const sharesOwn =
        (lab.length >= 2 && cell.blob.includes(lab)) ||
        (restHead.length >= 2 && cell.blob.includes(restHead));
      if (!sharesOwn) return false;
      const spread = buMatchOnBlob(r, cell.spreadBlob);
      return spread.strong || spread.weak;
    }
    return false;
  };
  /** @param {number} p */
  const isBlank = (p) => info.get(p)?.blank === true;

  const heads = ranges.filter(
    (r) => r.kind === 'bu' || r.kind === 'jang' || r.kind === 'named',
  );
  /** @type {Map<EditorialRange, { start: number, end: number }>} */
  const found = new Map();
  for (const r of heads) {
    // 바로 앞 구간이 끝나는 곳보다 앞으로는 가지 않는다
    const prevStart = Math.max(
      -Infinity,
      ...ranges.filter((q) => q !== r && q.start < r.start && q.end === r.start - 1).map((q) => q.start),
    );
    const lower = Math.max(r.start - DOVIRA_LOOKBACK, prevStart + 1);
    let start = null;
    // 목차 쪽수 쪽 자체가 도비라일 수도, 그 바로 앞(백면 너머)일 수도 있다
    if (isOpener(r, r.start)) start = r.start;
    for (let p = r.start - 1; p >= lower; p -= 1) {
      if (isOpener(r, p)) start = p;
      else if (!isBlank(p)) break;
    }
    if (start == null) continue;
    // 뒤에 붙은 백면·같은 도비라 쪽까지 (다음 구간 시작 앞까지, 읽지 못한 쪽은 도비라 쪽으로 본다)
    const nextStart = Math.min(
      Infinity,
      ...ranges.filter((q) => q.start > r.start).map((q) => q.start),
    );
    const stop = Math.min(nextStart, r.end + 1, start + DOVIRA_LOOKBACK * 2);
    let end = start;
    for (let p = end + 1; p < stop && (isOpener(r, p) || isBlank(p) || !info.has(p)); p += 1) end = p;
    found.set(r, { start, end });
  }

  // 시작점의 절반 이상에 도비라가 있는 층만
  /** @type {Set<string>} */
  const kinds = new Set();
  for (const kind of ['bu', 'jang']) {
    // 이 PDF에 실린 시작점만 센다 (책 일부만 올린 경우)
    const all = heads.filter((r) => r.kind === kind && info.has(r.start));
    const hit = all.filter((r) => found.has(r));
    if (all.length && hit.length >= Math.max(1, all.length * 0.5)) kinds.add(kind);
  }
  // 이름표(들어가는 말 등)도 제목만 있는 쪽이 있으면 그 쪽을 도비라로 둔다
  /** @type {EditorialRange[]} */
  const namedDoviras = [];
  for (const r of ranges) {
    if (r.kind !== 'named') continue;
    const d = found.get(r);
    if (!d) continue;
    namedDoviras.push({
      title: `${r.label} 도비라`,
      label: r.label,
      kind: 'dovira',
      start: d.start,
      end: d.end,
      tocPage: d.start,
    });
  }
  if (!kinds.size) {
    return [...addDoviraRanges(ranges), ...namedDoviras].sort(
      (a, b) => a.start - b.start || a.title.localeCompare(b.title, 'ko'),
    );
  }

  const moved = ranges.map((r) => ({ ...r }));
  /** @type {EditorialRange[]} */
  const doviras = [];
  ranges.forEach((r, i) => {
    const d = found.get(r);
    if (!d || !kinds.has(r.kind)) return;
    if (d.start < r.start) {
      for (const q of moved) {
        if (q !== moved[i] && q.end === r.start - 1 && q.start < d.start) q.end = d.start - 1;
      }
      moved[i].start = d.start;
      moved[i].tocPage = d.start;
    }
    doviras.push({
      title: `${r.label} 도비라`,
      label: r.label,
      kind: 'dovira',
      start: d.start,
      end: d.end,
      tocPage: d.start,
    });
  });
  // 도비라를 못 찾은 층이 부면 예전처럼 부 도비라를 둔다
  const out = kinds.has('bu')
    ? [...moved, ...doviras, ...namedDoviras]
    : [
        ...addDoviraRanges([...moved, ...doviras]).filter(
          (r) => r.kind !== 'dovira' || doviras.includes(r) || moved.some((q) => q.kind === 'bu' && q.label === r.label),
        ),
        ...namedDoviras,
      ];
  return out.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title, 'ko'));
}

/** 판권 쪽 표시: ISBN, 펴낸이·펴낸곳, 발행인·발행처, ○쇄 발행 */
const COPYRIGHT_PAGE_MARK_RE =
  /ISBN|펴낸\s*(?:이|곳)|발행\s*(?:인|처)|\d\s*쇄\s*(?:발행|펴냄)/giu;

/** 저작권 표시 쪽 — 판권과 다른 표시 */
const COPYRIGHT_NOTICE_RE = /Copyright|©|ⓒ/iu;

const FRONT_MATTER_LABELS = new Set(['표1', '판권', '표2', '©']);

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
 * 저작권 표시(Copyright·©·ⓒ)가 있는 쪽인지. 판권 쪽과는 다른 표시다.
 * @param {import('../../lib/pdfService.js').PageData} page
 */
export function hasCopyrightNotice(page) {
  return COPYRIGHT_NOTICE_RE.test(String(page?.text ?? ''));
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
  // 펼침면은 인쇄 쪽별로 본다 — 왼쪽에만 있는 판권·저작권 표시가 오른쪽 면까지 덮지 않게
  /** @type {(import('./spreadLeaves.js').PageLeaf)[]} */
  const leaves = [];
  for (const page of [...pages].sort((a, b) => a.pageNum - b.pageNum)) {
    const stamp = getPrintStamp(index, page.pageNum);
    for (const leaf of pageLeaves(page, stamp)) {
      if (leaf.printPage < limit) leaves.push(leaf);
    }
  }
  /** @type {EditorialRange[]} */
  const out = [];
  /** @param {import('./spreadLeaves.js').PageLeaf} leaf @param {string} label */
  const pushLeaf = (leaf, label) => {
    out.push({
      title: label,
      label,
      kind: 'gap',
      start: leaf.printPage,
      end: leaf.printPage,
      tocPage: leaf.printPage,
    });
  };
  const at = leaves.findIndex(isCopyrightPage);
  /** @type {Set<number>} */
  const taken = new Set();
  if (at >= 0) {
    /** @type {[import('./spreadLeaves.js').PageLeaf | undefined, string][]} */
    const named = [
      [leaves[at - 1], '표1'],
      [leaves[at], '판권'],
      [leaves[at + 1], '표2'],
    ];
    for (const [leaf, label] of named) {
      if (!leaf) continue;
      if (label !== '판권' && !isTitlePageLike(leaf)) continue;
      pushLeaf(leaf, label);
      taken.add(leaf.printPage);
    }
  }
  // 판권과 별개로 저작권 표시(Copyright·©·ⓒ)만 있는 쪽은 ©로 둔다
  for (const leaf of leaves) {
    if (taken.has(leaf.printPage)) continue;
    if (!hasCopyrightNotice(leaf)) continue;
    pushLeaf(leaf, '©');
  }
  if (!out.length) return ranges;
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
  const withDovira = addHeadingDoviras(base, pages, index);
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
  if (letters.length >= 2) {
    // 글자 조각이 모두 작은 면주·쪽번호 글씨뿐이면 빈 쪽이다 (본문·제목 글씨가 있는 쪽은 빼고)
    const letterItems = (Array.isArray(page?.items) ? page.items : []).filter(
      (it) => typeof it?.str === 'string' && /\p{L}/u.test(it.str),
    );
    if (letterItems.length && letterItems.every((it) => getTextItemFontSize(it) < 9)) {
      return page?.centerInk !== true;
    }
    return false;
  }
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
 * 목차 항목 가운데 띠 구간이 아닌 항목(꼭지) — 목차에 적힌 쪽수 그대로.
 * @param {{ title: string, tocPage: number | null }[]} entries
 * @param {EditorialRange[]} ranges
 * @returns {{ page: number, title: string, order: number }[]}
 */
export function editorialSheetEntryItems(entries, ranges) {
  const starts = new Set((ranges ?? []).map((r) => r.start));
  /** @type {{ page: number, title: string, order: number }[]} */
  const out = [];
  (entries ?? []).forEach((e, order) => {
    if (e.tocPage == null || !Number.isFinite(e.tocPage)) return;
    const page = Math.floor(e.tocPage);
    if (starts.has(page)) return;
    const title = String(e.title ?? '').trim();
    if (!title) return;
    out.push({ page, title, order });
  });
  return out.sort((a, b) => a.page - b.page || a.order - b.order);
}

/**
 * 목차에 쪽수 없이 적힌 꼭지(♥ 목록 등)의 시작 인쇄 쪽과 제목 — 본문 검수 결과에서 가져온다.
 * 띠 구간(부·장·이름표)에 해당하는 항목과 찾지 못한 항목은 뺀다.
 * @param {import('./tocBodyCheck.js').TocBodyGroup[]} groups
 * @param {EditorialRange[]} ranges
 * @param {import('./printPageIndex.js').PrintPageIndex | null} index
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @returns {{ page: number, title: string }[]}
 */
export function editorialSheetFoundItems(groups, ranges, index, pages) {
  const starts = new Set((ranges ?? []).map((r) => r.start));
  /** @param {string} s */
  const norm = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase();
  const bandNames = new Set();
  for (const r of ranges ?? []) {
    if (r?.title) bandNames.add(norm(r.title));
    if (r?.label) bandNames.add(norm(r.label));
  }
  const pageByNum = new Map((pages ?? []).map((p) => [p.pageNum, p]));
  /** @type {{ page: number, title: string }[]} */
  const out = [];
  if (!index) return out;
  for (const g of groups ?? []) {
    if (!g || g.tocHashira || g.tocLineIndex == null) continue;
    if (g.tocListedPage != null) continue;
    if (g.tocStatus === 'missing' || g.tocStatus === 'outline-extra') continue;
    if (bandNames.has(norm(g.label))) continue;
    const title = String(g.label ?? '').trim();
    if (!title) continue;
    let bestPage = null;
    for (const inst of g.instances ?? []) {
      const stamp = getPrintStamp(index, inst.pageNum);
      const leaf = printedLeafOfTitle(
        stamp,
        pageByNum.get(inst.pageNum),
        inst,
      );
      if (leaf != null && !starts.has(leaf)) {
        bestPage = leaf;
        break;
      }
    }
    if (bestPage != null) {
      out.push({ page: bestPage, title, order: g.tocLineIndex });
    }
  }
  return out.sort((a, b) => a.page - b.page || a.order - b.order);
}

/**
 * 꼭지 목록 합치기 — 같은 쪽·같은 제목은 한 번만, 쪽 순서로.
 * @param {{ page: number, title: string }[]} base
 * @param {{ page: number, title: string }[]} extra
 */
export function mergeEditorialSheetItems(base, extra) {
  /** @type {Map<string, { page: number, title: string, order: number }>} */
  const byKey = new Map();
  for (const it of [...(base ?? []), ...(extra ?? [])]) {
    if (!it || !Number.isFinite(it.page)) continue;
    const title = String(it.title ?? '').trim();
    if (!title) continue;
    const order = Number.isFinite(it.order) ? it.order : Number.MAX_SAFE_INTEGER;
    const key = `${it.page}|${title.replace(/\s+/g, '')}`;
    if (!byKey.has(key)) byKey.set(key, { page: it.page, title, order });
  }
  return [...byKey.values()].sort(
    (a, b) =>
      a.page - b.page ||
      a.order - b.order ||
      a.title.localeCompare(b.title, 'ko'),
  );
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
      itemPages: new Set(),
      items: [],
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
    items: editorialSheetEntryItems(entries, sheet.ranges),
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
