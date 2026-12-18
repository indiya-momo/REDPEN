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
/** @typedef {{ text: string, v: 'top' | 'bottom', h: 'left' | 'center' | 'right' | 'unknown' }} HashiraSlot */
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

  /** @type {Map<number, { pageNum: number, slots: HashiraSlot[], hasText: boolean, hasFolio: boolean }>} */
  const slotsByPrint = new Map();

  for (const page of searchPages) {
    const stamp = getPrintStamp(index, page.pageNum);
    const edgesByPrint = readHashiraEdgesByPrintPage(page, stamp);
    for (const [p, { slots, hasText, hasFolio }] of edgesByPrint) {
      if (!slotsByPrint.has(p)) {
        slotsByPrint.set(p, { pageNum: page.pageNum, slots, hasText, hasFolio });
      }
    }
    for (const [printPage, { edgeTexts }] of edgesByPrint) {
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
        pageNum: page.pageNum,
        issue,
        expected,
        found,
      });
    }
  }

  const placement = surveyHashiraPlacement(slotsByPrint, ranges);
  // 찾은 면주 목록을 먼저, 문제는 그 뒤에
  return [
    ...placement.filter((g) => g.hashiraIssue === 'listed'),
    ...placement.filter((g) => g.hashiraIssue !== 'listed'),
    ...groupHashiraFindings(findings),
  ];
}
