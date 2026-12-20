/**
 * 목차가 실린 쪽과 검사 범위 — 설정 칸 값 읽기, 목차 쪽 PDF에서 목차 글 뽑기, 본문 검사할 쪽 고르기.
 */
import { shouldInsertSpaceBetweenPdfItems } from '../../lib/pdfPageText.js';
import {
  buildPrintPageIndex,
  getPrintStamp,
  stampTouchesPrintSet,
} from './printPageIndex.js';
import { PART_ONLY_LINE_RE, ROMAN_ONLY_LINE_RE } from './tocEntries.js';

/** @typedef {import('./tocBodyCheck.js').TocBodyEntry} TocBodyEntry */

/**
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseTocBodyStartPage(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number.parseInt(String(value).trim(), 10);
  if (!Number.isFinite(n) || n === 0) return null;
  return n;
}

/**
 * 목차 줄에 적힌 쪽 중 가장 앞. 그 앞 장(표지·판권 등)은 본문으로 보지 않는다.
 * @param {TocBodyEntry[]} entries
 * @returns {number | null}
 */
export function minTocListedPage(entries) {
  let min = null;
  for (const e of entries) {
    const n = e.tocPage;
    if (n == null || !Number.isFinite(n) || n < 1) continue;
    const page = Math.floor(n);
    min = min == null ? page : Math.min(min, page);
  }
  return min;
}

/**
 * 본문 검색 시작 쪽 — 칸에 적은 쪽이 있으면 그걸 쓰고, 없으면 목차의 첫 쪽.
 * @param {unknown} bodyStartPage
 * @param {TocBodyEntry[]} entries
 * @returns {number | null}
 */
export function resolveTocBodySearchStart(bodyStartPage, entries) {
  const explicit = parseTocBodyStartPage(bodyStartPage);
  if (explicit != null) return explicit;
  const firstNumbered = entries.findIndex((e) => e.tocPage != null);
  if (firstNumbered > 0) return null;
  return minTocListedPage(entries);
}

/** @param {string} token */
function parseTocPageToken(token) {
  const t = token.trim().replace(/(?:쪽|P\.?)\s*$/iu, '');
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

/**
 * PDF 목차가 인쇄된 페이지(검색 제외). "18", "18-22", "17, 18, 19", "18~22쪽"
 * @param {unknown} value
 * @returns {Set<number>}
 */
export function parseTocBodyExcludePages(value) {
  /** @type {Set<number>} */
  const pages = new Set();
  if (value === null || value === undefined || value === '') return pages;
  const raw = String(value).trim();
  if (!raw) return pages;

  for (const part of raw.split(/[,，、]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(
      new RegExp(
        `^(-?\\d+)\\s*(?:[-–—~\\u2010-\\u2015\\uFF0D～])\\s*(-?\\d+)`,
      ),
    );
    if (range) {
      const a = parseTocPageToken(range[1]);
      const b = parseTocPageToken(range[2]);
      if (a != null && b != null) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let p = lo; p <= hi; p++) pages.add(p);
      }
      continue;
    }
    const n = parseTocPageToken(trimmed);
    if (n != null) pages.add(n);
  }
  return pages;
}

/**
 * 사용자가 적은 목차 페이지에 해당하는 장만.
 * 「쪽 맞추기」가 있으면 그 인쇄 쪽, 없으면 파일 쪽. 면주(folio)로 다른 장을 보태지 않는다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {unknown} tocPageRange
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {import('../../lib/pdfService.js').PageData[]}
 */
export function pagesMatchingTocRange(
  pages,
  tocPageRange,
  filePageToPrintLabel,
) {
  const wanted = parseTocBodyExcludePages(tocPageRange);
  if (!wanted.size || !Array.isArray(pages) || !pages.length) return [];
  const settingIndex = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  return pages.filter((p) =>
    stampTouchesPrintSet(getPrintStamp(settingIndex, p.pageNum), wanted),
  );
}

/**
 * item transform y로 같은 줄만 한 줄. 다른 y는 다른 줄.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {string[]}
 */
export function physicalTocLinesFromPage(page) {
  const items = (page?.items ?? []).filter((it) => 'str' in it && it.str);
  if (!items.length) return [];
  // 펼침면(왼쪽 쪽·오른쪽 쪽)이 한 장에 실린 목차는 쪽마다 따로 읽는다 — 높이가 같은 두 쪽 줄이 한 줄로 섞이지 않게
  const gutter = findTocSpreadGutter(items);
  if (gutter != null) {
    const left = items.filter((it) => (it.transform?.[4] ?? 0) < gutter);
    const right = items.filter((it) => (it.transform?.[4] ?? 0) >= gutter);
    return [...tocLinesOfItems(left), ...tocLinesOfItems(right)];
  }
  return tocLinesOfItems(items);
}

