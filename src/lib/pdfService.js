// legacy 빌드: Map.getOrInsertComputed 등 최신 JS API 폴리필 (구형 Chrome·Cursor 내장 브라우저)
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {
  highlightRangeForCaution,
  highlightRangeForSpelling,
  resolveHighlightRange,
} from './pdfHighlightRange.js';
import {
  findRefForTextIndex,
  getLineContextAtTextIndex,
  isStandaloneTitleOnLine,
} from './pdfHeadingExtract.js';
import {
  buildPageText,
  dedupeOverlayTextItems,
  hangulSoftWrapSeparator,
  hangulSoftWrapSeparatorLegacy,
  rejoinHangulSoftLineBreaks,
  isLikelyHangulEojeolBoundary,
  shouldInsertLayoutSpaceBetweenPdfItems,
  shouldInsertSpaceBetweenPdfItems,
} from './pdfPageText.js';
import {
  charOffsetsInItem,
  createCharEmMeasurer,
} from './pdfTextItemMetrics.js';
import { pageHasCenterInk } from './pageInk.js';
import {
  ensurePageGlyphOffsets,
  getItemGlyphOffsets,
} from './pdfGlyphAdvances.js';

/**
 * 캔버스와 같은 글자 위치(연산자 목록 기준)를 페이지 items에 캐시.
 * 하이라이트·교정본 전에 await — 실패·불일치 item은 비율 분할로 폴백.
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {import('pdfjs-dist').TextItem[]} items
 * @param {{ force?: boolean }} [opts]
 */
export function ensureGlyphOffsetsForPage(page, items, opts = {}) {
  return ensurePageGlyphOffsets(page, items, pdfjsLib.OPS, opts);
}

/** @type {((ch: string) => number) | null} */
let screenCharEmMeasurer = null;
function getScreenCharEmMeasurer() {
  if (!screenCharEmMeasurer) screenCharEmMeasurer = createCharEmMeasurer();
  return screenCharEmMeasurer;
}

export {
  buildPageText,
  dedupeOverlayTextItems,
  hangulSoftWrapSeparator,
  hangulSoftWrapSeparatorLegacy,
  rejoinHangulSoftLineBreaks,
  isLikelyHangulEojeolBoundary,
  shouldInsertLayoutSpaceBetweenPdfItems,
  shouldInsertSpaceBetweenPdfItems,
};

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** @param {string} relativePath public/ 기준 (끝 슬래시 없음) */
export function resolvePdfJsPublicUrl(relativePath) {
  const base = import.meta.env.BASE_URL || '/';
  const trimmed = relativePath.replace(/^\/+/, '');
  const joined = `${base}${trimmed}`;
  if (/^https?:\/\//i.test(joined)) {
    return joined.endsWith('/') ? joined : `${joined}/`;
  }
  const withSlash = joined.startsWith('/') ? joined : `/${joined}`;
  return withSlash.endsWith('/') ? withSlash : `${withSlash}/`;
}

/**
 * pdf.js 워커가 typedArray를 transfer하면 원본 ArrayBuffer가 detach된다.
 * 세션 저장용 버퍼는 절대 그대로 넘기지 말고, 여기서 복사본만 넘긴다.
 * @param {ArrayBuffer | Uint8Array} buffer
 * @returns {Uint8Array}
 */
export function copyPdfBytesForDocument(buffer) {
  if (buffer instanceof Uint8Array) {
    return buffer.slice();
  }
  return new Uint8Array(buffer).slice();
}

/**
 * @param {ArrayBuffer | Uint8Array} buffer
 */
export function buildPdfDocumentInit(buffer) {
  const data = copyPdfBytesForDocument(buffer);
  return {
    data,
    cMapUrl: resolvePdfJsPublicUrl('pdfjs/cmaps/'),
    cMapPacked: true,
  };
}

/**
 * @typedef {Object} TextItemRef
 * @property {number} start
 * @property {number} end
 * @property {number} itemIndex
 */

/**
 * @typedef {Object} PageData
 * @property {number} pageNum
 * @property {string} text — @deprecated 이행기 alias. Visual canonical과 동일 (`visualText` 사용)
 * @property {string} [visualText] — Visual canonical (줄 경계 `\n` 보존, eager soft-wrap 없음)
 * @property {string} [textLayout] — PDF 실제 띄움만(본용언+보조용언 검사); 줄 경계도 유지
 * @property {import('pdfjs-dist').TextItem[]} items
 * @property {TextItemRef[]} itemRefs
 * @property {TextItemRef[]} [itemRefsLayout]
 * @property {number} [width] — 쪽 크기(scale 1). 표지처럼 본문과 크기가 다른 쪽을 가린다
 * @property {number} [height]
 * @property {boolean} [centerInk] — 글자층이 없는 쪽만: 가운데에 그림·윤곽선 글자가 있나 (브라우저에서만)
 */

