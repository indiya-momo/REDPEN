/**
 * 면주(하시라) — 본문 쪽 가장자리 장 표시가 기대 장·목차 제목과 맞는지.
 * 목차 제목 찾기(runTocBodyCheck)와 분리. 검수 훅에서 결과를 붙인다.
 * 이 파일은 검사 진행만 맡고, 일은 아래 파일에 나뉘어 있다(여기서 함께 내보낸다).
 * - hashiraEdges.js: PDF 쪽 가장자리 읽기(글자 위치 → 가장자리 줄·자리)
 * - hashiraRules.js: 면주 판단 규칙(면주 후보, 자리 조사, 기대 장과 비교, 묶기)
 */
import { getPrintStamp } from './printPageIndex.js';
import {
  buildChapterRanges,
  chapterLabelPrefix,
  expectedChapterRange,
  trimRangesBeforeToc,
} from './chapterRanges.js';
import { prepareTocBodyContext } from './tocBodyContext.js';
import { readHashiraEdgesByPrintPage } from './hashiraEdges.js';
import {
  groupHashiraFindings,
  judgeHashira,
  matchesAnyRangeTitle,
  pickPageHashira,
  surveyHashiraPlacement,
} from './hashiraRules.js';

/** @typedef {'chapter' | 'text' | 'listed' | 'position' | 'missing-page'} HashiraIssue */
/** @typedef {{ text: string, shown?: string, v: 'top' | 'bottom', h: 'left' | 'center' | 'right' | 'unknown' }} HashiraSlot */
/** @typedef {import('./tocBodyCheck.js').TocBodyGroup} TocBodyGroup */
/** @typedef {import('./chapterRanges.js').ChapterRange} ChapterRange */
/** @typedef {{ slots: HashiraSlot[], edgeTexts: string[], hasText: boolean, hasFolio: boolean }} HashiraPageEdges */

export * from './hashiraEdges.js';
export * from './hashiraRules.js';

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null} [bodyStartPage]
 * @param {unknown} [excludePdfTocPages]
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @param {{ ranges?: ChapterRange[], joinAcrossLines?: boolean, context?: import('./tocBodyContext.js').TocBodyContext }} [options]
 *   context: 원고 준비를 이미 했으면 그대로 쓴다
 * @returns {TocBodyGroup[]}
 */
export function runHashiraCheck(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  options = {},
) {
  if (!pages?.length) return [];
  const { entries, index, tocSourcePages, searchPages } =
    options.context ??
    prepareTocBodyContext(
      pages,
      tocBodyText,
      bodyStartPage,
      excludePdfTocPages,
      filePageToPrintLabel,
      options,
    );

  // 편집배열표 ranges가 있으면 그대로 쓴다 (표가 기준). 없으면 여기서 만든다.
  const ranges = Array.isArray(options?.ranges) && options.ranges.length
    ? options.ranges
    : trimRangesBeforeToc(
        buildChapterRanges(entries, searchPages, index),
        tocSourcePages,
        index,
      );
  if (!ranges.length) return [];

  /** @type {{ printPage: number, pageNum: number, issue: HashiraIssue, expected: ChapterRange, found: string | null }[]} */
  const findings = [];

  // 1) 쪽마다 가장자리 줄을 읽는다
  /** @type {Map<number, { pageNum: number, slots: HashiraSlot[], edgeTexts: string[], hasText: boolean, hasFolio: boolean }>} */
  const rawByPrint = new Map();
  for (const page of searchPages) {
    const stamp = getPrintStamp(index, page.pageNum);
    const edgesByPrint = readHashiraEdgesByPrintPage(page, stamp);
    for (const [p, { slots, edgeTexts, hasText, hasFolio }] of edgesByPrint) {
      if (!rawByPrint.has(p)) {
        rawByPrint.set(p, { pageNum: page.pageNum, slots, edgeTexts, hasText, hasFolio });
      }
    }
  }

  // 2) 이 책의 면주 자리를 익힌다 — 장 이름이 가장 많이 놓인 자리(홀수·짝수쪽 따로)
  const home = learnHashiraHome(rawByPrint, ranges);

  // 3) 면주 자리에 있는 글만 면주로 본다 (표제지 큰 제목·미주 소제목은 자리가 달라 빠진다)
  const slotsByPrint = filterHashiraSlots(rawByPrint, home);
  for (const [printPage, cell] of slotsByPrint) {
    const edgeTexts = home
      ? cell.slots.filter((slot) => isAtHome(slot, printPage, home)).map((slot) => slot.text)
      : cell.edgeTexts;
    const found = pickPageHashira(
      edgeTexts,
      expectedChapterRange(ranges, printPage)?.title ?? null,
    );
    const expected = expectedChapterRange(ranges, printPage, found);
    if (!expected) continue;
    let issue = judgeHashira(found, expected);
    // 이름표 없는 면주(「Ⅱ. …」)가 다른 장 제목과 같으면 장이 어긋난 것
    if (
      issue == null &&
      found &&
      !chapterLabelPrefix(found) &&
      !matchesAnyRangeTitle(
        found,
        ranges.filter(
          (r) => r.start <= printPage && (r.end == null || printPage <= r.end),
        ),
      ) &&
      matchesAnyRangeTitle(found, ranges)
    ) {
      issue = 'chapter';
    }
    if (issue == null) continue;
    findings.push({
      printPage,
      pageNum: cell.pageNum,
      issue,
      expected,
      found,
    });
  }
  findings.sort((a, b) => a.printPage - b.printPage);

  const placement = surveyHashiraPlacement(slotsByPrint, ranges);
  const listed = placement.filter((g) => g.hashiraIssue === 'listed');
  const problems = [
    ...placement.filter((g) => g.hashiraIssue !== 'listed'),
    ...groupHashiraFindings(findings),
  ];
  // 면주 목록 칸은 해당 항목(분류) 수·불일치 수만 세고, 쪽 단추는 고칠 쪽만 (같은 홀짝 자리의 문제)
  for (const group of listed) {
    /** @type {Map<number, import('../../lib/ruleEngine.js').MatchInstance>} */
    const fix = new Map();
    for (const inst of problems.flatMap((g) => g.instances)) {
      const print = inst.printPage ?? inst.index;
      if (listed.length > 1 && group.hashiraParity && (print % 2 ? 'odd' : 'even') !== group.hashiraParity) continue;
      if (!fix.has(print)) fix.set(print, inst);
    }
    // 해당 항목 = 면주 분류 수(장 이름이면 이름 가짓수)
    group.hashiraItemCount = group.hashiraNames?.length || 1;
    group.hashiraFixCount = fix.size;
    group.instances = [...fix.values()].sort(
      (a, b) => (a.printPage ?? a.index) - (b.printPage ?? b.index),
    );
  }
  // 찾은 면주 목록을 먼저, 문제는 그 뒤에
  return [...listed, ...problems];
}

