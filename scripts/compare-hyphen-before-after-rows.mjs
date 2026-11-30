/**
 * 긴 합성어 붙임표 게이트 — 교체 전(API) / 후(H) 지적 행 수 비교.
 *
 *   npx vite-node scripts/compare-hyphen-before-after-rows.mjs
 *
 * 전제: Vite :5173 + STDICT_API_KEY (before=API)
 * 출력: tmp/compare-hyphen-before-after-rows.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPageText } from '../src/lib/pdfPageText.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { analyzeLine } from '../src/lib/kiwiMorph/analyze.js';
import { ensureDefaultAuxiliaryVerbs } from '../src/lib/defaultAuxiliaryVerbs.js';
import { BON_BOJO_LONG_COMPOUND_SPLIT_ID } from '../src/lib/bonBojoRules.js';
import { runRuleCheck } from '../src/lib/ruleEngine.js';
import { finalizeConsistencyCheckResults } from '../src/lib/checkResultUtils.js';
import { enrichAuxiliaryGluedFromSpaced } from '../src/lib/auxiliaryGluedFromSpaced.js';
import { enrichAuxiliaryNonAeoSpace } from '../src/lib/auxiliaryNonAeoSpace.js';
import {
  citationOfSplitRow,
  headwordHasCompoundHyphen,
  longCompoundSplitLemma,
} from '../src/lib/auxiliaryDictSolid.js';
import {
  citationHasCompoundHyphen,
  ensureStdictVerbFormsLoaded,
  resolveSpaceRequiredLemma,
  setStdictVerbFormsForTests,
} from '../src/lib/stdictVerbForms.js';
import { fetchStdictExact } from '../src/lib/unifyStdictPos.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.resolve(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

// 샘플 PDF가 있는 폴더. 환경 변수 REDPEN_SAMPLE_DIR로 지정 (예: 본인 바탕 화면 경로)
const desk = process.env.REDPEN_SAMPLE_DIR;
if (!desk) throw new Error('REDPEN_SAMPLE_DIR 환경 변수에 샘플 PDF 폴더를 지정하세요');
const ORIGIN = process.env.STDICT_ORIGIN || 'http://127.0.0.1:5173';
const fetchImpl = (url, init) => fetch(new URL(url, ORIGIN), init);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 검토중 PDF가 없어 교정완료로 대체. book_part2는 동일. */
const books = [
  [
    '경주멍',
    path.join(desk, '261117_경주멍-본문 2교지_교정완료.pdf'),
    { note: '검토중_ 없음 → 교정완료로 대체' },
  ],
  ['book_part2', path.join(desk, '새 폴더', 'book_part2.pdf'), {}],
];

function longCompoundRules() {
  return ensureDefaultAuxiliaryVerbs([])
    .filter((r) => r.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID)
    .map((r) => ({ ...r, enabled: true }));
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
  return { pages, numPages: pdf.numPages };
}

async function groupsAfterPreprocess(pageRows, rules, analyze) {
  const pageTexts = pageRows.map(({ page, text }) => ({
    pageNum: page,
    text,
    visualText: text,
  }));
  const { results: grouped } = runRuleCheck(pageTexts, rules);
  const after = await enrichAuxiliaryNonAeoSpace(
    await enrichAuxiliaryGluedFromSpaced(
      finalizeConsistencyCheckResults(grouped, rules),
      pageTexts,
      { rules, globalExcludePhrases: [], analyze },
    ),
    pageTexts,
    { rules, globalExcludePhrases: [], analyze },
  );
  return (after ?? []).filter(
    (g) => g?.patternKind === 'auxiliary-verb' && g.auxSplitLongCompound,
  );
}

async function apiHasHyphen(citation, cache) {
  if (cache.has(citation)) return cache.get(citation);
  const packed = await fetchStdictExact(citation, { fetchImpl });
  const pass =
    !packed.error &&
    headwordHasCompoundHyphen(packed.headwords ?? packed.hits ?? [], citation);
  const row = {
    pass: Boolean(pass),
    error: packed.error ?? null,
    hitCount: Array.isArray(packed.headwords)
      ? packed.headwords.length
      : Array.isArray(packed.hits)
        ? packed.hits.length
        : 0,
  };
  cache.set(citation, row);
  await sleep(80);
  return row;
}

function visibleAfterGate(passGate, suggestedText) {
  if (!passGate) return false;
  const lemma = longCompoundSplitLemma(suggestedText);
  if (!lemma) return false;
  // 제품과 동일: 붙임표 OK + 본+보가 추출본 띄움필수면 지적에서 뺌
  return !resolveSpaceRequiredLemma(lemma, lemma);
}