/**
 * 한 장에 두 쪽이 나란히 실렸는가 — 가운데쯤에 글이 하나도 걸치지 않는 세로 틈이 있고,
 * 양쪽 모두 글자 줄이 여러 개면 그 틈의 x. (오른쪽 쪽수 단만 있는 한 쪽 목차는 아니다)
 * @param {{ str?: string, width?: number, transform?: number[] }[]} items
 * @returns {number | null}
 */
function findTocSpreadGutter(items) {
  const spans = items
    .filter((it) => String(it.str ?? '').trim())
    .map((it) => {
      const x0 = it.transform?.[4] ?? 0;
      const w = Number(it.width) || 0;
      return { x0, x1: x0 + Math.max(w, 0), it };
    });
  if (spans.length < 6) return null;
  const lo = Math.min(...spans.map((s) => s.x0));
  const hi = Math.max(...spans.map((s) => s.x1));
  const width = hi - lo;
  if (!(width > 0)) return null;
  // 가운데 40~60% 안에서 글이 걸치지 않는 가장 넓은 틈
  const from = lo + width * 0.4;
  const to = lo + width * 0.6;
  const cuts = spans
    .filter((s) => s.x1 > from && s.x0 < to)
    .map((s) => [Math.max(s.x0, from), Math.min(s.x1, to)])
    .sort((a, b) => a[0] - b[0]);
  let best = null;
  let bestW = 0;
  let cursor = from;
  for (const [a, b] of [...cuts, [to, to]]) {
    if (a - cursor > bestW) {
      bestW = a - cursor;
      best = (a + cursor) / 2;
    }
    cursor = Math.max(cursor, b);
  }
  if (best == null || bestW < width * 0.02) return null;
  /** @param {typeof spans} side */
  const letterLines = (side) =>
    new Set(
      side
        .filter((s) => /\p{L}/u.test(String(s.it.str)))
        .map((s) => Math.round((s.it.transform?.[5] ?? 0) / 4)),
    ).size;
  const left = spans.filter((s) => s.x0 < best);
  const right = spans.filter((s) => s.x0 >= best);
  if (letterLines(left) < 3 || letterLines(right) < 3) return null;
  return best;
}

/**
 * 글자 조각 높이(pt).
 * @param {{ transform?: number[] }} item
 */
function tocItemHeight(item) {
  return Math.hypot(item.transform?.[2] ?? 0, item.transform?.[3] ?? 0);
}

/**
 * @param {string} s
 */
function hasTocLetter(s) {
  return /\p{L}/u.test(String(s ?? ''));
}

/**
 * 한 줄 조각을 글자로 잇는다. 글자 크기가 바뀌는 자리(제목→부제)에도 띄어 쓴다.
 * @param {{ str?: string, width?: number, transform?: number[] }[]} row
 */
function joinTocRowItems(row) {
  let text = '';
  for (let i = 0; i < row.length; i += 1) {
    const item = row[i];
    if (i > 0) {
      const prev = row[i - 1];
      const gap =
        (item.transform?.[4] ?? 0) -
        ((prev.transform?.[4] ?? 0) + (Number(prev.width) || 0));
      const gapH = Math.max(tocItemHeight(prev), 8) * 0.35;
      const styleChange =
        hasTocLetter(prev.str) &&
        hasTocLetter(item.str) &&
        Math.abs(tocItemHeight(prev) - tocItemHeight(item)) >= 0.5;
      if (
        shouldInsertSpaceBetweenPdfItems(
          gap,
          gapH,
          prev.str ?? '',
          item.str ?? '',
        ) ||
        styleChange
      ) {
        text += ' ';
      }
    }
    text += item.str;
  }
  return text.trim();
}

/**
 * @param {{ str?: string, width?: number, transform?: number[] }[]} items
 * @returns {string[]}
 */
