/**
 * 붙임표 게이트: API(headwordHasCompoundHyphen) vs H 포함 여부 대조.
 *
 *   npx vite-node scripts/compare-hyphen-api-vs-h.mjs "<verbs.tsv>"
 *
 * 전제: Vite :5173 + STDICT_API_KEY
 * 입력: tmp/measured-citations.json (measure-hyphen-gate --measure가 저장)
 * 출력: tmp/compare-hyphen-api-vs-h.json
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
const DOWNLOADED = '2026-11-06'; // build-stdict-verb-forms.mjs 와 동일

const ORIGIN = process.env.STDICT_ORIGIN || 'http://127.0.0.1:5173';
const fetchImpl = (url, init) => fetch(new URL(url, ORIGIN), init);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tsvPath = process.argv[2];
if (!tsvPath) {
  console.error(
    '사용법: npx vite-node scripts/compare-hyphen-api-vs-h.mjs "<verbs.tsv>"',
  );
  process.exit(1);
}
const measuredPath = path.join(root, 'tmp', 'measured-citations.json');
if (!fs.existsSync(measuredPath)) {
  console.error(`없음: ${measuredPath} — 먼저 measure-hyphen-gate --measure`);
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

const parsed = parseVerbsTsv(fs.readFileSync(tsvPath, 'utf8'));
const { lemmaForms, droppedByLemma } = collectSpaceRequiredLemmas(
  parsed.formSides,
);
const K = new Set(lemmaForms.keys());
const H = new Set();
const nonHyphen = new Set();
for (const { word } of parsed.rows) {
  const l = cleanLemma(word);
  if (!l) continue;
  if (word.includes('-')) H.add(l);
  else nonHyphen.add(l);
}
for (const l of H) nonHyphen.delete(l);
const sets = { K, H, droppedByLemma };

/** @type {Record<string, string[]>} */
const byBucket = {};
for (const l of H) {
  if (K.has(l)) continue;
  const b = classifyHyphenLemma(l, sets);
  (byBucket[b] ??= []).push(l);
}

const measuredRaw = JSON.parse(fs.readFileSync(measuredPath, 'utf8'));
const measured = Array.isArray(measuredRaw)
  ? measuredRaw.map(String)
  : (measuredRaw.citations ?? []).map(String);

const groups = {
  measured,
  noForms: sample(byBucket.noForms ?? [], 30, 1),
  mixedAndShort: [
    ...(byBucket.mixedHomograph ?? []),
    ...(byBucket.shortAndMixed ?? []),
    ...(byBucket.mixedOtherOnly ?? []),
    ...(byBucket.onlyShort ?? []),
  ],
  inK: sample([...K], 30, 2),
  negativeNonH: sample([...nonHyphen], 30, 3),
};

/**
 * @param {string} c
 */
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

function apiHyphen(r, c) {
  return headwordHasCompoundHyphen(r.headwords, c);
}

async function main() {
  process.stderr.write(
    `실행일 ${new Date().toISOString().slice(0, 10)} · 덤프 DOWNLOADED=${DOWNLOADED}\n`,
  );
  process.stderr.write(`ORIGIN ${ORIGIN}\n`);

  for (const [c, expected] of [
    ['어루만지다', true],
    ['생각하다', true],
    ['가르치다', false],
  ]) {
    const r = await lookup(c);
    const got = r.error ? null : apiHyphen(r, c);
    if (r.error || got !== expected) {
      throw new Error(
        `사전 점검 실패: ${c} expected=${expected} got=${got} err=${r.error} hits=${r.headwords?.length ?? 0}`,
      );
    }
    process.stderr.write(`점검 OK ${c} → ${expected}\n`);
  }

  const seen = new Set();
  /** @type {object[]} */
  const rows = [];
  for (const [group, list] of Object.entries(groups)) {
    process.stderr.write(`그룹 ${group}: ${list.length}건\n`);
    for (const c of list) {
      const key = `${group}:${c}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const r = await lookup(c);
      rows.push({
        group,
        c,
        h: H.has(c),
        k: K.has(c),
        bucket: classifyHyphenLemma(c, sets),
        err: r.error ?? null,
        api: r.error ? null : apiHyphen(r, c),
        hits: r.headwords?.length ?? 0,
      });
      await sleep(150);
    }
  }

  const ok = rows.filter((row) => !row.err);
  const mism = ok.filter((row) => row.api !== row.h);

  const hitDist = {};
  for (const row of ok) {
    const k = String(row.hits);
    hitDist[k] = (hitDist[k] ?? 0) + 1;
  }

  /** @type {Record<string, object[]>} */
  const mismByGroup = {};
  for (const m of mism) {
    (mismByGroup[m.group] ??= []).push(m);
  }

  console.log(
    JSON.stringify(
      {
        runDate: new Date().toISOString().slice(0, 10),
        downloaded: DOWNLOADED,
        origin: ORIGIN,
        totals: {
          targets: rows.length,
          errors: rows.length - ok.length,
          ok: ok.length,
          mismatches: mism.length,
        },
        groupSizes: Object.fromEntries(
          Object.entries(groups).map(([g, list]) => [g, list.length]),
        ),
        hitDist,
        mismatchesByGroup: Object.fromEntries(
          Object.entries(mismByGroup).map(([g, list]) => [
            g,
            list.map((m) => ({
              c: m.c,
              api: m.api,
              h: m.h,
              bucket: m.bucket,
              hits: m.hits,
              truncatedSuspect: m.api === false && m.h && m.hits >= 10,
            })),
          ]),
        ),
      },
      null,
      2,
    ),
  );

  for (const m of mism) {
    const flag =
      m.api === false && m.h && m.hits >= 10
        ? ' [잘렸을 가능성: hits=10]'
        : '';
    process.stderr.write(
      `불일치 ${m.group} ${m.c} api=${m.api} h=${m.h} bucket=${m.bucket} hits=${m.hits}${flag}\n`,
    );
  }

  const outPath = path.join(root, 'tmp', 'compare-hyphen-api-vs-h.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(rows, null, 1)}\n`, 'utf8');
  process.stderr.write(`저장 ${outPath}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
