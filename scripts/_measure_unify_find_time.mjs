/**
 * 표기 통일 추천 찾기(1차) 시간 — 원고 전체를 바른에 넣지 않음.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDF =
  'C:\\Users\\gikan\\OneDrive\\바탕 화면\\인디야\\인디야샘플PDF\\260107_스트리트 이코노미-본문(4교).pdf';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

async function main() {
  const { buildPageText, dedupeOverlayTextItems } = await import(
    '../src/lib/pdfPageText.js'
  );
  const buf = readFileSync(PDF);
  const tPdf = performance.now();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const pageTexts = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent({
      disableCombineTextItems: true,
    });
    const items = dedupeOverlayTextItems(
      content.items.filter((it) => 'str' in it),
    );
    const built = buildPageText(items);
    pageTexts.push({
      pageNum: i,
      text: built.text,
      visualText: built.visualText ?? built.text,
      textLayout: built.textLayout,
      items,
      itemRefs: built.itemRefs,
      itemRefsLayout: built.itemRefsLayout,
    });
  }
  console.log(
    `extract ${pageTexts.length}p  ${((performance.now() - tPdf) / 1000).toFixed(1)}s`,
  );

  const {
    discoverSpacingUnifyCandidatesAsync,
    enrichClustersWithItemHitsAsync,
  } = await import('../src/lib/unifyCandidateDiscover.js');

  const t0 = performance.now();
  const result = await discoverSpacingUnifyCandidatesAsync(pageTexts, {
    includeRaw: true,
    maxClusters: Infinity,
  });
  const d1 = (performance.now() - t0) / 1000;
  const clusters = result.clusters ?? result;
  console.log(
    `1_discover  ${d1.toFixed(1)}s  clusters ${clusters.length}`,
  );

  const t1 = performance.now();
  const next = await enrichClustersWithItemHitsAsync(clusters, pageTexts);
  const d2 = (performance.now() - t1) / 1000;
  console.log(`2_enrich  ${d2.toFixed(1)}s  clusters ${next.length}`);
  console.log(
    `표기 통일 추천 찾기 1차  ${((performance.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
