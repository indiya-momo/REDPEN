/**
 * 띄어 쓴 `-아/-어` + 보조용언 확인 후보를 원고에서 모은다.
 * 등재된 기본형만 남긴다. 검사 화면에는 붙이지 않는다.
 *
 *   node scripts/category-proof-aux-confirm.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPageText } from '../src/lib/pdfPageText.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { confirmAuxPairs } from '../src/lib/spacingSuggest/auxPairConfirm.js';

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

const dictCache = new Map();
let dictCalls = 0;

function hangulKey(value) {
  return String(value ?? '').replace(/[-^]/g, '').replace(/[^\uAC00-\uD7A3]/g, '');
}

async function isRegistered(lemma) {
  if (dictCache.has(lemma)) return dictCache.get(lemma);
  dictCalls += 1;
  const res = await fetch(
    `http://127.0.0.1:5173/api/stdict?q=${encodeURIComponent(lemma)}`,
  );
  if (!res.ok) {
    dictCache.set(lemma, null);
    return null;
  }
  const data = await res.json();
  const raw = data?.channel?.item ?? [];
  const items = Array.isArray(raw) ? raw : [raw];
  const q = hangulKey(lemma);
  const yes = items.some((it) => {
    const word = hangulKey(it?.word);
    const pos = String(it?.pos ?? '');
    return word === q && /동사|형용사|보조/.test(pos);
  });
  dictCache.set(lemma, yes);
  return yes;
}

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

function windowOf(text, pair) {
  const at = text.indexOf(pair);
  if (at < 0) return pair;
  return text
    .slice(Math.max(0, at - 10), at + pair.length + 10)
    .replace(/\s+/g, ' ');
}

async function main() {
  const kiwi = await loadKiwiNode({ register: false });
  if (!kiwi?.ready?.()) {
    console.error('Kiwi 인스턴스 없음.');
    process.exit(1);
  }

  /** @type {Map<string, { lemma: string, n: number, sample: string }>} */
  const totals = new Map();
  let considered = 0;
  let notOneToOne = 0;
  let notAux = 0;
  let morph = 0;
  let unregistered = 0;
  let skipped = 0;
  let confirms = 0;
  const lines = [
    '# 보조용언 두 어절 확인 후보',
    '',
    '앞 어절이 아/어로 끝나고, 1:1이며, 뒤가 VX이고, 기본형이 용언으로 등재된 것만.',
    '등급은 확인. 붙여라가 아니다. 검사 화면에는 없음.',
    '`들어 온`처럼 1:1이 깨진 쌍은 여기 없다.',
    '',
  ];

  for (const [name, pdfPath] of books) {
    if (!fs.existsSync(pdfPath)) {
      lines.push(`## ${name}`, '', '파일 없음', '');
      continue;
    }
    process.stderr.write(`\n${name} …`);
    const pages = await readPages(pdfPath);
    /** @type {Map<string, { lemma: string, n: number, sample: string }>} */
    const book = new Map();
    for (const { page, text } of pages) {
      const result = await confirmAuxPairs(text, {
        kiwi,
        includeDetail: true,
        isRegistered,
      });
      considered += result.considered;
      notOneToOne += result.notOneToOne;
      notAux += result.notAux;
      morph += result.morph;
      unregistered += result.unregistered;
      skipped += result.skipped;
      for (const hit of result.confirms) {
        confirms += 1;
        const row = book.get(hit.pair) ?? {
          lemma: hit.lemma,
          n: 0,
          sample: `${page}쪽 ${windowOf(text, hit.pair)}`,
        };
        row.n += 1;
        book.set(hit.pair, row);
        const all = totals.get(hit.pair) ?? { lemma: hit.lemma, n: 0, sample: `${name} ${row.sample}` };
        all.n += 1;
        totals.set(hit.pair, all);
      }
    }
    lines.push(`## ${name} (${pages.length}쪽)`, '');
    if (!book.size) lines.push('확인 없음', '');
    else {
      const rows = [...book.entries()].sort((a, b) => b[1].n - a[1].n);
      for (const [pair, row] of rows) {
        lines.push(`- ${pair} → ${row.lemma} · ${row.n} · ${row.sample}`);
      }
      lines.push('');
    }
  }

  lines.push('## 합계', '');
  lines.push(`- 아/어 이웃 어절: ${considered}`);
  lines.push(`- 1:1 깨짐: ${notOneToOne}`);
  lines.push(`- 보조 VX 아님: ${notAux}`);
  lines.push(`- 형태는 통과: ${morph}`);
  lines.push(`- 사전 미등재: ${unregistered}`);
  lines.push(`- 분석·사전 불가: ${skipped}`);
  lines.push(`- 확인: ${confirms}`);
  lines.push(`- 사전 호출(표제어 종류): ${dictCalls}`);
  lines.push('');

  const out = path.join(root, 'tmp', 'category-proof-aux-confirm.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join('\n'), 'utf8');
  console.log(JSON.stringify({
    considered,
    notOneToOne,
    notAux,
    morph,
    unregistered,
    skipped,
    confirms,
    dictCalls,
    kinds: totals.size,
  }));
  console.log(out);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
