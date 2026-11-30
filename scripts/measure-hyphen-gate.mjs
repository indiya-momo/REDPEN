/**
 * 긴 합성어 붙임표 게이트 — citation 수집·버킷·A/B 교차 검증.
 *
 *   npx vite-node scripts/measure-hyphen-gate.mjs --ab
 *   npx vite-node scripts/measure-hyphen-gate.mjs --measure
 *
 * 환경:
 *   VERBS_TSV  — verbs.tsv 경로 (기본: 바탕화면 인디야/dic/verbs.tsv)
 *   PAGE_FROM / PAGE_TO — 쪽 범위 (1-based, 포함). --ab 기본 20~40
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
  clearAuxiliaryDictSolidCache,
  enrichAuxiliaryDictSolid,
  resetAuxiliaryDictSolidStdictCallCount,
} from '../src/lib/auxiliaryDictSolid.js';
import {
  parseVerbsTsv,
  collectSpaceRequiredLemmas,
  cleanLemma,
  classifyHyphenLemma,
} from './lib/stdict-verb-forms-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.resolve(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

// 샘플 PDF가 있는 폴더. 환경 변수 REDPEN_SAMPLE_DIR로 지정 (예: 본인 바탕 화면 경로)
const desk = process.env.REDPEN_SAMPLE_DIR;
if (!desk) throw new Error('REDPEN_SAMPLE_DIR 환경 변수에 샘플 PDF 폴더를 지정하세요');
const DEFAULT_TSV = path.join(desk, '인디야', 'dic', 'verbs.tsv');

const books = [
  // 원고/261105_…v3.pdf 는 1쪽짜리라 측정에 쓰지 않음.
  ['경주멍', path.join(desk, '261117_경주멍-본문 2교지_검토중_.pdf')],
  ['book_part2', path.join(desk, '새 폴더', 'book_part2.pdf')],
];

const SMOKE_TEXT = '어루만져주세요. 생각해주세요.';

function argFlag(name) {
  return process.argv.includes(name);
}

function envInt(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function buildSets(tsvPath) {
  const parsed = parseVerbsTsv(fs.readFileSync(tsvPath, 'utf8'));
  const { lemmaForms, droppedByLemma } = collectSpaceRequiredLemmas(
    parsed.formSides,
  );
  const K = new Set(lemmaForms.keys());
  const H = new Set();
  let hNotPosOk = 0;
  let caretRows = 0;
  for (const { word, pos } of parsed.rows) {
    if (String(word).includes('^')) caretRows += 1;
    if (!word.includes('-')) continue;
    const l = cleanLemma(word);
    if (!l) continue;
    H.add(l);
    if (!/동사|형용사|보조/.test(String(pos ?? ''))) hNotPosOk += 1;
  }
  return { K, H, droppedByLemma, hNotPosOk, caretRows };
}

function longCompoundRules() {
  const rules = ensureDefaultAuxiliaryVerbs([])
    .filter((r) => r.bonBojoItemId === BON_BOJO_LONG_COMPOUND_SPLIT_ID)
    .map((r) => ({ ...r, enabled: true }));
  return rules;
}

/**
 * 제품과 같이 finalize → glued → nonAeo까지 돌린 뒤 긴 합성어 그룹만 남긴다.
 * (glued 끝의 morph 가지치기가 붙임표 칸 도달 분모에 영향을 준다.)
 */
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

function collectCitationsFromGroups(groups, analyze) {
  /** @type {Set<string>} */
  const citations = new Set();
  let rows = 0;
  let emptyCitation = 0;
  for (const g of groups) {
    for (const inst of g.instances ?? []) {
      rows += 1;
      const citation = citationOfSplitRow(
        { suggestedText: String(inst?.suggestedText ?? '') },
        analyze,
      );
      if (!citation) {
        emptyCitation += 1;
        continue;
      }
      citations.add(citation);
    }
  }
  return { citations, rows, emptyCitation };
}