/**
 * @param {ArrayBuffer} buffer
 */
export async function loadPdfFromBuffer(buffer) {
  const loadingTask = pdfjsLib.getDocument(buildPdfDocumentInit(buffer));
  const pdf = await loadingTask.promise;
  return pdf;
}

/**
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdf
 * @returns {Promise<PageData[]>}
 */
export async function extractAllPagesText(pdf, onProgress) {
  const pages = [];
  const total = pdf.numPages;

  for (let i = 1; i <= total; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent({
      disableCombineTextItems: true,
    });
    const items = dedupeOverlayTextItems(
      content.items.filter((it) => 'str' in it),
    );
    const glyphs = await ensurePageGlyphOffsets(page, items, pdfjsLib.OPS);
    const { text, visualText, itemRefs, textLayout, itemRefsLayout } =
      buildPageText(items, glyphs ? { glyphs } : undefined);
    // 글자가 없는 쪽만 작게 그려 본다 — 윤곽선 글자·그림 면과 진짜 빈 면 구별
    let centerInk;
    if (String(text ?? '').replace(/[^\p{L}]+/gu, '').length < 2) {
      try {
        centerInk = (await pageHasCenterInk(page)) ?? undefined;
      } catch {
        centerInk = undefined;
      }
    }
    pages.push({
      pageNum: i,
      text,
      visualText: visualText ?? text,
      textLayout,
      items,
      itemRefs,
      itemRefsLayout,
      width: viewport.width,
      height: viewport.height,
      ...(centerInk !== undefined ? { centerInk } : {}),
    });
    onProgress?.(i, total);
  }

  return pages;
}

/**
 * @param {{ width: number, height: number }} pageSize — scale 1 viewport
 * @param {{ width: number, height: number }} containerSize
 * @param {number} [padding]
 */
export function scaleToFitContainer(pageSize, containerSize, padding = 4) {
  const availW = Math.max(containerSize.width - padding * 2, 1);
  const availH = Math.max(containerSize.height - padding * 2, 1);
  const fit = Math.min(availW / pageSize.width, availH / pageSize.height);
  return Math.max(0.25, Math.min(fit, 4));
}

/** 패널 맞춤(100%) 대비 사용자 확대 배율 */
export const PDF_ZOOM_FACTOR_MIN = 0.5;
export const PDF_ZOOM_FACTOR_MAX = 2.5;
export const PDF_ZOOM_PERCENT_MIN = 50;
export const PDF_ZOOM_PERCENT_MAX = 250;
export const PDF_ZOOM_FACTOR_STEP = 0.25;
export const PDF_RENDER_SCALE_MAX = 6;
/** HiDPI 캔버스 상한 — 4K·고배율 줌 시 메모리 폭주 방지 */
export const PDF_OUTPUT_SCALE_MAX = 2.5;

/**
 * CSS 표시 크기 대비 실제 캔버스 해상도 배율 (Retina 등).
 * @returns {number}
 */
export function getPdfOutputScale() {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  return Math.min(Math.max(dpr, 1), PDF_OUTPUT_SCALE_MAX);
}

/**
 * @param {number} factor
 */
export function clampPdfZoomFactor(factor) {
  if (!Number.isFinite(factor)) return 1;
  return Math.min(
    PDF_ZOOM_FACTOR_MAX,
    Math.max(PDF_ZOOM_FACTOR_MIN, factor),
  );
}

/**
 * @param {number} fitScale
 * @param {number} zoomFactor
 */
export function computePdfRenderScale(fitScale, zoomFactor) {
  const fit = Number.isFinite(fitScale) ? fitScale : 1;
  const zoom = clampPdfZoomFactor(zoomFactor);
  return Math.min(
    PDF_RENDER_SCALE_MAX,
    Math.max(0.25, fit * zoom),
  );
}

/**
 * @param {number} current
 * @param {number} direction — +1 확대, -1 축소
 */
export function stepPdfZoomFactor(current, direction) {
  const next = clampPdfZoomFactor(current + direction * PDF_ZOOM_FACTOR_STEP);
  return Math.round(next * 100) / 100;
}

