/** @param {string} s */
export function normalizeSpaces(s) {
  return s.replace(/\s+/g, ' ').trim();
}

/** @param {string} ch */
/**
 * 받침 있는 한글 음절인지. 「이예요」는 받침 뒤(개월이예요)만 잡고 아이예요는 둔다.
 * @param {string} ch
 */
export function isBatchimSyllable(ch) {
  const code = String(ch ?? '').charCodeAt(0);
  if (!(code >= 0xac00 && code <= 0xd7a3)) return false;
  return (code - 0xac00) % 28 !== 0;
}

export function isHangulOrWordChar(ch) {
  if (!ch) return false;
  return /[\p{L}\p{N}]/u.test(ch);
}

const SPACE_NOT_BREAK = /[ \t\u00A0\u3000]/;
const HANGUL_SYLLABLE = /[\uAC00-\uD7A3]/;

/**
 * 줄바꿈으로 나뉜 같은 어절이면 앞 글자부터 이어 붙인다(joinPrevLineChar/joinPrevLineWord일 때만).
 * 앞줄 잇기는 한글 어절일 때만 한다(로마자·숫자 어절 제외).
 * 같은 줄에서 한글·영숫자가 앞에 있으면 중간 조각이라 null.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {{ joinPrevLineChar?: boolean, joinPrevLineWord?: boolean, preserveBreakAsSpace?: boolean }} [options]
 * @returns {{ start: number, end: number, joined: string } | null}
 */
export function resolveEojeolMatch(text, start, end, options = {}) {
  if (start < 0 || end < start) return null;
  let s = start;
  if (s > 0 && isHangulOrWordChar(text[s - 1])) return null;
  if (
    (options.joinPrevLineChar || options.joinPrevLineWord) &&
    s > 0 &&
    /\s/.test(text[s - 1])
  ) {
    let i = s - 1;
    while (i >= 0 && /\s/.test(text[i])) i -= 1;
    // 숫자·영문 줄이 끼어 있으면 잇지 않는다(해\n12\n보자).
    const gap = text.slice(i + 1, s);
    if (/[0-9A-Za-z]/u.test(gap) && !/[\uAC00-\uD7A3]/u.test(gap)) {
      // keep s
    } else if (i >= 0 && HANGUL_SYLLABLE.test(text[i])) {
      const skipped = text.slice(i + 1, s);
      const matchSlice = text.slice(s, end);
      // 줄바꿈만 + 한 어절 조각이면 잇는다. 「줄\n물 속」처럼 띄어 쓴 다음 어절은 잇지 않음.
      if (
        !SPACE_NOT_BREAK.test(skipped) &&
        !SPACE_NOT_BREAK.test(matchSlice)
      ) {
        let j = i;
        while (j >= 0 && HANGUL_SYLLABLE.test(text[j])) j -= 1;
        if (options.joinPrevLineWord || i - j === 1) s = j + 1;
      }
    }
  }
  const breakReplacement = options.preserveBreakAsSpace ? ' ' : '';
  const joined = text.slice(s, end).replace(/[\n\r]+/g, breakReplacement);
  if (!joined) return null;
  return { start: s, end, joined };
}

/**
 * 어절 첫머리인가. 앞이 한글·영숫자면 중간 조각.
 * 줄바꿈만 있고 그 앞이 한글이면 같은 어절이 넘어온 것으로 보고 이어 붙인다.
 * @param {string} text
 * @param {number} index
 */
export function isMatchAtEojeolStart(text, index) {
  const end = Math.min(index + 1, String(text ?? '').length);
  return resolveEojeolMatch(text, index, end) != null;
}

/**
 * @param {string} input — 쉼표·줄바꿈 구분
 * @returns {string[]}
 */
