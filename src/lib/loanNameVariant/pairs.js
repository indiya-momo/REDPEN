/**
 * ⑤ 외래어 이름 표기 통일 — 후보 짝 찾기 (순수 함수).
 *
 * 조건(사용자 결정 2026-12-17):
 * - Kiwi 명사(NNG·NNP), 한글 2음절 이상
 * - 짝 둘 다 표준국어대사전 색인에 없음. 단, 한쪽만 표제어이고 그쪽이 덜 쓴 표기이며
 *   많이 쓴 쪽의 1/3 이하로 쓰였으면 짝으로 본다(2026-12-17 보완: 수잔 9/수전 2.
 *   엘리 23/켈리 17, 데이비드 2/데이비스 1 같은 다른 인물은 뺀다)
 * - 짝 둘 다 고유명사(NNP)로 한 번 이상 분석됨 — 외래어 이름에 한정
 *   (재우기/재우거, 사만다(NNG)/아만다 같은 오탐을 뺀다)
 * - 음절 수 같음, 자모 80% 이상 같음(자모 편집 거리 기준)
 * 많이 쓴 쪽을 통일 표기로 권한다(같으면 가나다순 앞쪽).
 */

export const LOAN_NAME_VARIANT_MIN_SIMILARITY = 0.8;
/** 한쪽이 사전 표제어일 때: 표제어 쪽 횟수 × 3 ≤ 다른 쪽 횟수여야 짝으로 본다. */
export const LOAN_NAME_VARIANT_DICT_MINOR_RATIO = 3;

/** @param {string} s */
export function toJamo(s) {
  return [...String(s ?? '').normalize('NFD')];
}

/**
 * @param {string[]} a
 * @param {string[]} b
 */
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * 자모 단위 비슷한 정도(0~1).
 * @param {string} a
 * @param {string} b
 */
export function jamoSimilarity(a, b) {
  const ja = toJamo(a);
  const jb = toJamo(b);
  const len = Math.max(ja.length, jb.length);
  if (!len) return 0;
  return 1 - editDistance(ja, jb) / len;
}

/**
 * @typedef {{ count: number, tags: Set<string> }} NounStat
 * @typedef {{
 *   major: string,
 *   minor: string,
 *   majorCount: number,
 *   minorCount: number,
 *   similarity: number,
 * }} LoanNameVariantPair
 */

/**
 * @param {Map<string, NounStat>} nouns
 * @param {{ isDictWord: (word: string) => boolean, minSimilarity?: number }} opts
 * @returns {LoanNameVariantPair[]}
 */
export function findLoanNameVariantPairs(nouns, opts) {
  const minSimilarity = opts.minSimilarity ?? LOAN_NAME_VARIANT_MIN_SIMILARITY;
  /** @type {Map<number, string[]>} */
  const byLength = new Map();
  for (const word of nouns.keys()) {
    if (!/^[가-힣]{2,}$/.test(word)) continue;
    const list = byLength.get(word.length) ?? [];
    list.push(word);
    byLength.set(word.length, list);
  }

  /** @type {LoanNameVariantPair[]} */
  const pairs = [];
  /** @type {Map<string, boolean>} */
  const dictCache = new Map();
  const isDict = (/** @type {string} */ w) => {
    if (!dictCache.has(w)) dictCache.set(w, Boolean(opts.isDictWord(w)));
    return /** @type {boolean} */ (dictCache.get(w));
  };
  for (const words of byLength.values()) {
    words.sort((x, y) => x.localeCompare(y, 'ko'));
    for (let i = 0; i < words.length; i += 1) {
      for (let j = i + 1; j < words.length; j += 1) {
        const a = words[i];
        const b = words[j];
        const sa = /** @type {NounStat} */ (nouns.get(a));
        const sb = /** @type {NounStat} */ (nouns.get(b));
        if (!sa.tags.has('NNP') || !sb.tags.has('NNP')) continue;
        const da = isDict(a);
        const db = isDict(b);
        if (da && db) continue;
        if (da || db) {
          const dictCount = da ? sa.count : sb.count;
          const otherCount = da ? sb.count : sa.count;
          if (dictCount * LOAN_NAME_VARIANT_DICT_MINOR_RATIO > otherCount) continue;
        }
        const similarity = jamoSimilarity(a, b);
        if (similarity < minSimilarity) continue;
        const aFirst = sa.count >= sb.count;
        pairs.push({
          major: aFirst ? a : b,
          minor: aFirst ? b : a,
          majorCount: aFirst ? sa.count : sb.count,
          minorCount: aFirst ? sb.count : sa.count,
          similarity,
        });
      }
    }
  }
  pairs.sort(
    (x, y) =>
      y.majorCount + y.minorCount - (x.majorCount + x.minorCount) ||
      x.major.localeCompare(y.major, 'ko'),
  );
  return pairs;
}
