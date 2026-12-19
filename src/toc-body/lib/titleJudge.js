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
import { chapterLabelPrefix, sameLabel } from './chapterRanges.js';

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

/**
 * 하시라 불일치 이유 — 목차 제목과 실제 면주가 어디서 다른지 한 문장으로.
 * 「(이표기)」 같은 괄호 표시만으로는 무엇이 다른지 알기 어려워 카드에 함께 쓴다.
 * @param {string} toc 목차 제목
 * @param {string} hashira 실제 면주 글(띄어쓰기 살아 있는 shown)
 * @returns {string}
 */
export function hashiraMismatchReason(toc, hashira) {
  const a = normalizeCompareText(toc);
  const b = normalizeCompareText(hashira);
  if (!a || !b || a === b) return '';
  if (a.replace(/\s+/g, '') === b.replace(/\s+/g, '')) {
    return '띄어쓰기만 다릅니다.';
  }
  const la = chapterLabelPrefix(a);
  const lb = chapterLabelPrefix(b);
  if (la && lb && !sameLabel(la, lb)) {
    return `장 구분이 다릅니다 — 목차는 「${la}」, 하시라에는 「${lb}」입니다.`;
  }
  // 앞에서부터·뒤에서부터 같은 글자는 빼고 다른 부분만 남긴다
  let i = 0;
  const min = Math.min(a.length, b.length);
  while (i < min && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < min - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  const removed = a.slice(i, a.length - j).trim();
  const added = b.slice(i, b.length - j).trim();
  const before = a.slice(Math.max(0, i - 4), i).replace(/^\s+/, '');
  const after = a.slice(a.length - j, a.length - j + 4);
  const around = (x) => `${before}${x}${after}`.trim();
  if (removed && added) {
    if (removed.length <= 2 || added.length <= 2) {
      return `목차 「${around(removed)}」와 하시라 「${around(added)}」가 다릅니다.`;
    }
    return `목차는 「${removed}」, 하시라는 「${added}」로 다릅니다.`;
  }
  if (removed) {
    const nextWord = a.slice(i + removed.length).trimStart().split(/\s+/)[0] ?? '';
    const where =
      removed.length <= 2 && nextWord
        ? ` (목차 「${removed}${nextWord}」)`
        : ` (목차 「${removed}」)`;
    return `하시라에 「${removed}」가 빠져 있습니다${where}.`;
  }
  if (added) {
    const nextWord = b.slice(i + added.length).trimStart().split(/\s+/)[0] ?? '';
    const where =
      added.length <= 2 && nextWord
        ? ` (하시라 「${added}${nextWord}」)`
        : ` (하시라 「${added}」)`;
    return `하시라에 「${added}」가 더 있습니다${where}.`;
  }
  return `목차 「${a}」와 하시라 「${b}」가 다릅니다.`;
}
