/**
 * 두 쪽 보기 — 인쇄 짝수는 왼쪽, 홀수는 오른쪽.
 * 붙어 온 펼침면(한 장에 두 쪽)은 짝을 만들지 않는다.
 */
import {
  bookPrintedPageNumber,
  formatPrintedPageText,
  leftSystemPageInSpread,
  parsePrintedPageInput,
} from './printedPageDisplay.js';
import { splitSpreadColumns } from './spreadColumnSplit.js';

export const TWO_PAGE_LAYOUT_AUTO = 'auto';
/** 붙어 온 원고 — 파일 한 장이 이미 펼침면 */
export const TWO_PAGE_LAYOUT_SPREAD = 'spread';
/** 한 쪽씩 온 원고 — 파일 두 장을 나란히 */
export const TWO_PAGE_LAYOUT_SINGLE = 'single';

export const TWO_PAGE_ENABLED_KEY = 'pdf-proofread-two-page-view';
export const TWO_PAGE_LAYOUT_KEY = 'pdf-proofread-two-page-layout';

/**
 * 본문 읽기 순서용. 쪽 표시·형태는 쓰지 않는다.
 * @param {import('./pdfService.js').PageData | null | undefined} pageData
 */
export function isAttachedSpreadPage(pageData) {
  const items = pageData?.items;
  if (!Array.isArray(items) || items.length === 0) return false;
  return splitSpreadColumns(items) != null;
}

/**
 * 형태는 메뉴 선택 또는 맞추기 입력만 따른다. 페이지 글자·판형은 보지 않는다.
 * @param {string | null | undefined} override
 */
export function resolveLayoutMode(override) {
  if (override === TWO_PAGE_LAYOUT_SPREAD) return TWO_PAGE_LAYOUT_SPREAD;
  if (override === TWO_PAGE_LAYOUT_SINGLE) return TWO_PAGE_LAYOUT_SINGLE;
  return TWO_PAGE_LAYOUT_SINGLE;
}

/**
 * 자동일 때 맞추기 칸이 형태를 정한다.
 * 한 장 화면에 연속 쪽(10-11)을 넣으면 양면 원고, 숫자 하나면 단면.
 * 양면 보기(파일 두 장)에서 넣은 10-11은 단면 펼침 맞추기다.
 * @param {{
 *   override?: string | null,
 *   raw: string,
 *   pairView?: boolean,
 * }} opts
 * @returns {{ layout: string, isSpread: boolean }}
 */
export function layoutFromUserPageInput({
  override = TWO_PAGE_LAYOUT_AUTO,
  raw,
  pairView = false,
}) {
  if (override === TWO_PAGE_LAYOUT_SPREAD) {
    return { layout: TWO_PAGE_LAYOUT_SPREAD, isSpread: true };
  }
  if (override === TWO_PAGE_LAYOUT_SINGLE) {
    return { layout: TWO_PAGE_LAYOUT_SINGLE, isSpread: false };
  }
  const parsed = parsePrintedPageInput(raw);
  const consecutive = parsed != null && parsed.end === parsed.start + 1;
  if (consecutive && !pairView) {
    return { layout: TWO_PAGE_LAYOUT_SPREAD, isSpread: true };
  }
  return { layout: TWO_PAGE_LAYOUT_SINGLE, isSpread: false };
}

/**
 * 형태 메뉴에 보이는 짧은 이름. 자동이면 지금 추정값.
 * @param {string | null | undefined} override
 * @param {string} resolved
 */
export function layoutModeShortLabel(override, resolved) {
  if (override === TWO_PAGE_LAYOUT_SPREAD) return '양면';
  if (override === TWO_PAGE_LAYOUT_SINGLE) return '단면';
  return resolved === TWO_PAGE_LAYOUT_SPREAD ? '양면' : '단면';
}

/**
 * 점프칸 표시 — 형태·보기에 따라 단면 또는 펼침.
 * @param {{
 *   systemPage: number,
 *   numPages: number,
 *   layout: string,
 *   twoPageOn?: boolean,
 *   shift?: number | null,
 *   calibrated?: boolean,
 *   anchorPage?: number,
 *   firstPageSingle?: boolean,
 * }} opts
 */
export function formatJumpPageText({
  systemPage,
  numPages,
  layout,
  twoPageOn = false,
  shift = null,
  calibrated = false,
  anchorPage = 1,
  firstPageSingle = true,
}) {
  if (!calibrated) return String(systemPage);
  if (layout === TWO_PAGE_LAYOUT_SPREAD) {
    return formatPrintedPageText(
      systemPage,
      shift,
      true,
      numPages,
      anchorPage,
      firstPageSingle,
    );
  }
  if (!twoPageOn) {
    return String(
      bookPrintedPageNumber(
        systemPage,
        shift,
        true,
        anchorPage,
        firstPageSingle,
      ),
    );
  }
  const { left, right } = facingFilePages({
    systemPage,
    numPages,
    shift,
    anchorPage,
    firstPageSingle,
  });
  const leftFolio =
    left != null
      ? bookPrintedPageNumber(
          left,
          shift,
          true,
          anchorPage,
          firstPageSingle,
        )
      : null;
  const rightFolio =
    right != null
      ? bookPrintedPageNumber(
          right,
          shift,
          true,
          anchorPage,
          firstPageSingle,
        )
      : null;
  if (leftFolio != null && rightFolio != null) {
    return `${leftFolio}-${rightFolio}`;
  }
  return String(leftFolio ?? rightFolio ?? systemPage);
}