function makeRecordingFetch(seen) {
  return async (url) => {
    const q = new URL(String(url), 'http://127.0.0.1').searchParams.get('q') ?? '';
    if (q) seen.add(q);
    const body = {
      channel: {
        item: { word: `${q.slice(0, Math.max(0, q.length - 1))}-${q.slice(-1) || '다'}`, pos: '동사' },
      },
    };
    return {
      status: 200,
      ok: true,
      text: async () => JSON.stringify(body),
    };
  };
}

async function readPages(pdfPath, pageFrom, pageTo) {
  const fileBuf = fs.readFileSync(pdfPath);
  const data = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const pdf = await pdfjsLib.getDocument({
    data,
    cMapUrl: pathToFileURL(path.resolve(root, 'public/pdfjs/cmaps')).href + '/',
    cMapPacked: true,
  }).promise;
  const from = Math.max(1, pageFrom ?? 1);
  const to = Math.min(pdf.numPages, pageTo ?? pdf.numPages);
  /** @type {{ page: number, text: string }[]} */
  const pages = [];
  for (let n = from; n <= to; n += 1) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent({ includeMarkedContent: false });
    const items = content.items.filter((it) => typeof it?.str === 'string');
    const built = buildPageText(items);
    pages.push({ page: n, text: String(built.text ?? '') });
  }
  return { pages, numPages: pdf.numPages };
}

async function runChainForPages(pageRows, rules, analyze, fetchImpl) {
  clearAuxiliaryDictSolidCache();
  resetAuxiliaryDictSolidStdictCallCount();
  const pageTexts = pageRows.map(({ page, text }) => ({
    pageNum: page,
    text,
    visualText: text,
  }));
  const { results: grouped } = runRuleCheck(pageTexts, rules);
  return finalizeConsistencyCheckResults(
    await enrichAuxiliaryDictSolid(
      await enrichAuxiliaryNonAeoSpace(
        await enrichAuxiliaryGluedFromSpaced(
          finalizeConsistencyCheckResults(grouped, rules),
          pageTexts,
          { rules, globalExcludePhrases: [], analyze },
        ),
        pageTexts,
        { rules, globalExcludePhrases: [], analyze },
      ),
      {
        analyze,
        fetchImpl,
        verbForms: { meta: { source: 'measure' }, lemmas: {} },
      },
    ),
    rules,
  );
}

async function smokeCheck(rules, analyze) {
  const groups = await groupsAfterPreprocess(
    [{ page: 1, text: SMOKE_TEXT }],
    rules,
    analyze,
  );
  const { citations, rows } = collectCitationsFromGroups(groups, analyze);
  return {
    rules: rules.length,
    find: Boolean(rules[0]?.find),
    smokeRows: rows,
    smokeCitations: [...citations],
  };
}

async function runAb(analyze, rules, pageFrom, pageTo) {
  const target = books.find(([name]) => name === '경주멍');
  if (!target) throw new Error('경주멍 경로 없음');
  const [name, pdfPath] = target;
  if (!fs.existsSync(pdfPath)) {
    console.error(`파일 없음: ${pdfPath}`);
    process.exit(1);
  }
  const { pages, numPages } = await readPages(pdfPath, pageFrom, pageTo);
  const effectiveTo = Math.min(pageTo, numPages);
  process.stderr.write(
    `A/B ${name} ${pageFrom}~${effectiveTo} / ${numPages}쪽 (로드 ${pages.length}쪽)\n`,
  );
  if (pages.length === 0 || pageFrom > numPages) {
    throw new Error(
      `A/B 쪽 범위가 비었습니다. pageFrom=${pageFrom} numPages=${numPages}`,
    );
  }

  const groupsA = await groupsAfterPreprocess(pages, rules, analyze);
  const {
    citations: setA,
    rows: rowsA,
    emptyCitation: emptyA,
  } = collectCitationsFromGroups(groupsA, analyze);

  clearAuxiliaryDictSolidCache();
  resetAuxiliaryDictSolidStdictCallCount();
  /** @type {Set<string>} */
  const setB = new Set();
  const fetchImpl = makeRecordingFetch(setB);
  await runChainForPages(pages, rules, analyze, fetchImpl);

  const onlyA = [...setA].filter((c) => !setB.has(c)).sort((a, b) => a.localeCompare(b, 'ko'));
  const onlyB = [...setB].filter((c) => !setA.has(c)).sort((a, b) => a.localeCompare(b, 'ko'));

  return {
    book: name,
    pageFrom,
    pageTo: effectiveTo,
    pagesLoaded: pages.length,
    rowsA,
    emptyCitationA: emptyA,
    distinctA: setA.size,
    distinctB: setB.size,
    onlyA,
    onlyB,
    match: onlyA.length === 0 && onlyB.length === 0,
    vacuous: rowsA === 0 && setB.size === 0,
  };
}

