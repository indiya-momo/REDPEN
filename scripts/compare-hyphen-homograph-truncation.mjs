/**
 * TSV에서 같은 cleanLemma 행이 10개 이상인 낱말 표본 → API vs H.
 * num=10 잘림 후보를 겨냥한다.
 *
 *   npx vite-node scripts/compare-hyphen-homograph-truncation.mjs "<verbs.tsv>"
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchStdictExact } from '../src/lib/unifyStdictPos.js';
import { headwordHasCompoundHyphen } from '../src/lib/auxiliaryDictSolid.js';
import {
  parseVerbsTsv,
  collectSpaceRequiredLemmas,
  cleanLemma,
  classifyHyphenLemma,
} from './lib/stdict-verb-forms-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const ORIGIN = process.env.STDICT_ORIGIN || 'http://127.0.0.1:5173';
const fetchImpl = (url, init) => fetch(new URL(url, ORIGIN), init);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLE = Number(process.env.SAMPLE_N || 30);

const tsvPath = process.argv[2];
if (!tsvPath) {
  console.error(
    '사용법: npx vite-node scripts/compare-hyphen-homograph-truncation.mjs "<verbs.tsv>"',
  );
  process.exit(1);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sample(arr, n, seed) {
  const r = rng(seed);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}

async function lookup(c) {
  for (let t = 0; t < 2; t += 1) {
    let r;
    try {
      r = await fetchStdictExact(c, { fetchImpl, timeoutMs: 15_000 });
    } catch (e) {
      r = { error: String(e), hits: [], headwords: [] };
    }
    if (!r.error) return r;
    if (/STDICT_KEY_MISSING|503/.test(String(r.error))) {
      throw new Error(`키/프록시 문제: ${r.error}`);
    }
    await sleep(500);
  }
  return { error: 'retry-failed', headwords: [], hits: [] };
}

const parsed = parseVerbsTsv(fs.readFileSync(tsvPath, 'utf8'));
const { lemmaForms, droppedByLemma } = collectSpaceRequiredLemmas(
  parsed.formSides,
);
const K = new Set(lemmaForms.keys());
const H = new Set();
/** @type {Map<string, number>} */
const lemmaRowCount = new Map();
for (const { word } of parsed.rows) {
  const l = cleanLemma(word);
  if (!l) continue;
  lemmaRowCount.set(l, (lemmaRowCount.get(l) ?? 0) + 1);
  if (word.includes('-')) H.add(l);
}
const sets = { K, H, droppedByLemma };

const heavy = [...lemmaRowCount.entries()]
  .filter(([, n]) => n >= 10)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));

const targets = sample(
  heavy.map(([l]) => l),
  SAMPLE,
  11,
);

process.stderr.write(
  `동형어≥10 표제어 ${heavy.length}개 중 표본 ${targets.length}\n`,
);

const rows = [];
for (const c of targets) {
  const r = await lookup(c);
  const api = r.error ? null : headwordHasCompoundHyphen(r.headwords, c);
  const h = H.has(c);
  rows.push({
    c,
    tsvRows: lemmaRowCount.get(c) ?? 0,
    h,
    k: K.has(c),
    bucket: classifyHyphenLemma(c, sets),
    err: r.error ?? null,
    api,
    hits: r.headwords?.length ?? 0,
    truncatedSuspect: !r.error && api === false && h && (r.headwords?.length ?? 0) >= 10,
    mismatch: !r.error && api !== h,
  });
  await sleep(150);
}

const ok = rows.filter((row) => !row.err);
const mism = ok.filter((row) => row.mismatch);
const trunc = ok.filter((row) => row.truncatedSuspect);
const hitDist = {};
for (const row of ok) {
  hitDist[String(row.hits)] = (hitDist[String(row.hits)] ?? 0) + 1;
}

const out = {
  runDate: new Date().toISOString().slice(0, 10),
  heavyLemmaCount: heavy.length,
  sampleSize: targets.length,
  totals: {
    ok: ok.length,
    errors: rows.length - ok.length,
    mismatches: mism.length,
    truncatedSuspect: trunc.length,
  },
  hitDist,
  topHeavy: heavy.slice(0, 15).map(([c, n]) => ({ c, tsvRows: n, inH: H.has(c) })),
  mismatches: mism,
  truncatedSuspects: trunc,
  rows,
};

const outDir = path.join(root, 'project-docs', 'hyphen-gate-evidence-2026-11-19');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'compare-homograph-truncation.json');
fs.writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
fs.writeFileSync(
  path.join(root, 'tmp', 'compare-homograph-truncation.json'),
  `${JSON.stringify(out, null, 2)}\n`,
  'utf8',
);

console.log(
  JSON.stringify(
    {
      heavyLemmaCount: out.heavyLemmaCount,
      sampleSize: out.sampleSize,
      totals: out.totals,
      hitDist: out.hitDist,
      mismatches: out.mismatches.map((m) => ({
        c: m.c,
        api: m.api,
        h: m.h,
        hits: m.hits,
        tsvRows: m.tsvRows,
        truncatedSuspect: m.truncatedSuspect,
      })),
      truncatedSuspects: out.truncatedSuspects.map((m) => m.c),
      saved: outPath,
    },
    null,
    2,
  ),
);
