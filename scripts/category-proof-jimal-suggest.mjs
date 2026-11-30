/**
 * `-지 말다` split 제안을 원고 page.text에서 모은다.
 * 검사 화면에는 붙이지 않는다. 결과만 tmp에 적는다.
 *
 *   node scripts/category-proof-jimal-suggest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPageText } from '../src/lib/pdfPageText.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { suggestJiMaldaSplits } from '../src/lib/spacingSuggest/jiMaldaSplit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.resolve(__dirname, '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

// 샘플 PDF가 있는 폴더. 환경 변수 REDPEN_SAMPLE_DIR로 지정 (예: 본인 바탕 화면 경로)
const desk = process.env.REDPEN_SAMPLE_DIR;
if (!desk) throw new Error('REDPEN_SAMPLE_DIR 환경 변수에 샘플 PDF 폴더를 지정하세요');
const books = [
  ['경주멍', path.join(desk, '원고', '261105_경주멍-본문(1교)_박물관메모 반영_v3.pdf')],
  ['관장님', path.join(desk, '원고', '261111_관장님_ 2차.pdf')],
  ['진정환', path.join(desk, '원고', '261111_진정환 선생님 2차.pdf')],
  ['유물멍2', path.join(desk, '인디야', '인디야샘플PDF', '260414_유물멍2본문4교_크로스교_정_양_정_완료.pdf')],
  ['스트리트이코노미', path.join(desk, '인디야', '인디야샘플PDF', '260107_스트리트 이코노미-본문(4교).pdf')],
  ['세이노', path.join(desk, '인디야', '인디야샘플PDF', '세이노의가르침_230405.pdf')],
  ['날개', path.join(desk, '인디야', '인디야샘플PDF', '김해경-날개-조광_한글기반PDF.pdf')],
  ['박제', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '박제_한글기반pdf.pdf')],
  ['운수좋은날', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '운수 좋은 날 2_한글기반PDF.pdf')],
  ['제4원칙', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '제 4원칙_이하늘_한글PDF전환.pdf')],
];

async function readPages(pdfPath) {
  const fileBuf = fs.readFileSync(pdfPath);
  const data = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const pdf = await pdfjsLib.getDocument({
    data,
    cMapUrl: pathToFileURL(path.resolve(root, 'public/pdfjs/cmaps')).href + '/',
    cMapPacked: true,
  }).promise;
  /** @type {{ page: number, text: string }[]} */
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n += 1) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent({ includeMarkedContent: false });
    const items = content.items.filter((it) => typeof it?.str === 'string');
    const built = buildPageText(items);
    pages.push({ page: n, text: String(built.text ?? '') });
  }
  return pages;
}

async function main() {
  const kiwi = await loadKiwiNode({ register: false });
  if (!kiwi?.ready?.()) {
    console.error('Kiwi 인스턴스 없음. 제안을 만들지 않음.');
    process.exit(1);
  }

  const lines = [
    '# -지 말다 split 제안',
    '',
    '후보 끝: 마세요 · 말자 · 말라 · 말고. `지마` 단독은 후보가 아님.',
    '네 조건이 맞을 때만 띄운다. 검사 화면에는 없음.',
    '',
  ];
  let considered = 0;
  let splits = 0;
  let skipped = 0;
  /** @type {Map<string, number>} */
  const silentCounts = new Map();

  for (const [name, pdfPath] of books) {
    if (!fs.existsSync(pdfPath)) {
      lines.push(`## ${name}`, '', '파일 없음', '');
      continue;
    }
    process.stderr.write(`\n${name} …`);
    const pages = await readPages(pdfPath);
    /** @type {string[]} */
    const hits = [];
    let bookConsidered = 0;
    for (const { page, text } of pages) {
      const result = suggestJiMaldaSplits(text, { kiwi, includeSilent: true });
      bookConsidered += result.considered;
      considered += result.considered;
      skipped += result.skipped;
      for (const hit of result.suggestions) {
        splits += 1;
        hits.push(`${page}쪽 ${hit.surface} → ${hit.suggestedText}`);
      }
      for (const surface of result.silent) {
        silentCounts.set(surface, (silentCounts.get(surface) ?? 0) + 1);
      }
    }
    lines.push(`## ${name} (${pages.length}쪽, 후보 ${bookConsidered})`, '');
    if (!hits.length) lines.push('제안 없음', '');
    else {
      for (const hit of hits) lines.push(`- ${hit}`);
      lines.push('');
    }
  }

  lines.push('## 합계', '');
  lines.push(`- 후보 어절: ${considered}`);
  lines.push(`- split: ${splits}`);
  lines.push(`- 분석 불가: ${skipped}`);
  lines.push('');
  lines.push('## 침묵한 후보 (표면별 건수)', '');
  const silentRows = [...silentCounts.entries()].sort((a, b) => b[1] - a[1]);
  if (!silentRows.length) lines.push('없음', '');
  else {
    lines.push('| 표면 | 건수 |');
    lines.push('|------|------|');
    for (const [surface, n] of silentRows) lines.push(`| ${surface} | ${n} |`);
    lines.push('');
  }

  const out = path.join(root, 'tmp', 'category-proof-jimal-suggest.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join('\n'), 'utf8');
  console.log(JSON.stringify({ considered, splits, skipped, silentKinds: silentRows.length }));
  console.log(out);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
