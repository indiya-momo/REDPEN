import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildPdfBytesForFilePages } from './openTocPagesWindow.js';

async function samplePdf(pageCount = 4) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) doc.addPage();
  return doc.save();
}

describe('openTocPagesWindow', () => {
  it('지정한 파일 장만 새 PDF로 모은다', async () => {
    const src = await samplePdf(5);
    const out = await buildPdfBytesForFilePages(src, [2, 4]);
    expect(out).toBeTruthy();
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
  });

  it('없는 장이면 null', async () => {
    const src = await samplePdf(2);
    expect(await buildPdfBytesForFilePages(src, [])).toBeNull();
    expect(await buildPdfBytesForFilePages(src, [9])).toBeNull();
  });
});
