/**
 * 둘러보기 전에 샘플 원고를 열어 둔다. MainScreen 첫 페인트에 업로드된 상태로 쓴다.
 */
import {
  getPdfProducerHints,
  validatePublishablePdf,
} from './pdfPublishGate.js';
import { extractAllPagesText, loadPdfFromBuffer } from './pdfService.js';
import {
  fetchGuestEntrySamplePdfFile,
  GUEST_ENTRY_SAMPLE_PDF_DISPLAY_NAME,
} from './onboardingSamplePdf.js';

/**
 * @typedef {{
 *   fileName: string,
 *   sizeBytes: number,
 *   buffer: ArrayBuffer,
 *   doc: import('pdfjs-dist').PDFDocumentProxy,
 *   pages: import('./pdfService.js').PageData[],
 * }} GuestDemoPdfPrepared
 */

/** @type {GuestDemoPdfPrepared | null} */
let prepared = null;
/** @type {Promise<GuestDemoPdfPrepared> | null} */
let inflight = null;

/** @returns {GuestDemoPdfPrepared | null} */
export function peekGuestDemoPdfPrepared() {
  return prepared;
}

/** @returns {Promise<GuestDemoPdfPrepared>} */
export async function prepareGuestDemoPdf() {
  if (
    prepared?.doc &&
    prepared.fileName === GUEST_ENTRY_SAMPLE_PDF_DISPLAY_NAME
  ) {
    return prepared;
  }
  if (inflight) return inflight;
  inflight = (async () => {
    const file = await fetchGuestEntrySamplePdfFile();
    const buffer = await file.arrayBuffer();
    const keep = buffer.slice(0);
    const doc = await loadPdfFromBuffer(keep.slice(0));
    const pages = await extractAllPagesText(doc);
    const producerHints = await getPdfProducerHints(doc);
    const validation = validatePublishablePdf({ producerHints, pages });
    if (!validation.ok) {
      throw new Error(
        validation.message || '데모 원고를 불러오지 못했습니다',
      );
    }
    prepared = {
      fileName: file.name,
      sizeBytes: file.size,
      buffer: keep,
      doc,
      pages,
    };
    return prepared;
  })();
  try {
    return await inflight;
  } catch (err) {
    prepared = null;
    throw err;
  } finally {
    inflight = null;
  }
}
