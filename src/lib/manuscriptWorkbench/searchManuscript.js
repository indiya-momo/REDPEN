import { searchManuscriptText } from './manuscriptTextIndex.js';

/**
 * 검색 유스케이스 — 질의 한 줄.
 * @param {import('../pdfService.js').PageData[]} pageTexts
 * @param {string} query
 * @param {{ maxHits?: number }} [opts]
 * @returns {import('./types.js').TextHit[]}
 */
export function searchManuscript(pageTexts, query, opts) {
  const q = String(query ?? '').trim();
  if (!q) return [];
  return searchManuscriptText(pageTexts, q, opts);
}

/**
 * @param {{ pageNum?: number, start?: number } | null | undefined} a
 * @param {{ pageNum?: number, start?: number } | null | undefined} b
 */
function sameSearchHit(a, b) {
  return (
    Number(a?.pageNum) === Number(b?.pageNum) &&
    Number(a?.start) === Number(b?.start)
  );
}

/**
 * 찾기 버튼을 다시 누르면 다음 건. 마지막 다음은 처음.
 * @param {import('./types.js').TextHit[] | null | undefined} hits
 * @param {import('./types.js').TextHit | null | undefined} activeHit
 */
export function nextSearchHitIndex(hits, activeHit) {
  const list = hits ?? [];
  if (!list.length) return -1;
  const i = list.findIndex((hit) => sameSearchHit(hit, activeHit));
  if (i < 0) return 0;
  return (i + 1) % list.length;
}

/**
 * 앞 건. 처음의 앞은 마지막.
 * @param {import('./types.js').TextHit[] | null | undefined} hits
 * @param {import('./types.js').TextHit | null | undefined} activeHit
 */
export function prevSearchHitIndex(hits, activeHit) {
  const list = hits ?? [];
  if (!list.length) return -1;
  const i = list.findIndex((hit) => sameSearchHit(hit, activeHit));
  if (i < 0) return 0;
  return (i - 1 + list.length) % list.length;
}

/**
 * @param {number} index0
 * @param {number} total
 */
export function formatSearchHitPosition(index0, total) {
  const n = Number(total);
  const i = Number(index0);
  if (!(n > 0) || !Number.isFinite(i) || i < 0) return '';
  return `${i + 1}/${n}`;
}