/**
 * @param {{
 *   systemPage: number,
 *   numPages: number,
 *   shift?: number | null,
 *   anchorPage?: number,
 *   firstPageSingle?: boolean,
 * }} opts
 * @returns {{ left: number | null, right: number | null }}
 */
export function facingFilePages({
  systemPage,
  numPages,
  shift = null,
  anchorPage = 1,
  firstPageSingle = true,
}) {
  if (!Number.isFinite(systemPage) || systemPage < 1 || numPages < 1) {
    return { left: null, right: null };
  }
  const printed = bookPrintedPageNumber(
    systemPage,
    shift,
    true,
    anchorPage,
    firstPageSingle,
  );
  const cut =
    firstPageSingle && shift != null
      ? leftSystemPageInSpread(anchorPage, firstPageSingle)
      : null;
  if (printed % 2 === 0) {
    const right = systemPage + 1 <= numPages ? systemPage + 1 : null;
    if (cut != null && right != null && systemPage < cut && right >= cut) {
      return { left: systemPage, right: null };
    }
    return { left: systemPage, right };
  }
  const left = systemPage - 1 >= 1 ? systemPage - 1 : null;
  if (cut != null && left != null && left < cut && systemPage >= cut) {
    return { left: null, right: systemPage };
  }
  return { left, right: systemPage };
}

/**
 * @param {{
 *   enabled: boolean,
 *   systemPage: number,
 *   numPages: number,
 *   layoutOverride?: string | null,
 *   pageData?: import('./pdfService.js').PageData | null,
 *   shift?: number | null,
 *   anchorPage?: number,
 *   firstPageSingle?: boolean,
 * }} opts
 */
export function resolveVisibleSpread({
  enabled,
  systemPage,
  numPages,
  layoutOverride = TWO_PAGE_LAYOUT_AUTO,
  pageData = null,
  shift = null,
  anchorPage = 1,
  firstPageSingle = true,
}) {
  const safePage = Number.isFinite(systemPage) ? systemPage : 1;
  if (!enabled || numPages < 1) {
    return {
      pair: false,
      layout: TWO_PAGE_LAYOUT_SINGLE,
      left: safePage,
      right: null,
    };
  }
  const layout = resolveLayoutMode(layoutOverride);
  if (layout === TWO_PAGE_LAYOUT_SPREAD) {
    return { pair: false, layout, left: safePage, right: null };
  }
  const { left, right } = facingFilePages({
    systemPage: safePage,
    numPages,
    shift,
    anchorPage,
    firstPageSingle,
  });
  return { pair: true, layout, left, right };
}

/**
 * @param {number} systemPage
 * @param {number} delta
 * @param {Omit<Parameters<typeof resolveVisibleSpread>[0], 'systemPage'>} ctx
 */
export function stepSpreadSystemPage(systemPage, delta, ctx) {
  const numPages = ctx.numPages ?? 1;
  const vis = resolveVisibleSpread({ ...ctx, systemPage, enabled: true });
  if (!vis.pair) {
    return Math.min(numPages, Math.max(1, systemPage + delta));
  }
  if (delta > 0) {
    const edge = vis.right ?? vis.left ?? systemPage;
    return Math.min(numPages, Math.max(1, edge + 1));
  }
  const edge = vis.left ?? vis.right ?? systemPage;
  return Math.min(numPages, Math.max(1, edge - 1));
}

export function loadTwoPageEnabled() {
  try {
    return localStorage.getItem(TWO_PAGE_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

/** @param {boolean} enabled */
export function saveTwoPageEnabled(enabled) {
  try {
    localStorage.setItem(TWO_PAGE_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
}

/** @returns {Record<string, string>} */
function loadLayoutMap() {
  try {
    const raw = localStorage.getItem(TWO_PAGE_LAYOUT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** @param {string | null} pdfKey */
export function loadTwoPageLayoutOverride(pdfKey) {
  if (!pdfKey) return TWO_PAGE_LAYOUT_AUTO;
  const value = loadLayoutMap()[pdfKey];
  if (
    value === TWO_PAGE_LAYOUT_SPREAD ||
    value === TWO_PAGE_LAYOUT_SINGLE ||
    value === TWO_PAGE_LAYOUT_AUTO
  ) {
    return value;
  }
  return TWO_PAGE_LAYOUT_AUTO;
}

/**
 * @param {string | null} pdfKey
 * @param {string} override
 */
export function saveTwoPageLayoutOverride(pdfKey, override) {
  if (!pdfKey) return;
  const map = loadLayoutMap();
  if (override === TWO_PAGE_LAYOUT_AUTO) {
    delete map[pdfKey];
  } else {
    map[pdfKey] = override;
  }
  try {
    localStorage.setItem(TWO_PAGE_LAYOUT_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}
