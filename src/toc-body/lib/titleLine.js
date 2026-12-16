/**
 * 제목 줄 떼기 — 목차·본문 검사 전용.
 *
 * 줄 글자는 PDF 글을 범위로 잘라 오지 않고, 그 줄에 실제로 놓인 글자 조각만 이어 붙인다.
 * - 같은 높이라도 가로로 크게 떨어진 조각(펼침면 반대쪽·옆 단)은 다른 줄로 본다.
 * - 찾은 제목이 걸친 줄들(한 줄이든 「Chapter 2」/「경고를 무시하다」/「라틴아메리카의 위기」처럼
 *   여러 줄이든)에 제목 말고 다른 글자가 없으면 「제목 줄」이다.
 *
 * 공용 `getLineContextAtTextIndex`(맞춤법·일관성 검사도 씀)는 건드리지 않는다.
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */
import { getTextItemFontSize } from './pdfHeadingExtract.js';
import { titleLooseKey } from './titleNotation.js';

/** 같은 줄로 보는 높이 차 — 두 조각 중 작은 글씨 크기의 비율 (큰 워터마크에 딸려 가지 않게) */
const SAME_LINE_Y_RATIO = 0.45;
/** 같은 줄 안에서 이 간격(글씨 크기 배수)보다 멀면 다른 단·다른 쪽 */
const COLUMN_GAP_RATIO = 2.5;

/** @typedef {{ itemIndexes: number[], text: string, x0: number, y: number }} VisualLine */

/** @type {WeakMap<object, VisualLine[]>} */
const cache = new WeakMap();

/**
 * @param {{ str?: string, width?: number, transform?: number[] }} item
 */
function itemBox(item) {
  const fs = getTextItemFontSize(item);
  const x0 = item.transform?.[4] ?? 0;
  const w = (item.width ?? 0) > 0 ? item.width : fs * (item.str?.length ?? 1) * 0.5;
  return { x0, x1: x0 + w, y: item.transform?.[5] ?? 0, fs };
}

/**
 * 쪽 하나의 눈에 보이는 줄들
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {VisualLine[]}
 */
export function buildVisualLines(page) {
  const hit = cache.get(page);
  if (hit) return hit;

  const boxes = (page.items ?? [])
    .map((item, index) => ({ index, item, ...itemBox(item) }))
    .filter((b) => b.item.str);

  // 1) 높이로 묶기
  boxes.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  /** @type {{ y: number, minFs: number, members: typeof boxes }[]} */
  const bands = [];
  for (const b of boxes) {
    const band = bands.find(
      (row) =>
        Math.abs(row.y - b.y) <= SAME_LINE_Y_RATIO * Math.min(row.minFs, b.fs),
    );
    if (band) {
      band.members.push(b);
      band.minFs = Math.min(band.minFs, b.fs);
    } else {
      bands.push({ y: b.y, minFs: b.fs, members: [b] });
    }
  }

  // 2) 같은 높이 안에서 크게 떨어진 조각은 다른 줄(펼침면 반대쪽·옆 단)
  /** @type {VisualLine[]} */
  const lines = [];
  for (const band of bands) {
    const sorted = [...band.members].sort((a, b) => a.x0 - b.x0);
    /** @type {typeof boxes} */
    let run = [];
    const flush = () => {
      if (run.some((b) => b.item.str.trim())) {
        lines.push({
          itemIndexes: run.map((b) => b.index),
          text: run.map((b) => b.item.str).join(''),
          x0: Math.min(...run.map((b) => b.x0)),
          y: band.y,
        });
      }
      run = [];
    };
    for (const b of sorted) {
      const prev = run[run.length - 1];
      if (prev && b.x0 - prev.x1 > COLUMN_GAP_RATIO * Math.max(prev.fs, b.fs)) {
        flush();
      }
      run.push(b);
    }
    flush();
  }

  cache.set(page, lines);
  return lines;
}

/**
 * 찾은 글자가 「제목만 있는 줄」인가 — 찾은 글자가 걸친 줄들을 위에서 아래로 이어 붙였을 때
 * 찾은 글자와 같으면(기호·로마 숫자 표기·띄어쓰기 무시) 제목 줄이다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {number} index page.text 기준 시작 위치
 * @param {string} matchedText
 */
export function isStandaloneTitleAt(page, index, matchedText) {
  const want = titleLooseKey(matchedText);
  if (!want) return false;
  const end = index + matchedText.length;
  const touchedItems = new Set(
    (page.itemRefs ?? [])
      .filter((r) => r.start < end && r.end > index)
      .map((r) => r.itemIndex),
  );
  if (!touchedItems.size) return false;
  const touched = buildVisualLines(page)
    .filter((l) => l.itemIndexes.some((i) => touchedItems.has(i)))
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
  return titleLooseKey(touched.map((l) => l.text).join(' ')) === want;
}
