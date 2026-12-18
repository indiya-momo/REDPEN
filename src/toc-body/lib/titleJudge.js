/**
 * 찾은 제목과 목차 비교 — 띄어쓰기·대소문자·자간 차이 나누기, 일치·불일치 판정.
 */
import {
  stripBodyFootnoteMarks,
  titleLooseKey,
  titleNotationKey,
} from './titleNotation.js';
import {
  TOC_MISMATCH_SIMILARITY_THRESHOLD,
  normalizeCompareText,
  similarityKeyForToc,
  tocTitleSimilarity,
} from './titleCompare.js';
import {
  instancePartCore,
  partNumeralCanonical,
  partTitleCore,
} from './tocEntries.js';

/** @typedef {import('./tocBodyCheck.js').TocBodyStatus} TocBodyStatus */

/**
 * @param {string} s
 */
function hasHangul(s) {
  return /[\uAC00-\uD7A3]/.test(s);
}

/**
 * 글자는 같고 공백·줄바꿈 배치만 다른 한글 (보여 준다 ↔ 보여준다)
 * @param {string} title
 * @param {string} matchedText
 */
export function isTocHangulSpacingMismatch(title, matchedText) {
  if (!hasHangul(title) && !hasHangul(matchedText)) return false;
  if (similarityKeyForToc(title) !== similarityKeyForToc(matchedText)) {
    return false;
  }
  if (normalizeCompareText(title) === normalizeCompareText(matchedText)) {
    return false;
  }
  return !/[\r\n]/.test(matchedText);
}

/**
 * 불일치 카드 괄호 — 글자가 같고 목차에만 공백이 있으면 띄어쓰기,
 * 본문에만 공백이 있으면 붙여쓰기, 글자가 다르면 이표기.
 * @param {string} toc
 * @param {string} body
 * @returns {'띄어쓰기' | '붙여쓰기' | '이표기' | ''}
 */
export function tocBodyMismatchKind(toc, body) {
  const a = [...normalizeCompareText(toc)];
  const b = [...normalizeCompareText(body)];
  if (!a.length || !b.length || a.join('') === b.join('')) return '';
  let i = 0;
  let j = 0;
  let tocSpace = 0;
  let bodySpace = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    if (a[i] === ' ' && b[j] !== ' ') {
      tocSpace += 1;
      i += 1;
      continue;
    }
    if (b[j] === ' ' && a[i] !== ' ') {
      bodySpace += 1;
      j += 1;
      continue;
    }
    return '이표기';
  }
  while (i < a.length && a[i] === ' ') {
    tocSpace += 1;
    i += 1;
  }
  while (j < b.length && b[j] === ' ') {
    bodySpace += 1;
    j += 1;
  }
  if (i !== a.length || j !== b.length) return '이표기';
  if (tocSpace > bodySpace) return '띄어쓰기';
  if (bodySpace > tocSpace) return '붙여쓰기';
  if (tocSpace > 0) return '띄어쓰기';
  return '이표기';
}

/**
 * 자간을 넓힌 글자인가 — 낱말 대부분이 글자 하나짜리(퍼 셉 션 에 …)
 * @param {string} text
 */
export function isLetterSpaced(text) {
  const tokens = text.trim().split(/\s+/u).filter((t) => /[\p{L}\p{N}]/u.test(t));
  if (tokens.length < 3) return false;
  const single = tokens.filter((t) => [...t].length === 1).length;
  return single >= tokens.length * 0.7;
}

/**
 * 대문자·소문자만 다른 첫 어절 — 「통일 권장」 표시용
 * @param {string} title
 * @param {string} matchedText
 * @returns {{ toc: string, body: string } | null}
 */
export function findCaseDifference(title, matchedText) {
  const a = titleNotationKey(title).split(' ');
  const b = titleNotationKey(matchedText).split(' ');
  if (a.length !== b.length) return null;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i] && a[i].toLowerCase() === b[i].toLowerCase()) {
      return { toc: a[i], body: b[i] };
    }
  }
  return null;
}

/**
 * @param {string} title
 * @param {import('../../lib/ruleEngine.js').MatchInstance[]} instances
 * @returns {TocBodyStatus}
 */
export function classifyTocTitle(title, instances) {
  if (!instances.length) return 'missing';
  const wantStrict = normalizeCompareText(title);
  const wantKey = similarityKeyForToc(title);

  if (
    instances.some(
      (i) => normalizeCompareText(i.matchedText) === wantStrict,
    )
  ) {
    return 'match';
  }

  // 본문 제목에 붙은 각주 번호(「산책1) 기록」「기록²」「기록*」) → 일치
  if (
    instances.some(
      (i) =>
        normalizeCompareText(stripBodyFootnoteMarks(i.matchedText)) ===
        wantStrict,
    )
  ) {
    return 'match';
  }

  const partCanon = partNumeralCanonical(title);
  if (
    partCanon &&
    instances.some((i) => {
      const got = partNumeralCanonical(i.matchedText);
      return got !== '' && titleNotationKey(got) === titleNotationKey(partCanon);
    })
  ) {
    return 'match';
  }

  const wantPartCore = partTitleCore(title);
  if (
    wantPartCore &&
    instances.some((i) => {
      const got = instancePartCore(i.matchedText);
      return (
        got !== '' && titleNotationKey(got) === titleNotationKey(wantPartCore)
      );
    })
  ) {
    return 'match';
  }

  // 기호·로마 숫자 표기만 다름 → 일단 일치 (책 전체 일관성은 runTocBodyCheck에서 판단)
  const wantNotation = titleNotationKey(title);
  if (
    instances.some((i) => titleNotationKey(i.matchedText) === wantNotation)
  ) {
    return 'match';
  }

  // 자간을 넓힌 제목(퍼 셉 션 의  정 체) — 글자 사이 한 칸은 편집 효과 → 일치
  if (
    instances.some(
      (i) =>
        isLetterSpaced(i.matchedText) &&
        titleLooseKey(i.matchedText).toLowerCase() ===
          titleLooseKey(title).toLowerCase(),
    )
  ) {
    return 'match';
  }

  // 대문자·소문자만 다름 → 일치 (통일 권장은 runTocBodyCheck에서 표시)
  if (
    instances.some(
      (i) =>
        titleNotationKey(i.matchedText).toLowerCase() ===
        wantNotation.toLowerCase(),
    )
  ) {
    return 'match';
  }

  // PDF 줄나눔·음절 추출(공백만 다름) → 일치
  if (
    instances.some((i) => {
      if (similarityKeyForToc(i.matchedText) !== wantKey) return false;
      return /[\r\n]/.test(i.matchedText);
    })
  ) {
    return 'match';
  }

  // 띄어쓰기만 다른 한글 → 불일치
  if (
    instances.some((i) =>
      isTocHangulSpacingMismatch(title, i.matchedText),
    )
  ) {
    return 'mismatch';
  }

  let best = 0;
  for (const inst of instances) {
    best = Math.max(best, tocTitleSimilarity(title, inst.matchedText));
  }
  if (best >= TOC_MISMATCH_SIMILARITY_THRESHOLD) return 'mismatch';
  // 후보는 잡혔으나 유사도만 낮을 때 — 누락 대신 불일치로 표시(위치 확인 가능)
  if (instances.length) return 'mismatch';
  return 'missing';
}