/**
 * @param {number | string} percent — 정수 퍼센트 (예: 160)
 * @returns {number | null}
 */
export function zoomFactorFromPercent(percent) {
  const raw =
    typeof percent === 'string' ? percent.trim() : String(percent);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return null;
  if (
    parsed < PDF_ZOOM_PERCENT_MIN ||
    parsed > PDF_ZOOM_PERCENT_MAX
  ) {
    return null;
  }
  return clampPdfZoomFactor(parsed / 100);
}

/**
 * @param {number} factor
 */
export function zoomPercentFromFactor(factor) {
  return Math.round(clampPdfZoomFactor(factor) * 100);
}

/**
 * @param {import('pdfjs-dist').RenderTask | null | undefined} renderTask
 */
export function cancelRenderTask(renderTask) {
  if (!renderTask) return Promise.resolve();
  renderTask.cancel();
  return renderTask.promise.catch(() => {});
}

/**
 * 이미 가져온 page로 캔버스 렌더를 **동기 시작**하고 RenderTask를 즉시 반환.
 * 보이는 캔버스는 비우지 않는다. 다 그린 뒤 `commit`이 한 번에 옮긴다.
 * 호출측은 반환 직후 `renderTaskRef`에 넣어 겹친 렌더를 cancel할 수 있다.
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {HTMLCanvasElement} canvas
 * @param {number} [scale]
 */
export function startPageRenderOnCanvas(page, canvas, scale = 1.2) {
  const viewport = page.getViewport({ scale });
  const outputScale = getPdfOutputScale();
  const cssWidth = Math.floor(viewport.width);
  const cssHeight = Math.floor(viewport.height);
  const pixelWidth = Math.floor(viewport.width * outputScale);
  const pixelHeight = Math.floor(viewport.height * outputScale);
  const buffer = document.createElement('canvas');
  buffer.width = pixelWidth;
  buffer.height = pixelHeight;
  const ctx = buffer.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2d context unavailable');
  }

  const transform =
    outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
    transform,
  });

  const commit = () => {
    if (!canvas) return;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    const dest = canvas.getContext('2d');
    if (!dest) return;
    dest.drawImage(buffer, 0, 0);
  };

  return { viewport, renderTask, commit };
}

/**
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdf
 * @param {number} pageNum
 * @param {HTMLCanvasElement} canvas
 * @param {number} [scale]
 * @param {import('pdfjs-dist').PDFPageProxy} [pageProxy]
 * @returns {Promise<{
 *   page: import('pdfjs-dist').PDFPageProxy,
 *   viewport: import('pdfjs-dist').PageViewport,
 *   renderTask: import('pdfjs-dist').RenderTask,
 * }>}
 */
export async function renderPageToCanvas(
  pdf,
  pageNum,
  canvas,
  scale = 1.2,
  pageProxy = null,
) {
  const page = pageProxy ?? (await pdf.getPage(pageNum));
  const { viewport, renderTask, commit } = startPageRenderOnCanvas(page, canvas, scale);

  try {
    await renderTask.promise;
    commit();
  } catch (error) {
    if (renderTask.cancelled) {
      const err = new Error('Render cancelled');
      err.code = 'RENDER_CANCELLED';
      throw err;
    }
    throw error;
  }

  return { page, viewport, renderTask };
}

export { highlightRangeForCaution, highlightRangeForSpelling };

/** @deprecated 맞춤법·일관성·목차 — {@link highlightRangeForSpelling} 과 동일 */
export const highlightRangeForInstance = highlightRangeForSpelling;

/**
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {import('pdfjs-dist').PageViewport} viewport
 * @param {import('pdfjs-dist').TextItem} item
 * @param {number} localStart
 * @param {number} localEnd
 */