function tocLinesOfItems(items) {
  if (!items.length) return [];
  /** @type {{ y: number, items: typeof items }[]} */
  const lines = [];
  for (const item of items) {
    const y = item.transform?.[5] ?? 0;
    const lineH =
      Math.max(
        Math.hypot(item.transform?.[2] ?? 0, item.transform?.[3] ?? 0),
        8,
      ) * 0.55;
    let line = lines.find((l) => Math.abs(l.y - y) <= lineH);
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }
  lines.sort((a, b) => b.y - a.y);
  /** @type {string[]} */
  const out = [];
  for (const line of lines) {
    const row = line.items
      .slice()
      .sort((a, b) => (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0));
    const text = joinTocRowItems(row);
    if (!text) continue;
    // 「• 쪽수」만 남은 줄에 글자가 모두 작은 글씨면(제목 다음 줄에 놓인 부제) 앞 줄 제목에 이어 붙인다
    const bullet = row.find((it) => String(it.str ?? '').includes('•'));
    const letterItems = row.filter(
      (it) => hasTocLetter(it.str) && String(it.str ?? '').trim(),
    );
    if (bullet && letterItems.length) {
      const bulletH = tocItemHeight(bullet);
      const maxLetterH = Math.max(...letterItems.map((it) => tocItemHeight(it)));
      if (maxLetterH <= bulletH * 0.85 && out.length) {
        out[out.length - 1] = `${out[out.length - 1]} ${text}`;
        continue;
      }
    }
    out.push(text);
  }
  return out;
}

function compactTocExtractLine(s) {
  return String(s ?? '').replace(/\s+/g, '');
}

function isTocExtractLabelLine(line) {
  const t = String(line ?? '').trim();
  return (
    PART_ONLY_LINE_RE.test(t) ||
    ROMAN_ONLY_LINE_RE.test(t) ||
    /^(PART|CHAPTER|CHAPER)\b/i.test(t)
  );
}

/**
 * 좌표 글(item)에 없는 PART·로마 번호가 page.text에만 있으면 끼워 넣는다.
 * @param {string[]} physical
 * @param {string} pageText
 */
function mergePhysicalWithTextLabels(physical, pageText) {
  const textLines = String(pageText ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!physical.length || !textLines.length) return physical;
  const out = physical.slice();
  const blob = compactTocExtractLine(out.join('\n'));
  for (let i = 0; i < textLines.length; i += 1) {
    const line = textLines[i];
    if (!isTocExtractLabelLine(line)) continue;
    const compact = compactTocExtractLine(line);
    if (!compact) continue;
    const existingIdx = out.findIndex((p) => {
      const pc = compactTocExtractLine(p);
      return pc.includes(compact) || compact.includes(pc);
    });
    if (existingIdx >= 0) {
      if (compact.length > compactTocExtractLine(out[existingIdx]).length) {
        out[existingIdx] = line;
      }
      continue;
    }
    if (blob.includes(compact)) continue;
    const next = textLines
      .slice(i + 1)
      .find((t) => t && !isTocExtractLabelLine(t));
    const idx = next
      ? out.findIndex((p) => {
          const pc = compactTocExtractLine(p);
          const nc = compactTocExtractLine(next);
          return pc.includes(nc) || nc.includes(pc);
        })
      : -1;
    if (idx >= 0) out.splice(idx, 0, line);
    else out.push(line);
  }
  return out;
}

/**
 * 목차 페이지에 해당하는 PDF 쪽에서 목차 글을 뽑는다.
 * 글자 좌표가 있으면 같은 y만 한 줄로 두고, 다른 줄은 이어 붙이지 않는다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {unknown} tocPageRange
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {string}
 */
export function extractTocTextFromPdfPages(
  pages,
  tocPageRange,
  filePageToPrintLabel,
) {
  return pagesMatchingTocRange(pages, tocPageRange, filePageToPrintLabel)
    .map((p) => {
      const physical = physicalTocLinesFromPage(p);
      if (physical.length) {
        return mergePhysicalWithTextLabels(physical, p.text).join('\n');
      }
      return String(p.text ?? '').trim();
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * 검색 대상 장 고르기 — 쪽 대장 기준.
 * - 본문 시작 쪽(인쇄 쪽) 앞의 장은 뺀다.
 * - 목차판(인쇄 쪽 목록)이 하나라도 실린 장은 뺀다. (목차 줄 자체가 제목으로 잡히지 않게)
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {number | null | undefined} startPage 본문 시작 인쇄 쪽
 * @param {unknown} excludePages 목차판 인쇄 쪽 ("18-23")
 * @param {import('./printPageIndex.js').PrintPageIndex} index 쪽 대장
 */
export function filterPagesForTocBodyCheck(pages, startPage, excludePages, index) {
  const excludePrint = parseTocBodyExcludePages(excludePages);
  const from = parseTocBodyStartPage(startPage);
  return pages.filter((p) => {
    const stamp = getPrintStamp(index, p.pageNum);
    // 면주가 한 장 앞(파일 5=인쇄 4)이어도 목차 5쪽 제목이 있는 파일 5는 남긴다
    if (
      from != null &&
      stamp.printEnd < from &&
      (from < 0 || p.pageNum < from)
    ) {
      return false;
    }
    if (excludePrint.size && stampTouchesPrintSet(stamp, excludePrint)) {
      return false;
    }
    return true;
  });
}
