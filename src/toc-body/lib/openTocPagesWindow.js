/**
 * 목차로 지정한 파일 장만 골라 인디야 보조 창에 연다. 브라우저 탭이 아니라 팝업 창.
 */
import { PDFDocument } from 'pdf-lib';
import { pagesMatchingTocRange } from './tocBodyCheck.js';

export const TOC_PAGES_WINDOW_NAME = 'indiya-toc-pages';
export const TOC_PAGES_MESSAGE = 'indiya-toc-pages';
export const TOC_PAGES_READY = 'indiya-toc-pages-ready';
const TOC_PAGES_PAYLOAD_KEY = '__indiyaTocPagesPayload';

const POPUP_FEATURES = [
  'popup=yes',
  'width=820',
  'height=960',
  'menubar=no',
  'toolbar=no',
  'location=no',
  'status=no',
  'scrollbars=yes',
  'resizable=yes',
].join(',');

/**
 * @returns {string}
 */
export function buildTocPagesWindowUrl() {
  const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
  url.searchParams.set('window', 'toc-pages');
  return url.toString();
}

/**
 * @param {ArrayBuffer | Uint8Array} pdfBytes
 * @param {number[]} filePageNums 1부터
 * @returns {Promise<Uint8Array | null>}
 */
export async function buildPdfBytesForFilePages(pdfBytes, filePageNums) {
  const nums = [
    ...new Set(
      (filePageNums ?? [])
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1),
    ),
  ].sort((a, b) => a - b);
  if (!nums.length) return null;

  const src = await PDFDocument.load(pdfBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const count = src.getPageCount();
  const indices = nums.map((n) => n - 1).filter((i) => i >= 0 && i < count);
  if (!indices.length) return null;

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const page of copied) out.addPage(page);
  return out.save();
}

/**
 * @param {Uint8Array} bytes
 */
function stashTocPagesPayload(bytes) {
  window[TOC_PAGES_PAYLOAD_KEY] = { bytes };
}

/**
 * 보조 창이 opener에서 목차 PDF 바이트를 읽는다.
 * @returns {Uint8Array | null}
 */
export function takeTocPagesPayloadFromOpener() {
  try {
    const payload = window.opener?.[TOC_PAGES_PAYLOAD_KEY];
    const bytes = payload?.bytes;
    if (bytes) delete window.opener[TOC_PAGES_PAYLOAD_KEY];
    return bytes ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {Window} win
 * @returns {Promise<void>}
 */
function waitForTocPagesReady(win) {
  return new Promise((resolve) => {
    const finish = () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      resolve();
    };
    const onMessage = (event) => {
      if (event.source !== win) return;
      if (event.data?.type !== TOC_PAGES_READY) return;
      finish();
    };
    window.addEventListener('message', onMessage);
    const timer = window.setTimeout(finish, 1500);
  });
}

/**
 * @param {Window} win
 * @param {Uint8Array} bytes
 */
function sendTocPagesPdf(win, bytes) {
  stashTocPagesPayload(bytes);
  const copy = bytes.slice();
  try {
    win.postMessage(
      { type: TOC_PAGES_MESSAGE, bytes: copy.buffer },
      window.location.origin,
      [copy.buffer],
    );
  } catch {
    win.postMessage(
      { type: TOC_PAGES_MESSAGE, bytes: bytes.slice().buffer },
      window.location.origin,
    );
  }
}

/**
 * @param {() => ArrayBuffer | Uint8Array | Promise<ArrayBuffer | Uint8Array | null> | null} getPdfBytes
 * @param {import('../../lib/pdfService.js').PageData[]} pageTexts
 * @param {unknown} tocPageRange
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {Promise<{ ok: true } | { ok: false, reason: string }>}
 */
export async function openTocPagesInNewWindow(
  getPdfBytes,
  pageTexts,
  tocPageRange,
  filePageToPrintLabel,
) {
  const matched = pagesMatchingTocRange(
    pageTexts,
    tocPageRange,
    filePageToPrintLabel,
  );
  if (!matched.length) {
    return { ok: false, reason: '목차 페이지로 지정한 장이 없습니다.' };
  }

  const win = window.open(
    buildTocPagesWindowUrl(),
    TOC_PAGES_WINDOW_NAME,
    POPUP_FEATURES,
  );
  if (!win) {
    return {
      ok: false,
      reason: '새 창을 열 수 없습니다. 팝업 차단을 확인해 주세요.',
    };
  }
  try {
    win.focus();
  } catch {
    /* ignore */
  }

  const srcBytes = await getPdfBytes();
  if (!srcBytes) {
    win.close();
    return { ok: false, reason: '먼저 PDF를 업로드해 주세요.' };
  }
  const bytes = await buildPdfBytesForFilePages(
    srcBytes,
    matched.map((p) => p.pageNum),
  );
  if (!bytes) {
    win.close();
    return { ok: false, reason: '목차 페이지 PDF를 만들지 못했습니다.' };
  }
  if (win.closed) {
    return {
      ok: false,
      reason: '새 창을 열 수 없습니다. 팝업 차단을 확인해 주세요.',
    };
  }
  await waitForTocPagesReady(win);
  if (win.closed) {
    return {
      ok: false,
      reason: '새 창을 열 수 없습니다. 팝업 차단을 확인해 주세요.',
    };
  }
  sendTocPagesPdf(win, bytes);
  return { ok: true };
}