/**
 * @param {number} printPage
 */
function parityOfPrint(printPage) {
  return printPage % 2 ? 'odd' : 'even';
}

/**
 * 이 책의 면주 자리. 장 이름(이름표가 붙었거나 목차 제목과 같은 글)이 가장 많이 놓인 위·아래와 좌우.
 * 홀수쪽·짝수쪽이 둘 다 넉넉하면 따로 익힌다. 장 이름이 몇 쪽 없으면 익히지 않는다(null).
 * @param {Map<number, { slots: HashiraSlot[] }>} byPrint
 * @param {ChapterRange[]} ranges
 * @returns {Record<'odd' | 'even', { v: 'top' | 'bottom', h: HashiraSlot['h'] }> | null}
 */
export function learnHashiraHome(byPrint, ranges) {
  const starts = new Set(ranges.filter((r) => r.kind !== 'gap').map((r) => r.start));
  /** @type {{ parity: 'odd' | 'even', v: 'top' | 'bottom', h: HashiraSlot['h'] }[]} */
  const hits = [];
  for (const [p, cell] of byPrint) {
    if (starts.has(p)) continue;
    for (const slot of cell.slots) {
      if (!chapterLabelPrefix(slot.text) && !matchesAnyRangeTitle(slot.text, ranges)) continue;
      hits.push({ parity: parityOfPrint(p), v: slot.v, h: slot.h });
    }
  }
  if (hits.length < 5) return null;
  /** @param {typeof hits} list */
  const dom = (list) => {
    /** @type {Map<string, number>} */
    const count = new Map();
    for (const x of list) {
      const k = `${x.v}|${x.h}`;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
    const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const [v, h] = best.split('|');
    return { v: /** @type {'top' | 'bottom'} */ (v), h: /** @type {HashiraSlot['h']} */ (h) };
  };
  const odd = hits.filter((x) => x.parity === 'odd');
  const even = hits.filter((x) => x.parity === 'even');
  if (odd.length >= hits.length * 0.2 && even.length >= hits.length * 0.2) {
    return { odd: dom(odd), even: dom(even) };
  }
  const one = dom(hits);
  return { odd: one, even: one };
}

/**
 * @param {HashiraSlot} slot
 * @param {number} printPage
 * @param {Record<'odd' | 'even', { v: string, h: string }>} home
 */
function isAtHome(slot, printPage, home) {
  const want = home[parityOfPrint(printPage)];
  if (slot.v !== want.v) return false;
  return slot.h === 'unknown' || want.h === 'unknown' || slot.h === want.h;
}

/**
 * 면주 자리 조사에 넘길 자리. 면주 자리 밖에서 한 쪽에만 나온 글(표제지 제목·미주 소제목)은 뺀다.
 * 같은 자리에 여러 쪽 되풀이되는 글(짝수쪽 위 책 제목 등)은 남긴다.
 * @param {Map<number, { pageNum: number, slots: HashiraSlot[], hasText: boolean, hasFolio: boolean }>} byPrint
 * @param {Record<'odd' | 'even', { v: string, h: string }> | null} home
 */
function filterHashiraSlots(byPrint, home) {
  if (!home) return byPrint;
  /** @type {Map<string, number>} */
  const offCount = new Map();
  const offKey = (/** @type {HashiraSlot} */ slot, /** @type {number} */ p) =>
    `${parityOfPrint(p)}|${slot.v}|${slot.h}|${slot.text.replace(/\s+/g, '')}`;
  for (const [p, cell] of byPrint) {
    for (const slot of cell.slots) {
      if (isAtHome(slot, p, home)) continue;
      const k = offKey(slot, p);
      offCount.set(k, (offCount.get(k) ?? 0) + 1);
    }
  }
  /** @type {typeof byPrint} */
  const out = new Map();
  for (const [p, cell] of byPrint) {
    out.set(p, {
      ...cell,
      slots: cell.slots.filter(
        (slot) => isAtHome(slot, p, home) || (offCount.get(offKey(slot, p)) ?? 0) >= 2,
      ),
    });
  }
  return out;
}