async function main() {
  const verbForms = JSON.parse(
    fs.readFileSync(path.join(root, 'public/data/stdict-verb-forms.json'), 'utf8'),
  );
  setStdictVerbFormsForTests(verbForms);
  await ensureStdictVerbFormsLoaded({ verbForms });

  const kiwi = await loadKiwiNode({ register: true });
  if (!kiwi?.ready?.()) {
    console.error('Kiwi ready()=false');
    process.exit(1);
  }
  const analyze = (text, opts = {}) => analyzeLine(text, { ...opts, kiwi });
  const rules = longCompoundRules();

  /** @type {Map<string, { pass: boolean, error: string|null, hitCount: number }>} */
  const apiCache = new Map();
  const perBook = [];
  /** @type {object[]} */
  const diffs = [];

  for (const [name, pdfPath, meta] of books) {
    if (!fs.existsSync(pdfPath)) {
      perBook.push({ book: name, missing: true, path: pdfPath });
      continue;
    }
    process.stderr.write(`\n${name} …`);
    const { pages, numPages } = await readPages(pdfPath);
    let candidates = 0;
    let afterGateH = 0;
    let afterGateApi = 0;
    let visibleH = 0;
    let visibleApi = 0;
    let emptyCitation = 0;
    let apiErrors = 0;

    for (const { page, text } of pages) {
      const groups = await groupsAfterPreprocess([{ page, text }], rules, analyze);
      for (const g of groups) {
        for (const inst of g.instances ?? []) {
          candidates += 1;
          const suggestedText = String(inst?.suggestedText ?? '');
          const citation = citationOfSplitRow({ suggestedText }, analyze);
          if (!citation) {
            emptyCitation += 1;
            continue;
          }
          const passH = citationHasCompoundHyphen(citation);
          const api = await apiHasHyphen(citation, apiCache);
          if (api.error) apiErrors += 1;
          const passApi = api.pass;

          if (passH) afterGateH += 1;
          if (passApi) afterGateApi += 1;
          const visH = visibleAfterGate(passH, suggestedText);
          const visApi = visibleAfterGate(passApi, suggestedText);
          if (visH) visibleH += 1;
          if (visApi) visibleApi += 1;

          if (passH !== passApi || visH !== visApi) {
            diffs.push({
              book: name,
              page,
              citation,
              suggestedText,
              passH,
              passApi,
              visH,
              visApi,
              apiError: api.error,
              apiHits: api.hitCount,
            });
          }
        }
      }
    }

    process.stderr.write(
      ` ${numPages}쪽 cand=${candidates} gate H/API=${afterGateH}/${afterGateApi} visible H/API=${visibleH}/${visibleApi}`,
    );
    perBook.push({
      book: name,
      path: pdfPath,
      note: meta.note ?? null,
      numPages,
      candidates,
      emptyCitation,
      apiErrors,
      afterGate: { beforeApi: afterGateApi, afterH: afterGateH, delta: afterGateH - afterGateApi },
      visibleFindings: {
        beforeApi: visibleApi,
        afterH: visibleH,
        delta: visibleH - visibleApi,
      },
    });
  }

  const totals = perBook.reduce(
    (acc, b) => {
      if (b.missing) return acc;
      acc.candidates += b.candidates;
      acc.afterGateBefore += b.afterGate.beforeApi;
      acc.afterGateAfter += b.afterGate.afterH;
      acc.visibleBefore += b.visibleFindings.beforeApi;
      acc.visibleAfter += b.visibleFindings.afterH;
      return acc;
    },
    {
      candidates: 0,
      afterGateBefore: 0,
      afterGateAfter: 0,
      visibleBefore: 0,
      visibleAfter: 0,
    },
  );

  const out = {
    runDate: new Date().toISOString().slice(0, 10),
    origin: ORIGIN,
    note:
      'before=API headwordHasCompoundHyphen, after=local H. visible=게이트 통과 후 본+보 띄움필수면 제외(제품과 동일).',
    perBook,
    totals: {
      ...totals,
      afterGateDelta: totals.afterGateAfter - totals.afterGateBefore,
      visibleDelta: totals.visibleAfter - totals.visibleBefore,
    },
    diffCount: diffs.length,
    diffs,
    apiCacheSize: apiCache.size,
  };

  const outPath = path.join(root, 'tmp', 'compare-hyphen-before-after-rows.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  process.stderr.write(`\n저장: ${outPath}\n`);
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
