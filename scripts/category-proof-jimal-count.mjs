/**
 * `-지 말다` 붙여 쓴 표면의 원고 출현 건수.
 * page.text만 센다. 표제어·전문은 남기지 않고, 육안용 짧은 창만 tmp에 적는다.
 *
 *   node scripts/category-proof-jimal-count.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPageText } from '../src/lib/pdfPageText.js';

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
  ['과학교과서', path.join(desk, '인디야', '인디야샘플PDF', '과학교과서_up.pdf')],
  ['날개', path.join(desk, '인디야', '인디야샘플PDF', '김해경-날개-조광_한글기반PDF.pdf')],
  ['박제', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '박제_한글기반pdf.pdf')],
  ['운수좋은날', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '운수 좋은 날 2_한글기반PDF.pdf')],
  ['제4원칙', path.join(desk, '인디야', '인디야샘플PDF', '한글_PDF_인디야', '제 4원칙_이하늘_한글PDF전환.pdf')],
];

/** 긴 표면이 짧은 표면을 먼저 먹는다. 지마켓은 충돌 칸. */
const SURFACES = [
  '지마켓',
  '지말아라',
  '지말아서',
  '지말아야',
  '지마세요',
  '지말아요',
  '지말아',
  '지마라',
  '지마요',
  '지마',
];

function countPage(text) {
  /** @type {Record<string, { n: number, windows: string[] }>} */
  const hits = Object.fromEntries(SURFACES.map((s) => [s, { n: 0, windows: [] }]));
  const s = String(text ?? '');
  let i = 0;
  while (i < s.length) {
    const found = SURFACES.find((needle) => s.startsWith(needle, i));
    if (!found) {
      i += 1;
      continue;
    }
    const row = hits[found];
    row.n += 1;
    if (row.windows.length < 5) {
      const from = Math.max(0, i - 8);
      const to = Math.min(s.length, i + found.length + 8);
      row.windows.push(s.slice(from, to).replace(/\s+/g, ' '));
    }
    i += found.length;
  }
  return hits;
}

async function readPdf(pdfPath) {
  const fileBuf = fs.readFileSync(pdfPath);
  const data = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const pdf = await pdfjsLib.getDocument({
    data,
    cMapUrl: pathToFileURL(path.resolve(root, 'public/pdfjs/cmaps')).href + '/',
    cMapPacked: true,
  }).promise;
  /** @type {Record<string, { n: number, windows: string[] }>} */
  const total = Object.fromEntries(SURFACES.map((s) => [s, { n: 0, windows: [] }]));
  for (let n = 1; n <= pdf.numPages; n += 1) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent({ includeMarkedContent: false });
    const items = content.items.filter((it) => typeof it?.str === 'string');
    const built = buildPageText(items);
    const pageHits = countPage(String(built.text ?? ''));
    for (const key of SURFACES) {
      total[key].n += pageHits[key].n;
      for (const w of pageHits[key].windows) {
        if (total[key].windows.length < 5) total[key].windows.push(`${n}P ${w}`);
      }
    }
  }
  return { pages: pdf.numPages, hits: total };
}

async function main() {
  const lines = ['# -지 말다 붙여 쓴 표면 건수', '', '긴 표면 우선. page.text. 같은 책의 다른 교체는 넣지 않음.', ''];
  /** @type {Record<string, number>} */
  const grand = Object.fromEntries(SURFACES.map((s) => [s, 0]));
  for (const [name, pdfPath] of books) {
    if (!fs.existsSync(pdfPath)) {
      lines.push(`## ${name}`, '', '파일 없음', '');
      continue;
    }
    process.stderr.write(`\n${name} …`);
    const { pages, hits } = await readPdf(pdfPath);
    lines.push(`## ${name} (${pages}쪽)`, '');
    lines.push('| 표면 | 건수 |');
    lines.push('|------|------|');
    for (const key of SURFACES) {
      grand[key] += hits[key].n;
      lines.push(`| ${key} | ${hits[key].n} |`);
    }
    lines.push('');
    for (const key of SURFACES) {
      if (!hits[key].n) continue;
      lines.push(`- ${key}`);
      for (const w of hits[key].windows) lines.push(`  - ${w}`);
    }
    lines.push('');
  }
  lines.push('## 합계', '');
  lines.push('| 표면 | 건수 |');
  lines.push('|------|------|');
  for (const key of SURFACES) lines.push(`| ${key} | ${grand[key]} |`);
  lines.push('');
  const out = path.join(root, 'tmp', 'category-proof-jimal-count.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join('\n'), 'utf8');
  console.log(JSON.stringify(grand));
  console.log(out);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