export function parseCommaList(input) {
  if (!input?.trim()) return [];
  return input
    .split(/[,，\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

import { shouldSkipAuxiliaryVerbMatch } from './auxiliaryVerbMatchFilters.js';
import { isSpellingKiwiBoundaryEnabled } from './featureFlags.js';
import { shouldSkipMatchByKiwiBoundary } from './kiwiMorph/boundaryGate.js';
import { isKiwiReady } from './kiwiMorph/runtime.js';

/**
 * @param {string} matched
 * @param {string} phrase
 * @param {string} [sourceText]
 * @param {number} [matchIndex]
 * @param {string[] | undefined} [cautionStems]
 */
/** 따옴표·대시 등 앞뒤 기호만 벗긴 비교용 */
function stripEdgePunct(s) {
  return String(s ?? '')
    .replace(/^[\s"'‘’“”「」『』\[\((…·\-–—]+/u, '')
    .replace(/[\s"'‘’“”「」『』\])\]…·\-–—]+$/u, '');
}

/**
 * 사⏎이의 — 줄바꿈만 끼고 앞 한글을 이어 except(사 이의)와 맞는지.
 * @param {string} sourceText
 * @param {number} matchIndex
 * @param {string} matchedRaw
 */
function softWrapJoinedExceptSurface(sourceText, matchIndex, matchedRaw) {
  if (!sourceText || matchIndex == null || matchIndex <= 0) return '';
  let i = matchIndex - 1;
  while (i >= 0 && /[\n\r]/.test(sourceText[i])) i -= 1;
  const gap = sourceText.slice(i + 1, matchIndex);
  if (!/^[\n\r]+$/.test(gap)) return '';
  if (i < 0 || !HANGUL_SYLLABLE.test(sourceText[i])) return '';
  let j = i;
  while (j >= 0 && HANGUL_SYLLABLE.test(sourceText[j])) j -= 1;
  const prev = sourceText.slice(j + 1, i + 1);
  return normalizeSpaces(`${prev} ${matchedRaw}`);
}

function isExcludedByPhrase(
  matchedRaw,
  matched,
  phrase,
  sourceText,
  matchIndex,
  cautionStems,
) {
  const normPhrase = normalizeSpaces(phrase);
  if (!normPhrase) return false;

  if (matched === normPhrase) return true;
  if (stripEdgePunct(matched) === normPhrase) return true;
  if (!sourceText || matchIndex == null) return false;

  const fromMatch = normalizeSpaces(
    sourceText.slice(matchIndex, matchIndex + phrase.length),
  );
  if (fromMatch === normPhrase) return true;
  if (stripEdgePunct(fromMatch) === normPhrase) return true;

  const softJoined = softWrapJoinedExceptSurface(
    sourceText,
    matchIndex,
    matchedRaw,
  );
  if (softJoined && softJoined === normPhrase) return true;

  if (!cautionStems?.length) return false;

  const orderedStems = [...cautionStems].sort((a, b) => b.length - a.length);
  for (const stem of orderedStems) {
    const normStem = normalizeSpaces(stem);
    const matchedCore = stripEdgePunct(matched);
    if (
      !normStem ||
      (!matched.endsWith(normStem) && !matchedCore.endsWith(normStem))
    ) {
      continue;
    }

    const stemStart = matchIndex + matchedRaw.length - stem.length;
    const continuation = normalizeSpaces(sourceText.slice(stemStart));
    if (continuation === normPhrase || continuation.startsWith(normPhrase)) {
      return true;
    }
    if (
      stripEdgePunct(continuation) === normPhrase ||
      stripEdgePunct(continuation).startsWith(normPhrase)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * 일관성(붙임·띄움) 등 제외 조건
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {RegExpExecArray} match
 * @param {string} [sourceText] — except가 어간 뒤 이어짐(바라보다 등)일 때 필요
 */
export function shouldSkipMatch(rule, match, sourceText) {
  if (shouldSkipAuxiliaryVerbMatch(rule, match)) return true;

  const prefix = match[1] ?? '';
  const matchedRaw = match[0] ?? '';
  const matched = normalizeSpaces(matchedRaw);

  if (rule.requirePrevBatchim && sourceText != null && match.index != null) {
    const findAt = matchedRaw.indexOf(String(rule.find ?? ''));
    const at = match.index + Math.max(0, findAt);
    if (!isBatchimSyllable(sourceText.charAt(at - 1))) return true;
  }

  if (
    rule.excludeWords?.length &&
    sourceText != null &&
    match.index != null &&
    isInsideExcludedWord(sourceText, match.index, matchedRaw.length, rule.excludeWords)
  ) {
    return true;
  }

  if (rule.excludePrefixes?.length) {
    const normalizedPrefixes = rule.excludePrefixes.map(normalizeSpaces);
    if (normalizedPrefixes.includes(normalizeSpaces(prefix))) {
      return true;
    }
  }

  if (rule.excludePhrases?.length) {
    const matchIndex = match.index ?? 0;
    for (const phrase of rule.excludePhrases) {
      if (
        isExcludedByPhrase(
          matchedRaw,
          matched,
          phrase,
          sourceText,
          matchIndex,
          rule.cautionStems,
        )
      ) {
        return true;
      }
    }
  }

  if (
    isSpellingKiwiBoundaryEnabled() &&
    isKiwiReady() &&
    sourceText != null &&
    match.index != null
  ) {
    try {
      if (shouldSkipMatchByKiwiBoundary(matchedRaw, sourceText, match.index)) {
        return true;
      }
    } catch {
      /* 현행 유지 */
    }
  }

  return false;
}

/**
 * 매칭 글자가 「제외어」 안에 통째로 들어 있는지. 예: 「루즈」 ⊂ 「크루즈」.
 * @param {string} text
 * @param {number} matchIndex
 * @param {number} matchLength
 * @param {string[]} words
 */
export function isInsideExcludedWord(text, matchIndex, matchLength, words) {
  const end = matchIndex + matchLength;
  for (const word of words) {
    if (!word) continue;
    let start = text.indexOf(word, Math.max(0, matchIndex - word.length + 1));
    while (start !== -1 && start <= matchIndex) {
      // 찾은 말을 다 덮거나, 찾은 말이 낱말 안에서 시작하면(피곤+했 안의 「곤했」) 뺀다.
      if (start + word.length >= end) return true;
      if (start < matchIndex && start + word.length > matchIndex) return true;
      start = text.indexOf(word, start + 1);
    }
  }
  return false;
}

/**
 * @param {string} matchedText
 * @param {string[] | undefined} globalExcludePhrases
 */
export function isGloballyExcluded(matchedText, globalExcludePhrases) {
  if (!globalExcludePhrases?.length) return false;
  const matched = normalizeSpaces(matchedText);
  return globalExcludePhrases.some(
    (p) => matched === normalizeSpaces(p),
  );
}
