/**
 * 붙임표 기본형 집합 H vs 띄움 필수 키 집합 K 대조.
 *
 * 사용:
 *   node scripts/compare-hyphen-vs-lemmas.mjs "<verbs.tsv 경로>"
 */
import fs from 'node:fs';
import {
  parseVerbsTsv,
  collectSpaceRequiredLemmas,
  cleanLemma,
} from './lib/stdict-verb-forms-core.mjs';

const tsvPath = process.argv[2];
if (!tsvPath) {
  console.error('사용법: node scripts/compare-hyphen-vs-lemmas.mjs "<verbs.tsv 경로>"');
  process.exit(1);
}

const SAMPLE = 30;
const parsed = parseVerbsTsv(fs.readFileSync(tsvPath, 'utf8'));
const { lemmaForms, droppedByLemma } = collectSpaceRequiredLemmas(parsed.formSides);

const H = new Set();
for (const { word } of parsed.rows) {
  if (!word.includes('-')) continue;
  const lemma = cleanLemma(word);
  if (lemma) H.add(lemma);
}
const K = new Set(lemmaForms.keys());

const buckets = {
  noForms: [],
  onlyShort: [],
  mixedHomograph: [],
  mixedOtherOnly: [],
  shortAndMixed: [],
};

for (const lemma of H) {
  if (K.has(lemma)) continue;
  const d = droppedByLemma.get(lemma);
  if (!d) {
    buckets.noForms.push(lemma);
    continue;
  }
  const hasShort = d.short.size > 0;
  const hasMixed = d.mixedHomograph.size + d.mixedOther.size > 0;
  if (hasShort && hasMixed) buckets.shortAndMixed.push(lemma);
  else if (hasShort) buckets.onlyShort.push(lemma);
  else if (d.mixedHomograph.size > 0) buckets.mixedHomograph.push(lemma);
  else buckets.mixedOtherOnly.push(lemma);
}

const sortKo = (arr) => arr.sort((a, b) => a.localeCompare(b, 'ko'));
for (const key of Object.keys(buckets)) sortKo(buckets[key]);

const kMinusH = [...K].filter((l) => !H.has(l)).sort((a, b) => a.localeCompare(b, 'ko'));
const hSorted = [...H].sort((a, b) => a.localeCompare(b, 'ko'));
const hJsonBytes = Buffer.byteLength(JSON.stringify(hSorted), 'utf8');

const sample = (arr) => arr.slice(0, SAMPLE);

console.log(
  JSON.stringify(
    {
      H: H.size,
      K: K.size,
      H_minus_K:
        buckets.noForms.length +
        buckets.onlyShort.length +
        buckets.mixedHomograph.length +
        buckets.mixedOtherOnly.length +
        buckets.shortAndMixed.length,
      K_minus_H: kMinusH.length,
      H_json_bytes_sorted_array: hJsonBytes,
      buckets: {
        noForms: buckets.noForms.length,
        onlyShort: buckets.onlyShort.length,
        mixedHomograph: buckets.mixedHomograph.length,
        mixedOtherOnly: buckets.mixedOtherOnly.length,
        shortAndMixed: buckets.shortAndMixed.length,
      },
      samples: {
        noForms: sample(buckets.noForms),
        onlyShort: sample(buckets.onlyShort),
        mixedHomograph: sample(buckets.mixedHomograph),
        mixedOtherOnly: sample(buckets.mixedOtherOnly),
        shortAndMixed: sample(buckets.shortAndMixed),
        kMinusH: sample(kMinusH),
      },
    },
    null,
    2,
  ),
);