function viewportBoxForTextItem(page, viewport, item, localStart, localEnd) {
  const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
  const scaleX = Math.hypot(tx[0], tx[1]);
  const fontHeight = Math.hypot(tx[2], tx[3]) || scaleX;
  const verticalOffset = fontHeight * 0.09;
  const scaledItemWidth = (item.width ?? 0) * viewport.scale;
  const strLen = item.str.length || 1;
  const fallbackCharWidth = Math.max(fontHeight * 0.52, 4);
  const spanLen = Math.max(localEnd - localStart, 0);
  const startIdx = Math.max(0, Math.min(localStart, strLen));
  const endIdx = Math.max(startIdx, Math.min(localEnd, strLen));

  // 주석보내기와 동일: 글자 폭 비율 → item.width. 균등 strLen 분할은 긴 줄 뒤쪽이 밀림.
  const userWidth = Number(item.width) || 0;
  const [ia, ib] = item.transform ?? [];
  const userSx = Math.hypot(ia ?? 0, ib ?? 0) || userWidth / Math.max(strLen, 1);
  // 연산자 목록으로 잰 실제 글자 위치가 있으면 그것(Tw·TJ 반영), 없으면 비율 분할
  const offsets =
    getItemGlyphOffsets(item) ??
    charOffsetsInItem(
      item.str,
      userWidth,
      userSx || fontHeight,
      getScreenCharEmMeasurer(),
    );
  const scaleAlong =
    userWidth > 0 && scaledItemWidth > 0
      ? scaledItemWidth / userWidth
      : viewport.scale || 1;

  let leftOffset = (offsets[startIdx] ?? 0) * scaleAlong;
  let rightOffset = (offsets[endIdx] ?? leftOffset) * scaleAlong;
  if (!(userWidth > 0) && !(scaledItemWidth > 0)) {
    leftOffset = startIdx * (scaleX || fallbackCharWidth);
    rightOffset = endIdx * (scaleX || fallbackCharWidth);
  }

  if (scaledItemWidth > 0) {
    rightOffset = Math.min(rightOffset, scaledItemWidth);
    leftOffset = Math.min(leftOffset, rightOffset);
  }

  return {
    left: tx[4] + leftOffset,
    top: tx[5] - fontHeight + verticalOffset,
    width: Math.max(rightOffset - leftOffset, spanLen > 0 ? 2 : 4),
    height: Math.max(fontHeight * 1.05, 6),
  };
}

/**
 * @param {Array<{ left: number, top: number, width: number, height: number }>} boxes
 */
function mergeHighlightBoxes(boxes) {
  if (!boxes.length) return [];
  let minL = Infinity;
  let minT = Infinity;
  let maxR = -Infinity;
  let maxB = -Infinity;
  for (const b of boxes) {
    minL = Math.min(minL, b.left);
    minT = Math.min(minT, b.top);
    maxR = Math.max(maxR, b.left + b.width);
    maxB = Math.max(maxB, b.top + b.height);
  }
  return [
    {
      left: minL,
      top: minT,
      width: Math.max(maxR - minL, 4),
      height: Math.max(maxB - minT, 6),
    },
  ];
}

/**
 * @param {PageData} pageData
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {import('pdfjs-dist').PageViewport} viewport
 * @param {number} matchStart
 * @param {number} matchEnd
 */
function highlightRectsFromLineContext(pageData, page, viewport, matchStart, matchEnd) {
  const items = pageData.items ?? [];
  const itemRefs = pageData.itemRefs ?? [];
  const ctx = getLineContextAtTextIndex(pageData, matchStart);
  if (!ctx) return [];

  const onLineRefs = itemRefs.filter(
    (ref) => ref.end > ctx.lineStart && ref.start < ctx.lineEnd,
  );

  const overlapping = onLineRefs.filter(
    (ref) => ref.end > matchStart && ref.start < matchEnd,
  );
  const matchedSlice = pageData.text.slice(matchStart, matchEnd);
  const standalone = isStandaloneTitleOnLine(ctx.lineText, matchedSlice);
  const pool = standalone && onLineRefs.length ? onLineRefs : overlapping;

  /** @type {Array<{ left: number, top: number, width: number, height: number }>} */
  const boxes = [];
  for (const ref of pool) {
    const item = items[ref.itemIndex];
    if (!item || !('str' in item) || !item.str) continue;

    const localStart = Math.max(0, matchStart - ref.start);
    const localEnd = Math.min(item.str.length, matchEnd - ref.start);
    if (standalone) {
      boxes.push(viewportBoxForTextItem(page, viewport, item, 0, item.str.length));
      continue;
    }
    if (localEnd <= localStart) continue;
    boxes.push(viewportBoxForTextItem(page, viewport, item, localStart, localEnd));
  }

  if (!boxes.length) return [];
  return standalone ? mergeHighlightBoxes(boxes) : boxes;
}

/**
 * compact map에서 preferPageIndex에 가장 가까운 칸.
 * @param {{ itemIndex: number, local: number }[]} map
 * @param {TextItemRef[] | null | undefined} itemRefs
 * @param {number} preferPageIndex
 */
