/**
 * 제목 글자 비교 — 비교용 정규화, 비슷한 정도(편집 거리).
 */

/**
 * @param {string} s
 */
export function normalizeCompareText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** 본문과 90% 이상 비슷하지만 완전 일치가 아니면 불일치 */
export const TOC_MISMATCH_SIMILARITY_THRESHOLD = 0.9;

/**
 * 유사도 비교용(로마 숫자 Ⅰ/I는 그대로, 공백·마침표만 제거)
 * @param {string} s
 */
export function similarityKeyForToc(s) {
  return normalizeCompareText(s)
    // 가운뎃점은 글꼴·조판에 따라 ·ㆍ・• 로 다르게 추출된다 — 모두 같은 표시로 본다
    .replace(/[ㆍ・•]/g, '·')
    .replace(/[.…··\u2024-\u2027]/g, '')
    .replace(/\s+/g, '');
}

/**
 * @param {string} a
 * @param {string} b
 */
export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  /** @type {number[]} */
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    /** @type {number[]} */
    const curr = [i + 1];
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      curr[j + 1] = Math.min(
        curr[j] + 1,
        prev[j + 1] + 1,
        prev[j] + cost,
      );
    }
    prev = curr;
  }
  return prev[b.length];
}

/**
 * @param {string} title
 * @param {string} matchedText
 */
export function tocTitleSimilarity(title, matchedText) {
  const a = similarityKeyForToc(title);
  const b = similarityKeyForToc(matchedText);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshteinDistance(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}
