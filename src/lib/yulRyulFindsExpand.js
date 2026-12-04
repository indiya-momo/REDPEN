/**
 * B0 「율·률」 finds 전개 — 표준국어대사전 등재어의 틀린 꼴.
 * 제11항: 모음·ㄴ 받침 뒤는 율, 그 밖은 률. 색인 표제어를 뒤집어 오기를 만든다.
 * @see scripts/expand-yul-ryul-finds.mjs
 */

import { sortVariantsLongestFirst } from './spellingFindReplaces.js';

export const YUL_RYUL_DISPLAY_LABEL = '율·률';

/** 시트 finds 시드. 배포 문서에는 이 세 개만 예시로 싣는다. */
export const YUL_RYUL_SEED_FINDS = Object.freeze(['성장율', '취업율', '합격율']);

/** 받침 규칙과 어긋나지만 등재된 말. 소스·find 모두 넣지 않는다. */
export const YUL_RYUL_SKIP_EXCEPTIONS = Object.freeze(['붓율', '오직율']);

/** 뜻풀이 「→」 오기. 원본에서 빼고, 바른 표제어 쪽에서 틀린 꼴을 만든다. */
export const YUL_RYUL_SKIP_ARROW_SOURCES = Object.freeze([
  '필율',
  '십이률',
  '전률',
  '타률',
  '기준률',
]);

const SKIP_EXCEPTIONS = new Set(YUL_RYUL_SKIP_EXCEPTIONS);
const SKIP_ARROW_SOURCES = new Set(YUL_RYUL_SKIP_ARROW_SOURCES);

/** @param {string} s */
export function hangulOnlyYulRyul(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[^\uAC00-\uD7A3]/gu, '');
}

/** @param {string} lemma */
export function wrongYulRyulForm(lemma) {
  const word = hangulOnlyYulRyul(lemma);
  if (word.endsWith('율')) return `${word.slice(0, -1)}률`;
  if (word.endsWith('률')) return `${word.slice(0, -1)}율`;
  return null;
}

/** @param {unknown} row */
export function isYulRyulSpellingRow(row) {
  return String(row?.displayLabel ?? '').trim() === YUL_RYUL_DISPLAY_LABEL;
}

/**
 * @param {string} lemma
 */
function isTwoOrMoreYulRyul(lemma) {
  if ([...lemma].length < 2) return false;
  return lemma.endsWith('율') || lemma.endsWith('률');
}

/**
 * @param {{ index?: Record<string, unknown> } | null | undefined} posIndexData
 * @param {{ arrowKeys?: Iterable<string> }} [opts]
 */
export function collectYulRyulSourceLemmas(posIndexData, opts = {}) {
  const extraArrow = new Set(
    [...(opts.arrowKeys ?? [])].map((k) => hangulOnlyYulRyul(k)).filter(Boolean),
  );
  /** @type {string[]} */
  const sources = [];
  /** @type {string[]} */
  const skippedArrow = [];
  /** @type {string[]} */
  const skippedException = [];
  const seen = new Set();
  const raw =
    posIndexData?.index && typeof posIndexData.index === 'object'
      ? posIndexData.index
      : {};
  for (const key of Object.keys(raw)) {
    const lemma = hangulOnlyYulRyul(key);
    if (!lemma || seen.has(lemma) || !isTwoOrMoreYulRyul(lemma)) continue;
    seen.add(lemma);
    if (SKIP_EXCEPTIONS.has(lemma)) {
      skippedException.push(lemma);
      continue;
    }
    if (SKIP_ARROW_SOURCES.has(lemma) || extraArrow.has(lemma)) {
      skippedArrow.push(lemma);
      continue;
    }
    sources.push(lemma);
  }
  sources.sort((a, b) => a.localeCompare(b, 'ko'));
  skippedArrow.sort((a, b) => a.localeCompare(b, 'ko'));
  skippedException.sort((a, b) => a.localeCompare(b, 'ko'));
  return { sources, skippedArrow, skippedException };
}

/**
 * @param {{ index?: Record<string, unknown> } | null | undefined} posIndexData
 * @param {{ arrowKeys?: Iterable<string> }} [opts]
 * @returns {{
 *   pairs: { find: string, replace: string }[],
 *   sources: string[],
 *   skippedArrow: string[],
 *   skippedException: string[],
 *   skippedCollision: { find: string, replace: string }[],
 * }}
 */
export function buildYulRyulFindPairs(posIndexData, opts = {}) {
  const { sources, skippedArrow, skippedException } =
    collectYulRyulSourceLemmas(posIndexData, opts);
  const sourceSet = new Set(sources);
  /** @type {{ find: string, replace: string }[]} */
  const pairs = [];
  /** @type {{ find: string, replace: string }[]} */
  const skippedCollision = [];
  for (const lemma of sources) {
    const find = wrongYulRyulForm(lemma);
    if (!find || find === lemma) continue;
    if (sourceSet.has(find)) {
      skippedCollision.push({ find, replace: lemma });
      continue;
    }
    pairs.push({ find, replace: lemma });
  }
  return { pairs, sources, skippedArrow, skippedException, skippedCollision };
}

/**
 * @param {Record<string, unknown>} row
 * @param {{ find: string, replace: string }[]} pairs
 */
export function applyYulRyulFindsToRow(row, pairs) {
  const primaryFind = String(row.find ?? '').trim();
  const primaryReplace = String(row.replace ?? '').trim();
  /** @type {string[]} */
  const finds = [];
  /** @type {Record<string, string>} */
  const findReplaces = {};
  const seen = new Set();

  /** @param {string} find @param {string} replace */
  const add = (find, replace) => {
    const f = hangulOnlyYulRyul(find);
    const r = hangulOnlyYulRyul(replace);
    if (!f || seen.has(f)) return;
    seen.add(f);
    finds.push(f);
    if (f === primaryFind) return;
    if (r && r !== f) findReplaces[f] = r;
  };

  add(primaryFind, primaryReplace);
  const rest = sortVariantsLongestFirst(
    pairs.map((p) => p.find).filter((f) => hangulOnlyYulRyul(f) !== primaryFind),
  );
  const byFind = new Map(pairs.map((p) => [p.find, p.replace]));
  for (const find of rest) add(find, byFind.get(find) ?? '');

  return {
    ...row,
    finds,
    ...(Object.keys(findReplaces).length ? { findReplaces } : {}),
  };
}