function compactIndexNearPage(map, itemRefs, preferPageIndex) {
  if (!(preferPageIndex >= 0) || !map.length) return -1;
  const refByItem = new Map(
    (itemRefs ?? []).map((ref) => [ref.itemIndex, ref]),
  );
  let bestK = 0;
  let bestDist = Infinity;
  for (let k = 0; k < map.length; k += 1) {
    const row = map[k];
    const ref = refByItem.get(row.itemIndex);
    const pageI = ref ? ref.start + row.local : k;
    const dist = Math.abs(pageI - preferPageIndex);
    if (dist < bestDist) {
      bestDist = dist;
      bestK = k;
    }
  }
  return bestK;
}

/**
 * 「그」가 한 줄에 두 번이면 matchStart에 가까운 쪽 (그리 ← 그 모습 방지).
 * @param {string} compact
 * @param {string} needle
 * @param {number} preferCompact
 */
function needleIndexNear(compact, needle, preferCompact) {
  const first = compact.indexOf(needle);
  if (first < 0) return -1;
  if (!(preferCompact >= 0)) return first;
  let pos = 0;
  let best = first;
  let bestDist = Infinity;
  while (pos <= compact.length - needle.length) {
    const at = compact.indexOf(needle, pos);
    if (at < 0) break;
    const dist = Math.abs(at - preferCompact);
    if (dist < bestDist) {
      bestDist = dist;
      best = at;
    }
    pos = at + 1;
  }
  return best;
}

/**
 * itemIndexes에 걸친 phrase(공백 무시)의 item별 문자 구간.
 * soft-wrap(명|지 계곡)에서 줄 전체 박스를 막기 위함.
 * @param {import('pdfjs-dist').TextItem[]} items
 * @param {number[]} itemIndexes
 * @param {string} phrase
 * @param {number} [preferPageIndex]
 * @param {TextItemRef[] | null} [itemRefs]
 * @returns {Map<number, { start: number, end: number }> | null}
 */
export function phraseLocalRangesInItems(
  items,
  itemIndexes,
  phrase,
  preferPageIndex = -1,
  itemRefs = null,
) {
  const needle = String(phrase ?? '').replace(/\s+/g, '');
  if (!needle || !items?.length || !itemIndexes?.length) return null;

  /** @type {{ itemIndex: number, local: number }[]} */
  const map = [];
  let compact = '';
  for (const idx of itemIndexes) {
    const str = items[idx]?.str ?? '';
    for (let c = 0; c < str.length; c += 1) {
      if (/\s/.test(str[c])) continue;
      map.push({ itemIndex: idx, local: c });
      compact += str[c];
    }
  }
  const preferCompact = compactIndexNearPage(
    map,
    itemRefs,
    preferPageIndex,
  );
  const at = needleIndexNear(compact, needle, preferCompact);
  if (at < 0) return null;

  /** @type {Map<number, { start: number, end: number }>} */
  const ranges = new Map();
  for (let k = at; k < at + needle.length; k += 1) {
    const m = map[k];
    if (!m) continue;
    const prev = ranges.get(m.itemIndex);
    if (!prev) {
      ranges.set(m.itemIndex, { start: m.local, end: m.local + 1 });
    } else {
      prev.start = Math.min(prev.start, m.local);
      prev.end = Math.max(prev.end, m.local + 1);
    }
  }
  return ranges.size ? ranges : null;
}

/**
 * 줄바꿈에 걸친 매칭은 item 전체가 아니라 앞줄 끝·뒷줄 앞 글자만.
 * @param {import('pdfjs-dist').TextItem[]} items
 * @param {TextItemRef[]} itemRefs
 * @param {number} matchStart
 * @param {number} matchEnd
 * @param {string} [phrase]
 * @returns {{ itemIndex: number, localStart: number, localEnd: number }[]}
 */
