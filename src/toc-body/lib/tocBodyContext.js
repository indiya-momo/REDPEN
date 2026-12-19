/**
 * 원고 준비 — 편집배열표·제목 검사·면주 검사가 함께 쓰는 재료를 한 번만 만든다.
 * (목차 항목, 쪽 대장, 목차가 실린 쪽, 본문에서 찾을 쪽)
 */
import { withoutCoverPages } from './coverPages.js';
import { buildPrintPageIndex } from './printPageIndex.js';
import { parseTocBodyEntries, selectTocListingEntries } from './tocEntries.js';
import {
  extractTocTextFromPdfPages,
  filterPagesForTocBodyCheck,
  pagesMatchingTocRange,
  parseTocBodyExcludePages,
  resolveTocBodySearchStart,
} from './tocSource.js';

/**
 * @typedef {{
 *   bookPages: import('../../lib/pdfService.js').PageData[],
 *   entries: import('./tocBodyCheck.js').TocBodyEntry[],
 *   index: import('./printPageIndex.js').PrintPageIndex,
 *   tocSourcePages: import('../../lib/pdfService.js').PageData[],
 *   searchPages: import('../../lib/pdfService.js').PageData[],
 *   searchPagesFrom: (
 *     startEntries: import('./tocBodyCheck.js').TocBodyEntry[],
 *   ) => import('../../lib/pdfService.js').PageData[],
 * }} TocBodyContext
 */

/**
 * 검사에 쓸 목차 글과 줄 잇기 여부.
 * 목차 쪽 PDF에서 글을 뽑을 수 있으면 그 글을, 아니면 칸에 붙여 넣은 목차 글을 쓴다.
 * 목차 쪽에 글자 위치 정보가 없으면(글만 있는 원고) 줄바꿈으로 잘린 제목을 잇는다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {unknown} typedTocText
 * @param {unknown} excludePdfTocPages
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {{ tocText: string, joinAcrossLines: boolean }}
 */
export function readTocBodyInputs(
  pages,
  typedTocText,
  excludePdfTocPages,
  filePageToPrintLabel,
) {
  const extracted = extractTocTextFromPdfPages(
    pages,
    excludePdfTocPages,
    filePageToPrintLabel,
  );
  const tocText = extracted || String(typedTocText ?? '').trim();
  const joinAcrossLines = !pagesMatchingTocRange(
    pages,
    excludePdfTocPages,
    filePageToPrintLabel,
  ).some((p) => (p.items ?? []).some((it) => 'str' in it && it.str));
  return { tocText, joinAcrossLines };
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null | undefined} [bodyStartPage] 본문 시작 인쇄 쪽
 * @param {unknown} [excludePdfTocPages] 목차판 인쇄 쪽(검색 제외)
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @param {{ joinAcrossLines?: boolean }} [options]
 * @returns {TocBodyContext}
 */
export function prepareTocBodyContext(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  options = {},
) {
  // 표지와 한 세트인 PDF — 맨 앞뒤 표지는 책 쪽이 아니다
  const list = withoutCoverPages(pages ?? []);
  const parsed = parseTocBodyEntries(tocBodyText, {
    joinAcrossLines: options.joinAcrossLines,
  });
  const entries =
    parseTocBodyExcludePages(excludePdfTocPages).size > 0
      ? selectTocListingEntries(parsed)
      : parsed;
  // 쪽 대장 — 「쪽 맞추기」 그 장 인쇄 쪽. 파일 쪽·면주 OCR로 바꾸지 않는다.
  const index = buildPrintPageIndex(
    list.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  const tocSourcePages = pagesMatchingTocRange(
    list,
    excludePdfTocPages,
    filePageToPrintLabel,
  );
  const tocFileNums = new Set(tocSourcePages.map((p) => p.pageNum));
  /** 찾기 시작 쪽마다 한 번만 거른다 (시작 쪽은 어떤 목차 항목을 보느냐에 달림) */
  const byStart = new Map();
  /** @param {import('./tocBodyCheck.js').TocBodyEntry[]} startEntries */
  const searchPagesFrom = (startEntries) => {
    const start = resolveTocBodySearchStart(bodyStartPage, startEntries);
    if (!byStart.has(start)) {
      byStart.set(
        start,
        filterPagesForTocBodyCheck(
          list,
          start,
          excludePdfTocPages,
          index,
        ).filter((p) => !tocFileNums.has(p.pageNum)),
      );
    }
    return byStart.get(start);
  };
  return {
    bookPages: list,
    entries,
    index,
    tocSourcePages,
    searchPages: searchPagesFrom(entries),
    searchPagesFrom,
  };
}