async function runMeasure(analyze, rules, sets) {
  /** @type {Map<string, { count: number, bucket: string, samples: string[] }>} */
  const stats = new Map();
  const perBook = [];

  for (const [name, pdfPath] of books) {
    if (!fs.existsSync(pdfPath)) {
      perBook.push({ book: name, missing: true });
      continue;
    }
    process.stderr.write(`\n${name} …`);
    const { pages, numPages } = await readPages(pdfPath);
    let rows = 0;
    let emptyCitation = 0;
    /** @type {Set<string>} */
    const bookCitations = new Set();
    // 쪽 단위로 전처리하면 morph 캐시·메모리가 가벼움
    for (const { page, text } of pages) {
      const groups = await groupsAfterPreprocess(
        [{ page, text }],
        rules,
        analyze,
      );
      for (const g of groups) {
        for (const inst of g.instances ?? []) {
          rows += 1;
          const suggestedText = String(inst?.suggestedText ?? '');
          const citation = citationOfSplitRow({ suggestedText }, analyze);
          if (!citation) {
            emptyCitation += 1;
            continue;
          }
          bookCitations.add(citation);
          let s = stats.get(citation);
          if (!s) {
            s = {
              count: 0,
              bucket: classifyHyphenLemma(citation, sets),
              samples: [],
            };
            stats.set(citation, s);
          }
          s.count += 1;
          if (s.samples.length < 3) {
            s.samples.push(`${name} p.${page}: ${suggestedText}`);
          }
        }
      }
    }
    process.stderr.write(` ${numPages}쪽 rows=${rows} empty=${emptyCitation} distinct=${bookCitations.size}`);
    perBook.push({
      book: name,
      numPages,
      rows,
      emptyCitation,
      distinctCitation: bookCitations.size,
    });
  }

  const bucketTotals = {
    inK: { distinct: 0, occurrences: 0 },
    noForms: { distinct: 0, occurrences: 0 },
    onlyShort: { distinct: 0, occurrences: 0 },
    mixedHomograph: { distinct: 0, occurrences: 0 },
    mixedOtherOnly: { distinct: 0, occurrences: 0 },
    shortAndMixed: { distinct: 0, occurrences: 0 },
    outsideH: { distinct: 0, occurrences: 0 },
  };
  for (const s of stats.values()) {
    const b = bucketTotals[s.bucket] ?? bucketTotals.outsideH;
    b.distinct += 1;
    b.occurrences += s.count;
  }

  const topOutside = (bucket, n = 20) =>
    [...stats.entries()]
      .filter(([, s]) => s.bucket === bucket)
      .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], 'ko'))
      .slice(0, n)
      .map(([citation, s]) => ({
        citation,
        count: s.count,
        samples: s.samples,
      }));

  const allCitations = [...stats.entries()]
    .sort(
      (a, b) =>
        b[1].count - a[1].count || a[0].localeCompare(b[0], 'ko'),
    )
    .map(([citation, s]) => ({
      citation,
      count: s.count,
      bucket: s.bucket,
      samples: s.samples,
    }));

  return {
    hNotPosOk: sets.hNotPosOk,
    caretRows: sets.caretRows,
    H: sets.H.size,
    K: sets.K.size,
    perBook,
    totals: {
      distinctCitation: stats.size,
      occurrences: [...stats.values()].reduce((a, s) => a + s.count, 0),
      emptyCitation: perBook.reduce((a, b) => a + (b.emptyCitation || 0), 0),
      rows: perBook.reduce((a, b) => a + (b.rows || 0), 0),
    },
    buckets: bucketTotals,
    allCitations,
    samples: {
      noForms: topOutside('noForms'),
      mixedHomograph: topOutside('mixedHomograph'),
      shortAndMixed: topOutside('shortAndMixed'),
      onlyShort: topOutside('onlyShort'),
      mixedOtherOnly: topOutside('mixedOtherOnly'),
      outsideH: topOutside('outsideH'),
    },
  };
}