export function clipMatchToItemLocals(
  items,
  itemRefs,
  matchStart,
  matchEnd,
  phrase = '',
) {
  const overlapping = [];
  for (const ref of itemRefs ?? []) {
    if (ref.end <= matchStart || ref.start >= matchEnd) continue;
    overlapping.push(ref);
  }
  const indexes = overlapping.map((ref) => ref.itemIndex);
  const phraseRanges = phrase
    ? phraseLocalRangesInItems(
        items,
        indexes,
        phrase,
        matchStart,
        itemRefs,
      )
    : null;
  /** @type {{ itemIndex: number, localStart: number, localEnd: number }[]} */
  const out = [];
  for (const ref of overlapping) {
    const item = items[ref.itemIndex];
    if (!item || !('str' in item) || !item.str) continue;
    const fromPhrase = phraseRanges?.get(ref.itemIndex);
    if (fromPhrase) {
      out.push({
        itemIndex: ref.itemIndex,
        localStart: fromPhrase.start,
        localEnd: fromPhrase.end,
      });
      continue;
    }
    if (phraseRanges && overlapping.length > 1) continue;
    const spanLen = Math.max(ref.end - ref.start, 0);
    const localStart = Math.max(0, matchStart - ref.start);
    const localEnd = Math.min(spanLen || item.str.length, matchEnd - ref.start);
    if (localEnd <= localStart) continue;
    out.push({ itemIndex: ref.itemIndex, localStart, localEnd });
  }
  return out;
}

/**
 * TextItem 인덱스로 직접 하이라이트 (깨진 itemRefs 우회).
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {import('pdfjs-dist').PageViewport} viewport
 * @param {import('pdfjs-dist').TextItem[]} items
 * @param {number[]} itemIndexes
 * @param {string} [phrase]
 * @returns {Array<{ left: number, top: number, width: number, height: number }>}
 */
export function highlightRectsForItemIndexes(
  page,
  viewport,
  items,
  itemIndexes,
  phrase = '',
) {
  /** @type {Array<{ left: number, top: number, width: number, height: number }>} */
  const rects = [];
  if (!items?.length || !itemIndexes?.length) return rects;

  const ranges = phraseLocalRangesInItems(items, itemIndexes, phrase);
  for (const idx of itemIndexes) {
    const item = items[idx];
    if (!item || !('str' in item) || !item.str) continue;
    const range = ranges?.get(idx);
    if (range) {
      rects.push(
        viewportBoxForTextItem(page, viewport, item, range.start, range.end),
      );
      continue;
    }
    // phrase를 못 찾으면(글리프 오차 등) 해당 item 전체 — multi soft-wrap은 ranges가 있어야 함
    if (ranges) continue;
    rects.push(
      viewportBoxForTextItem(page, viewport, item, 0, item.str.length),
    );
  }
  // 지도/제목 1글자 글리프는 width≈0 → 최소 박스로 빨간줄이 보이게
  for (const r of rects) {
    r.width = Math.max(r.width, 4);
    r.height = Math.max(r.height, 6);
  }
  return rects;
}

/**
 * 매칭 구간만 좁혀 하이라이트 (문장 전체 text item 방지)
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {import('pdfjs-dist').PageViewport} viewport
 * @param {import('pdfjs-dist').TextItem[]} items
 * @param {TextItemRef[]} itemRefs
 * @param {number} matchStart
 * @param {number} matchEnd
 * @param {PageData} [pageData]
 * @returns {Array<{ left: number, top: number, width: number, height: number }>}
 */
export function highlightRectsForTextRange(
  page,
  viewport,
  items,
  itemRefs,
  matchStart,
  matchEnd,
  pageData = null,
) {
  /** @type {Array<{ left: number, top: number, width: number, height: number }>} */
  const rects = [];
  const phrase = pageData
    ? String(pageData.text ?? pageData.visualText ?? '').slice(
        matchStart,
        matchEnd,
      )
    : '';
  const locals = clipMatchToItemLocals(
    items,
    itemRefs,
    matchStart,
    matchEnd,
    phrase,
  );

  for (const loc of locals) {
    const item = items[loc.itemIndex];
    if (!item || !('str' in item) || !item.str) continue;
    rects.push(
      viewportBoxForTextItem(
        page,
        viewport,
        item,
        loc.localStart,
        loc.localEnd,
      ),
    );
  }

  if (rects.length) return rects;

  if (pageData) {
    const fromLine = highlightRectsFromLineContext(
      pageData,
      page,
      viewport,
      matchStart,
      matchEnd,
    );
    if (fromLine.length) return fromLine;
  }

  if (!itemRefs.length) return [];

  const hit = findRefForTextIndex(itemRefs, matchStart);
  if (!hit) return [];
  const anchor = items[hit.itemIndex];
  if (!anchor || !('str' in anchor) || !anchor.str) return [];

  const localStart = Math.max(0, matchStart - hit.start);
  const localEnd = Math.min(anchor.str.length, matchEnd - hit.start);
  if (localEnd <= localStart) return [];

  return [
    viewportBoxForTextItem(page, viewport, anchor, localStart, localEnd),
  ];
}
