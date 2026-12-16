/**
 * 목차 항목 하나를 본문에서 찾는 규칙 — 하나뿐이다.
 *
 * 목차에 적힌 쪽이 실린 장을 먼저 펼친다. 거기 없으면 그 쪽에서
 * 가까운 장부터 한 장씩 넘겨 가며 찾는다. 거리가 같으면 뒤쪽을 먼저 본다.
 *
 * 여러 번에 나눠 찾는다 — 호출하는 쪽이 넘기는 순서대로(예: 목차와 글자까지 같은 제목 줄 →
 * 제목 줄 → 본문 속 언급). 앞 단계에서 책 전체에 없을 때만 다음 단계로 간다.
 *
 * 한 장 안에서 무엇을 찾을지는 호출하는 쪽이 넘기는 함수가 정한다.
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */
import {
  getPrintStamp,
  stampCoversPrint,
  stampPrintDistance,
} from './printPageIndex.js';

/**
 * @template T
 * @typedef {(page: import('../../lib/pdfService.js').PageData) => T[]} FindOnPage
 */

/**
 * @template T
 * @param {import('../../lib/pdfService.js').PageData[]} pages 검색 대상 장(목차판 제외 후)
 * @param {import('./printPageIndex.js').PrintPageIndex} index 쪽 대장
 * @param {number | null} listedPrintPage 목차 줄 끝 쪽수(인쇄 쪽). 없으면 null
 * @param {FindOnPage<T>[]} finders 한 장에서 찾기(0~1건) — 단계 순서대로. 마지막 단계만 본문 언급
 * @returns {{ found: T[], onListedPage: boolean | null, onTitleLine: boolean }}
 *   onListedPage — 목차 쪽이 실린 장에서 찾았으면 true, 다른 장에서만 찾았으면 false,
 *   목차에 쪽수가 없거나 못 찾으면 null
 */
export function locateTocTitle(
  pages,
  index,
  listedPrintPage,
  finders,
) {
  const ranked = rankPages(pages, index, listedPrintPage);
  for (let i = 0; i < finders.length; i++) {
    const hit = findFirst(ranked, finders[i]);
    if (hit) return { ...hit, onTitleLine: i < finders.length - 1 };
  }
  return { found: [], onListedPage: null, onTitleLine: false };
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @param {number | null} listedPrintPage
 * @returns {{ page: import('../../lib/pdfService.js').PageData, covers: boolean | null }[]}
 */
function rankPages(pages, index, listedPrintPage) {
  if (listedPrintPage == null || !Number.isFinite(listedPrintPage)) {
    return [...pages]
      .sort((a, b) => a.pageNum - b.pageNum)
      .map((page) => ({ page, covers: null }));
  }
  const listed = Math.floor(listedPrintPage);
  return pages
    .map((page) => {
      const stamp = getPrintStamp(index, page.pageNum);
      return {
        page,
        covers: stampCoversPrint(stamp, listed),
        distance: stampPrintDistance(stamp, listed),
        after: stamp.printStart > listed ? 0 : 1,
      };
    })
    .sort(
      (a, b) =>
        a.distance - b.distance ||
        a.after - b.after ||
        a.page.pageNum - b.page.pageNum,
    );
}

/**
 * @template T
 * @param {{ page: import('../../lib/pdfService.js').PageData, covers: boolean | null }[]} ranked
 * @param {FindOnPage<T>} findOnPage
 * @returns {{ found: T[], onListedPage: boolean | null } | null}
 */
function findFirst(ranked, findOnPage) {
  for (const row of ranked) {
    const found = findOnPage(row.page);
    if (found.length) return { found, onListedPage: row.covers };
  }
  return null;
}
