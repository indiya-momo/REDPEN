/**
 * 쪽 가운데 잉크 — 글자층이 없는 쪽(윤곽선 글자·그림·진짜 빈 면)을 가려낸다.
 * 재단선·맞춤표는 가장자리에 있으므로 가운데만 본다.
 */

/** 가장자리에서 빼는 비율 (재단선·도련) */
export const PAGE_INK_MARGIN = 0.12;
/** 가운데 칸 중 이만큼 이상 어두우면 「무엇이 인쇄된 쪽」 */
export const PAGE_INK_MIN_RATIO = 0.001;
/** 잉크를 볼 때 그리는 쪽 너비(px) */
export const PAGE_INK_RENDER_WIDTH = 240;

/**
 * @param {Uint8ClampedArray | number[]} rgba 흰 바탕에 그린 RGBA 점들
 * @param {number} width
 * @param {number} height
 * @param {number} [margin]
 * @returns {number} 가운데에서 어두운 점의 비율 (0~1)
 */
export function centerInkRatio(rgba, width, height, margin = PAGE_INK_MARGIN) {
  const x0 = Math.floor(width * margin);
  const x1 = Math.ceil(width * (1 - margin));
  const y0 = Math.floor(height * margin);
  const y1 = Math.ceil(height * (1 - margin));
  let ink = 0;
  let total = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      total += 1;
      if (Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) < 200) ink += 1;
    }
  }
  return total ? ink / total : 0;
}

/**
 * 쪽을 작게 그려 가운데에 잉크가 있는지 본다. 브라우저가 아니면 null.
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {() => { width: number, height: number, getContext: (t: '2d') => CanvasRenderingContext2D | null } | null} [makeCanvas]
 * @returns {Promise<boolean | null>}
 */
export async function pageHasCenterInk(page, makeCanvas) {
  const create =
    makeCanvas ??
    (() =>
      typeof document === 'undefined'
        ? null
        : document.createElement('canvas'));
  const base = page.getViewport({ scale: 1 });
  if (!(base.width > 0)) return null;
  const viewport = page.getViewport({
    scale: PAGE_INK_RENDER_WIDTH / base.width,
  });
  const canvas = create();
  if (!canvas) return null;
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return (
    centerInkRatio(data, canvas.width, canvas.height) >= PAGE_INK_MIN_RATIO
  );
}
