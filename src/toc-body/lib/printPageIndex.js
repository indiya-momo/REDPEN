/**
 * 쪽 대장 — PDF 파일 쪽마다 「이 장에 실린 인쇄 쪽」 도장을 한 번만 찍는다.
 *
 * 목차·본문 검사의 모든 쪽 판단(목차판 제외, 제목 찾기, 쪽수 다름)은
 * 이 대장 하나만 본다. 파일 쪽 ↔ 인쇄 쪽을 따로 짐작하지 않는다.
 *
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */
import { parsePrintedPageInput } from '../../lib/printedPageDisplay.js';

/** @typedef {{ pageNum: number, printStart: number, printEnd: number, splitX?: number }} PrintPageStamp
 *  splitX — 펼침면 가운데 금(가로 위치). 지면 쪽 번호로 만든 대장에만 있다. */
/** @typedef {Map<number, PrintPageStamp>} PrintPageIndex */

/**
 * @param {number} pageNum
 * @returns {PrintPageStamp}
 */
function identityStamp(pageNum) {
  return { pageNum, printStart: pageNum, printEnd: pageNum };
}

/**
 * @param {number[]} pageNums PDF 파일 쪽 번호들
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 *   파일 쪽 → 인쇄 쪽 글자 (`"24-25"` 펼침면, `"24"` 한 쪽). 없으면 파일 쪽 = 인쇄 쪽.
 * @returns {PrintPageIndex}
 */
export function buildPrintPageIndex(pageNums, filePageToPrintLabel) {
  /** @type {PrintPageIndex} */
  const index = new Map();
  for (const pageNum of pageNums) {
    const parsed = filePageToPrintLabel
      ? parsePrintedPageInput(String(filePageToPrintLabel(pageNum) ?? ''))
      : null;
    index.set(
      pageNum,
      parsed
        ? {
            pageNum,
            printStart: Math.min(parsed.start, parsed.end),
            printEnd: Math.max(parsed.start, parsed.end),
          }
        : identityStamp(pageNum),
    );
  }
  return index;
}

/**
 * @param {PrintPageIndex} index
 * @param {number} pageNum
 * @returns {PrintPageStamp}
 */
export function getPrintStamp(index, pageNum) {
  return index.get(pageNum) ?? identityStamp(pageNum);
}

/**
 * 이 장에 그 인쇄 쪽이 실렸나
 * @param {PrintPageStamp} stamp
 * @param {number} printPage
 */
export function stampCoversPrint(stamp, printPage) {
  return stamp.printStart <= printPage && printPage <= stamp.printEnd;
}

/**
 * 이 장이 그 인쇄 쪽에서 몇 쪽 떨어졌나 (실려 있으면 0)
 * @param {PrintPageStamp} stamp
 * @param {number} printPage
 */
export function stampPrintDistance(stamp, printPage) {
  if (printPage < stamp.printStart) return stamp.printStart - printPage;
  if (printPage > stamp.printEnd) return printPage - stamp.printEnd;
  return 0;
}

/**
 * 이 장에 실린 인쇄 쪽 가운데 하나라도 목록에 있나
 * @param {PrintPageStamp} stamp
 * @param {Set<number>} printPages
 */
export function stampTouchesPrintSet(stamp, printPages) {
  for (let p = stamp.printStart; p <= stamp.printEnd; p++) {
    if (printPages.has(p)) return true;
  }
  return false;
}

/**
 * 펼침면에서 가로 위치로 정확한 인쇄 쪽 고르기 (가운데 금 왼쪽 = 앞 쪽)
 * 가운데 금을 모르면 null
 * @param {PrintPageStamp} stamp
 * @param {number} x
 * @returns {number | null}
 */
export function printPageAtX(stamp, x) {
  if (stamp.printStart === stamp.printEnd) return stamp.printStart;
  if (stamp.splitX == null) return null;
  return x < stamp.splitX ? stamp.printStart : stamp.printEnd;
}

/**
 * 화면 표시용 인쇄 쪽 글자 (`24`, `24-25`)
 * @param {PrintPageStamp} stamp
 */
export function formatPrintStamp(stamp) {
  return stamp.printStart === stamp.printEnd
    ? String(stamp.printStart)
    : `${stamp.printStart}-${stamp.printEnd}`;
}
