/**
 * 펼침면(파일 한 쪽에 인쇄 두 쪽)의 글을 인쇄 쪽별(왼/오른)로 나눈다.
 * 부·장 제목 찾기와 도비라 판정이 반대쪽 면 글에 속지 않도록 쪽별 글과 조각을 돌려준다.
 */
import { getTextItemFontSize } from '../../lib/pdfHeadingExtract.js';

/**
 * @param {{ width?: number, str?: string, transform?: number[] }} item
 */
function itemWidthOf(item) {
  const w = item.width ?? 0;
  if (w > 0) return w;
  return getTextItemFontSize(item) * (item?.str?.length ?? 1) * 0.5;
}

/**
 * @param {{ width?: number, str?: string, transform?: number[] }} item
 */
function itemCenterX(item) {
  return (item.transform?.[4] ?? 0) + itemWidthOf(item) / 2;
}

/**
 * 펼침면 좌우 가르는 가로 위치 — 장 전체 글 가운데 (면주 검사와 같은 방법).
 * @param {{ items?: { str?: string, transform?: number[] }[] }} page
 */
function pageContentMidX(page) {
  const xs = (page.items ?? [])
    .filter((it) => it.str?.trim())
    .map((it) => it.transform?.[4] ?? 0);
  if (!xs.length) return null;
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * @typedef {{ printPage: number, items: import('../../lib/pdfService.js').PageData['items'], text: string }} PageLeaf
 */

/**
 * 파일 쪽 하나를 인쇄 쪽별 글 덩이로 나눈다. 한 쪽짜리 파일 쪽이면 통째로 한 덩이.
 * 펼침면은 왼쪽 절반 = printStart, 오른쪽 절반 = printEnd.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('./printPageIndex.js').PrintPageStamp | null | undefined} stamp
 * @returns {PageLeaf[]}
 */
export function pageLeaves(page, stamp) {
  if (!page || !stamp) return [];
  const items = (page.items ?? []).filter(
    (it) => typeof it?.str === 'string' && it.str.trim(),
  );
  // 한 쪽짜리 파일 쪽이거나 글자 위치 정보가 없으면(글만 있는 원고) 나눌 수 없다
  if (stamp.printStart === stamp.printEnd) {
    return [
      {
        printPage: stamp.printStart,
        items,
        text: String(page.text ?? ''),
      },
    ];
  }
  if (!items.length) {
    const text = String(page.text ?? '');
    return [
      { printPage: stamp.printStart, items, text },
      { printPage: stamp.printEnd, items, text },
    ];
  }
  const mid = stamp.splitX ?? pageContentMidX(page);
  /** @type {import('../../lib/pdfService.js').PageData['items']} */
  const left = [];
  /** @type {import('../../lib/pdfService.js').PageData['items']} */
  const right = [];
  for (const it of items) {
    const side = mid == null || itemCenterX(it) < mid ? left : right;
    side.push(it);
  }
  /** @param {import('../../lib/pdfService.js').PageData['items']} list */
  const textOf = (list) =>
    [...list]
      .sort(
        (a, b) =>
          (b.transform?.[5] ?? 0) - (a.transform?.[5] ?? 0) ||
          (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0),
      )
      .map((it) => it.str)
      .join('\n');
  return [
    { printPage: stamp.printStart, items: left, text: textOf(left) },
    { printPage: stamp.printEnd, items: right, text: textOf(right) },
  ];
}
