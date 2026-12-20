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
  // 도비라(부·장 제목면) 쪽은 면주가 직전 장 이름 그대로 남는 책이 있어 면주 판정에서 뺀다
  for (const printPage of [...slotsByPrint.keys()]) {
    const onDovira = ranges.some(
      (r) =>
        r.kind === 'dovira' &&
        r.start <= printPage &&
        (r.end == null || printPage <= r.end),
    );
    if (onDovira) slotsByPrint.delete(printPage);
  }
  for (const [printPage, cell] of slotsByPrint) {
    // filterHashiraSlots가 이미 홈 자리 글이거나 여러 쪽 되풀이되는 글(짝수쪽 책 제목 등)만 남겼다.
    // 여기서 홈 자리로 다시 거르면, 장 이름이 한쪽 면에만 있는 책(홀수쪽 장 이름·짝수쪽 책 제목)에서
    // 반대쪽 고정 면주가 통째로 빠진다.
    const pageSlots = cell.slots;
    const edgeTexts = pageSlots.map((slot) => slot.text);
    const found = pickPageHashira(
      edgeTexts,
      expectedChapterRange(ranges, printPage)?.title ?? null,
    );
    // 띄어쓰기가 살아 있는 shown 글(없으면 text) — 붙여 뽑힌 면주도 이름표를 알아보고 보여 주기 좋게
    const foundSlot =
      pageSlots.find((slot) => slot.text === found) ??
      (cell.slots ?? []).find((slot) => slot.text === found);
    const shown = foundSlot?.shown || found;
    const expected = expectedChapterRange(ranges, printPage, shown);
    if (!expected) continue;
    let issue = judgeHashira(shown, expected);
    // 이름표 없는 면주(「Ⅱ. …」)가 다른 장 제목과 같으면 장이 어긋난 것
    if (
      issue == null &&
      shown &&
      !chapterLabelPrefix(shown) &&
      !matchesAnyRangeTitle(
        shown,
        ranges.filter(
          (r) => r.start <= printPage && (r.end == null || printPage <= r.end),
        ),
      ) &&
      matchesAnyRangeTitle(shown, ranges)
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
      foundShown: shown,
    });
  }
  findings.sort((a, b) => a.printPage - b.printPage);

  const placement = surveyHashiraPlacement(slotsByPrint, ranges);
  const listed = placement.filter((g) => g.hashiraIssue === 'listed');
  const problems = [
    ...placement.filter((g) => g.hashiraIssue !== 'listed'),
    ...groupHashiraFindings(findings),
  ];
  // 면주 목록 칸(찾은 면주 요약)은 해당 항목(분류) 수만 세고 쪽 단추는 두지 않는다 —
  // 쪽이 표시되는 카드는 문제(불일치) 묶음 카드뿐이라 불일치 수와 카드 수가 같다
  for (const group of listed) {
    // 해당 항목 = 면주 분류 수(장 이름이면 이름 가짓수)
    group.hashiraItemCount = group.hashiraNames?.length || 1;
    group.hashiraFixCount = 0;
    group.instances = [];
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
      const word = slot.shown || slot.text;
      if (!chapterLabelPrefix(word) && !matchesAnyRangeTitle(word, ranges)) continue;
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
