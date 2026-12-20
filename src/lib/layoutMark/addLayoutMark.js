/**
 * LayoutMark 추가·삭제.
 */

import {
  LAYOUT_MARK_KINDS_PHASE1,
  LAYOUT_MARK_SOURCE,
} from './layoutMarkTypes.js';
import { resolveAnchorEojeol } from './layoutMarkReplace.js';

/**
 * @param {string} kind
 */
export function isPhase1LayoutKind(kind) {
  return LAYOUT_MARK_KINDS_PHASE1.includes(
    /** @type {import('./layoutMarkTypes.js').LayoutMarkKind} */ (kind),
  );
}

/**
 * @param {import('./layoutMarkTypes.js').LayoutMark[] | null | undefined} marks
 * @param {{
 *   pageNum: number,
 *   index: number,
 *   kind: import('./layoutMarkTypes.js').LayoutMarkKind,
 *   tip?: string,
 * }} input
 * @param {{ text?: string } | null | undefined} page
 * @returns {import('./layoutMarkTypes.js').LayoutMark[] | null} null이면 추가 불가
 */
export function appendLayoutMark(marks, input, page) {
  if (!isPhase1LayoutKind(input?.kind)) return null;
  const pageNum = Number(input.pageNum);
  if (!Number.isFinite(pageNum)) return null;
  const text = String(page?.visualText ?? page?.text ?? '');
  const inputIndex = Number(input.index) || 0;
  const hit = resolveAnchorEojeol(text, inputIndex, input.kind);
  if (import.meta.env.DEV) {
    // 2단: index → 앵커 어절 W (히트 우선순위와 무관, 관측만)
    console.log('[layout-hit-2-anchor]', {
      pageNum,
      kind: input.kind,
      inputIndex,
      inputCh: text[inputIndex] === ' ' ? '␠' : (text[inputIndex] ?? null),
      w: hit?.w ?? null,
      start: hit?.start ?? null,
      end: hit?.end ?? null,
      pageTextLen: text.length,
    });
  }
  if (!hit) return null;
  // 앞 문맥은 같은 줄 안에서만 — 줄 머리 들여쓰기가 앞 줄 제목·본문과 엉키지 않게
  const lineStart = Math.max(0, text.lastIndexOf('\n', hit.start - 1) + 1);
  const before = text.slice(Math.max(lineStart, hit.start - 8), hit.start);
  const after = hit.w;
  /** @type {import('./layoutMarkTypes.js').LayoutMark} */
  const row = {
    id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    pageNum,
    index: hit.start,
    kind: input.kind,
    tip: input.tip ? String(input.tip) : undefined,
    before,
    after,
    source: LAYOUT_MARK_SOURCE,
  };
  if (import.meta.env.DEV) {
    // 3단: W → 하이라이트에 넘길 구간 (실제 paint rect는 PdfViewer; 여기는 의도 구간만)
    console.log('[layout-hit-3-box-range]', {
      pageNum,
      kind: row.kind,
      w: row.after,
      start: row.index,
      end: row.index + row.after.length,
    });
  }
  return [...(marks ?? []), row];
}

/**
 * @param {import('./layoutMarkTypes.js').LayoutMark[] | null | undefined} marks
 * @param {string} id
 */
export function removeLayoutMarkById(marks, id) {
  const q = String(id ?? '');
  if (!q) return marks ?? [];
  return (marks ?? []).filter((m) => m.id !== q);
}