async function main() {
  const doAb = argFlag('--ab');
  const doMeasure = argFlag('--measure') || !doAb;
  const tsvPath = process.env.VERBS_TSV || process.argv.find((a) => a.endsWith('.tsv')) || DEFAULT_TSV;
  if (!fs.existsSync(tsvPath)) {
    console.error(`verbs.tsv 없음: ${tsvPath}`);
    process.exit(1);
  }

  // register:true — glued/nonAeo의 pruneAuxiliaryFalseMorph가 기본 analyzeLine을 쓸 때도
  // 같은 인스턴스를 본다. 래퍼는 citationOfSplitRow·명시 opts용.
  const kiwi = await loadKiwiNode({ register: true });
  if (!kiwi?.ready?.()) {
    console.error('Kiwi ready()=false — 측정을 중단합니다.');
    process.exit(1);
  }
  const analyze = (text, opts = {}) => analyzeLine(text, { ...opts, kiwi });

  const rules = longCompoundRules();
  const smoke = await smokeCheck(rules, analyze);
  if (smoke.rules !== 1 || !smoke.find || smoke.smokeRows < 1) {
    console.error('스모크 실패(규칙·find·히트):', smoke);
    process.exit(1);
  }
  process.stderr.write(
    `스모크 OK rules=${smoke.rules} find=${smoke.find} rows=${smoke.smokeRows} citations=${smoke.smokeCitations.join(',')}\n`,
  );

  const out = { smoke, kiwiReady: true };

  if (doAb) {
    const pageFrom = envInt('PAGE_FROM', 20);
    const pageTo = envInt('PAGE_TO', 40);
    out.ab = await runAb(analyze, rules, pageFrom, pageTo);
    process.stderr.write(
      `A/B match=${out.ab.match} onlyA=${out.ab.onlyA.length} onlyB=${out.ab.onlyB.length}\n`,
    );
  }

  if (doMeasure) {
    if (doAb && out.ab && !out.ab.match) {
      console.error('A/B 불일치 — measure를 건너뜁니다. onlyA/onlyB를 확인하세요.');
      console.log(JSON.stringify(out, null, 2));
      process.exit(2);
    }
    if (doAb && out.ab?.vacuous) {
      console.error(
        'A/B는 집합이 같지만 긴 합성어 행이 0건입니다. 쪽 범위를 넓혀 다시 --ab 하세요.',
      );
      console.log(JSON.stringify(out, null, 2));
      process.exit(3);
    }
    const sets = buildSets(tsvPath);
    out.measure = await runMeasure(analyze, rules, sets);
    const citePath = path.join(root, 'tmp', 'measured-citations.json');
    fs.mkdirSync(path.dirname(citePath), { recursive: true });
    const cites = (out.measure.allCitations ?? []).map((row) => row.citation);
    fs.writeFileSync(citePath, `${JSON.stringify(cites, null, 2)}\n`, 'utf8');
    process.stderr.write(`citation 목록 저장: ${citePath} (${cites.length})\n`);
  }

  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
