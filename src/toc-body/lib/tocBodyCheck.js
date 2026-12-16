import { escapeRegex } from '../../lib/compoundPatternCommon.js';
import {
  collectTitleLineCandidates,
  extractPdfHeadingLines,
} from './pdfHeadingExtract.js';
import { locateTocTitle } from './locateTocTitle.js';
import {
  buildPrintPageIndex,
  formatPrintStamp,
  getPrintStamp,
  printPageAtX,
  stampCoversPrint,
  stampTouchesPrintSet,
} from './printPageIndex.js';
import { buildFolioPrintIndex } from './folioIndex.js';
import { isStandaloneTitleAt } from './titleLine.js';
import {
  TITLE_SYMBOL_CLASS,
  findNotationOutliers,
  titleLooseKey,
  titleNotationKey,
} from './titleNotation.js';

/** @typedef {import('./pdfHeadingExtract.js').PdfHeadingLine} PdfHeadingLine */

/** 목차 제목 — 단어(어절) 사이: 공백·줄바꿈 1칸 이상 */
const TOC_TITLE_FLEX_SPACE = String.raw`(?:[ \t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]+|[\r\n])+`;

/** 같은 어절 안 음절 사이: 붙어 있거나(PDF 한 덩어리) 줄바꿈으로 쪼개진 경우 모두 */
const TOC_SYLLABLE_GAP = String.raw`(?:[ \t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]|[\r\n])*`;

/** @typedef {'match' | 'missing' | 'mismatch' | 'outline-extra'} TocBodyStatus */

/** @typedef {import('../../lib/ruleEngine.js').GroupedResult & {
 *   patternKind: 'toc-body',
 *   tocStatus: TocBodyStatus,
 *   tocLineIndex: number,
 *   outlineHint?: PdfHeadingLine | null,
 *   tocMismatchReason?: 'body-mention-only' | 'page-differs' | 'notation-inconsistent',
 *   tocNotationLabel?: string,
 *   tocAdvice?: 'case' | 'prefix',
 *   tocPageBasis?: 'folio' | 'setting',
 *   tocPageBasisDiffers?: boolean,
 *   tocAdviceDetail?: { toc: string, body: string },
 *   tocListedPage?: number | null,
 *   tocFoundPrintLabel?: string,
 * }} TocBodyGroup */

const TOC_STATUS_ORDER = /** @type {const} */ ({
  match: 0,
  missing: 1,
  mismatch: 2,
  'outline-extra': 3,
});

export const TOC_STATUS_LABELS = {
  match: '일치',
  missing: '누락',
  mismatch: '불일치 예상',
  'outline-extra': 'PDF 제목만',
};

const OUTLINE_MATCH_THRESHOLD = 0.88;
const OUTLINE_HINT_THRESHOLD = 0.72;

/** 목차 조판용 세로선(│｜┃|) — 본문에는 없음 */
const TOC_BAR_SPLIT = /[│｜┃|]/;
const TOC_BAR_REPLACE = /[│｜┃|]/g;

const TOC_PAGE_NUM = String.raw`[0-9０-９]{1,4}`;

/** 이 말 바로 뒤 숫자는 쪽 번호가 아니라 제목의 일부 (Chapter 10, PART 2, 제 3 장) */
const TOC_NUMBER_LABEL_BEFORE = /(?:^|[\s(（])(?:PART|CHAPTER|CHAPER|제)\s*$/iu;

/**
 * @param {string} before 숫자 앞 글자
 */
function isTitleNumberLabel(before) {
  return TOC_NUMBER_LABEL_BEFORE.test(before);
}

/**
 * @param {string} digits
 * @returns {number | null}
 */
export function parseTocPageDigits(digits) {
  const normalized = String(digits).replace(
    /[０-９]/g,
    (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  const n = Number.parseInt(normalized, 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return n;
}

/**
 * 목차 줄·조각 끝 쪽수 (아라비아·전각)
 * @param {string} segment
 * @returns {number | null}
 */
export function parseTrailingTocPage(segment) {
  const t = String(segment ?? '').trim();
  if (!t) return null;
  const leader = t.match(
    new RegExp(`[.…··\\u2024-\\u2027]+\\s*(${TOC_PAGE_NUM})\\s*$`),
  );
  if (leader) return parseTocPageDigits(leader[1]);
  const spaced = t.match(new RegExp(`\\s+(${TOC_PAGE_NUM})\\s*$`));
  if (spaced && !isTitleNumberLabel(t.slice(0, spaced.index))) {
    return parseTocPageDigits(spaced[1]);
  }
  return null;
}

/**
 * @param {string} segment
 */
function stripTrailingTocPage(segment) {
  let t = segment;
  t = t.replace(
    new RegExp(`[.…··\\u2024-\\u2027]+\\s*${TOC_PAGE_NUM}\\s*$`),
    '',
  );
  t = t.replace(/[.…··\u2024-\u2027]+\s*$/u, '');
  const spaced = t.match(new RegExp(`\\s+${TOC_PAGE_NUM}\\s*$`));
  if (spaced && !isTitleNumberLabel(t.slice(0, spaced.index))) {
    t = t.slice(0, spaced.index);
  }
  return t;
}

/**
 * 목차 한 조각(페이지 번호·│ 제거) — 본문 검색용 문자열
 * @param {string} segment
 */
export function normalizeTocLine(segment) {
  let t = String(segment ?? '').trim();
  if (!t) return '';
  t = t.replace(TOC_BAR_REPLACE, ' ');
  t = stripTrailingTocPage(t);
  return t.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} rawSegment
 */
function rawSegmentHasTrailingPage(rawSegment) {
  return parseTrailingTocPage(rawSegment) !== null;
}

/** @typedef {{ title: string, tocPage: number | null, titleAlts?: string[] }} TocBodyEntry
 *  titleAlts — 줄바꿈을 이을 때 띄어 쓴 후보 (본문과 맞는 쪽을 고른다) */

/**
 * 한 줄에 항목이 둘 이상 — `만들기  26 경제는  29` 처럼 숫자 앞이 두 칸 이상 띄어졌을 때만 나눈다.
 * 제목 속 숫자(`Chapter 10 돌아온 불황 경제학`)는 제목의 일부로 둔다.
 * @param {string} line
 * @returns {TocBodyEntry[]}
 */
function expandPlainTocLineEntries(line) {
  const normalized = line.replace(TOC_BAR_REPLACE, ' ').trim();
  if (!normalized) return [];

  /** @type {TocBodyEntry[]} */
  const out = [];
  let rest = normalized;
  while (rest) {
    const splitRe = new RegExp(
      `(?:[ \\u00A0]{2,}|[\\t\\u3000])(${TOC_PAGE_NUM})\\s+(?=\\S)`,
      'gu',
    );
    let split = null;
    let m;
    while ((m = splitRe.exec(rest)) !== null) {
      const left = rest.slice(0, m.index);
      if (left.trim() && !isTitleNumberLabel(left)) {
        split = { left, digits: m[1], right: rest.slice(m.index + m[0].length) };
        break;
      }
    }
    if (!split) {
      const title = normalizeTocLine(rest);
      if (title) out.push({ title, tocPage: parseTrailingTocPage(rest) });
      break;
    }
    const title = split.left.replace(/\s+/g, ' ').trim();
    if (title) out.push({ title, tocPage: parseTocPageDigits(split.digits) });
    rest = split.right.trim();
  }
  return out;
}

/**
 * @param {string} line
 * @returns {TocBodyEntry[]}
 */
function expandBarTocLineEntries(line) {
  const rawParts = line.split(TOC_BAR_SPLIT);
  /** @type {TocBodyEntry[]} */
  const out = [];
  for (const part of rawParts) {
    const title = normalizeTocLine(part);
    if (title) out.push({ title, tocPage: parseTrailingTocPage(part) });
  }

  const onlyLastHasPage =
    rawParts.length > 1 &&
    rawParts.slice(0, -1).every((p) => !rawSegmentHasTrailingPage(p)) &&
    rawSegmentHasTrailingPage(rawParts[rawParts.length - 1]);

  if (onlyLastHasPage) {
    const merged = normalizeTocLine(line.replace(TOC_BAR_REPLACE, ' '));
    const mergedPage = parseTrailingTocPage(rawParts[rawParts.length - 1] ?? line);
    if (merged && !out.some((e) => e.title === merged)) {
      out.push({ title: merged, tocPage: mergedPage });
    }
  }

  return out;
}

/**
 * │·공백 목차 한 줄 → 검사 항목
 * - `제목1 26│제목2 29` / `만들기  26 경제는  29`(공백만) 모두 지원
 * @param {string} raw
 * @returns {TocBodyEntry[]}
 */
export function expandTocRawLineEntries(raw) {
  const line = String(raw ?? '').trim();
  if (!line) return [];
  if (TOC_BAR_SPLIT.test(line)) return expandBarTocLineEntries(line);
  return expandPlainTocLineEntries(line);
}

/**
 * @param {string} raw
 * @returns {string[]}
 */
export function expandTocRawLine(raw) {
  return expandTocRawLineEntries(raw).map((e) => e.title);
}

/**
 * @param {string} line
 */
function isTocLineContinuation(line) {
  const t = line.trim();
  if (!t) return false;
  if (/^(PART|CHAPTER)\s/i.test(t)) return false;
  if (/^다!/.test(t)) return true;
  return false;
}

/**
 * @param {string} text
 * @returns {string[]}
 */
export function preprocessTocTextLines(text) {
  const rawLines = String(text ?? '').split(/\r?\n/);
  /** @type {string[]} */
  const merged = [];
  for (const line of rawLines) {
    const t = line.trim();
    if (!t) continue;
    if (merged.length > 0 && isTocLineContinuation(t)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${t}`;
    } else {
      merged.push(t);
    }
  }
  return merged;
}

/** 장 제목 줄 — 원래 쪽 번호가 없으므로 줄 이어 붙이기 대상이 아니다 */
const TOC_HEADING_LINE_RE = /^\s*(?:PART|CHAPTER|CHAPER|제\s*\d+\s*[장부])\b/iu;

/** 줄 맨 앞 쪽 번호(`92┃…`, `107`) — 앞 줄 마지막 항목의 쪽 번호 */
const TOC_LEADING_PAGE_RE = new RegExp(`^\\s*(${TOC_PAGE_NUM})\\s*(?:[│｜┃|]|$)`, 'u');

/**
 * 목차 TXT → 항목.
 * 줄바꿈으로 끊긴 항목은 자동으로 이어 붙인다.
 * - 앞 줄 마지막 항목에 쪽 번호가 없고, 다음 줄이 숫자로 시작하면 → 그 숫자가 앞 항목 쪽 번호
 * - 아니면 앞 항목과 다음 줄 첫 항목을 잇는다. 붙여 쓴 것을 제목으로, 띄어 쓴 것은 후보(`titleAlts`)로 둔다.
 * - 장 제목 줄(PART·CHAPTER·제○장)은 잇지 않는다.
 * @param {string} text
 * @returns {TocBodyEntry[]}
 */
export function parseTocBodyEntries(text) {
  const lines = preprocessTocTextLines(text);
  /** @type {TocBodyEntry[]} */
  const entries = [];
  const seen = new Set();
  /** @param {TocBodyEntry} entry */
  const push = (entry) => {
    if (!entry.title || seen.has(entry.title)) return;
    seen.add(entry.title);
    entries.push(entry);
  };

  /** @type {TocBodyEntry | null} 줄 끝에서 끊겨 다음 줄을 기다리는 항목 */
  let pending = null;
  for (const raw of lines) {
    const heading = TOC_HEADING_LINE_RE.test(raw);
    let line = raw;
    if (pending && !heading) {
      const lead = line.match(TOC_LEADING_PAGE_RE);
      if (lead) {
        push({ ...pending, tocPage: parseTocPageDigits(lead[1]) });
        pending = null;
        line = line.slice(lead[0].length);
      }
    }
    const lineEntries = line.trim() ? expandTocRawLineEntries(line) : [];
    if (pending && !heading && lineEntries.length) {
      const first = lineEntries[0];
      lineEntries[0] = {
        title: `${pending.title}${first.title}`,
        tocPage: first.tocPage,
        titleAlts: [`${pending.title} ${first.title}`],
      };
      pending = null;
    }
    if (pending) {
      push(pending);
      pending = null;
    }
    const last = lineEntries[lineEntries.length - 1];
    if (
      !heading &&
      last &&
      last.tocPage == null &&
      (TOC_BAR_SPLIT.test(line) || lineEntries.length > 1)
    ) {
      pending = lineEntries.pop() ?? null;
    }
    lineEntries.forEach(push);
  }
  if (pending) push(pending);
  return entries;
}

/**
 * @param {string} text
 * @returns {string[]}
 */
export function parseTocBodyText(text) {
  return parseTocBodyEntries(text).map((e) => e.title);
}

/**
 * @param {string} s
 */
function normalizeCompareText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** @type {Record<string, string>} */
const UNICODE_ROMAN_TO_ASCII = {
  'Ⅰ': 'I',
  'Ⅱ': 'II',
  'Ⅲ': 'III',
  'Ⅳ': 'IV',
  'Ⅴ': 'V',
  'Ⅵ': 'VI',
  'Ⅶ': 'VII',
  'Ⅷ': 'VIII',
  'Ⅸ': 'IX',
  'Ⅹ': 'X',
  'Ⅺ': 'XI',
  'Ⅻ': 'XII',
  'Ⅼ': 'L',
  'Ⅽ': 'C',
  'Ⅾ': 'D',
  'Ⅿ': 'M',
};

/**
 * @param {string} s
 */
function romanToAsciiDigits(s) {
  return [...s].map((c) => UNICODE_ROMAN_TO_ASCII[c] ?? c).join('');
}

/** 본문과 90% 이상 비슷하지만 완전 일치가 아니면 불일치 */
export const TOC_MISMATCH_SIMILARITY_THRESHOLD = 0.9;

/**
 * 유사도 비교용(로마 숫자 Ⅰ/I는 그대로, 공백·마침표만 제거)
 * @param {string} s
 */
function similarityKeyForToc(s) {
  return normalizeCompareText(s)
    .replace(/[.…··\u2024-\u2027]/g, '')
    .replace(/\s+/g, '');
}

/**
 * @param {string} a
 * @param {string} b
 */
function levenshteinDistance(a, b) {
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

/**
 * @param {string} title
 * @param {import('./ruleEngine.js').MatchInstance[]} instances
 * @returns {import('./ruleEngine.js').MatchInstance | null}
 */
function pickTocInstance(title, instances, status) {
  if (!instances.length || status === 'missing') return null;
  const want = normalizeCompareText(title);
  if (status === 'match') {
    return (
      instances.find((i) => normalizeCompareText(i.matchedText) === want) ??
      instances[0]
    );
  }
  let best = instances[0];
  let bestScore = -1;
  for (const inst of instances) {
    const score = tocTitleSimilarity(title, inst.matchedText);
    if (score > bestScore) {
      bestScore = score;
      best = inst;
    }
  }
  return best;
}

/**
 * @param {string} word
 */
function isHangulWord(word) {
  const chars = [...word];
  return (
    chars.length > 1 &&
    chars.every((c) => c >= '\uAC00' && c <= '\uD7A3')
  );
}

/**
 * PART Ⅰ. ↔ PART I (본문) 등
 * @param {string} token
 */
function buildLatinTokenPattern(token) {
  const punctMatch = token.match(/^(.+?)([.)])$/);
  const core = punctMatch ? punctMatch[1] : token;
  const punct = punctMatch ? punctMatch[2] : '';
  const punctPat = punct ? `\\${punct}?` : '';

  if (/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫⅬⅭⅮⅯ]+$/u.test(core)) {
    const unicode = escapeRegex(core);
    const ascii = escapeRegex(romanToAsciiDigits(core));
    /** @type {string[]} */
    const alts = [unicode, ascii];
    if (core === 'Ⅰ') alts.push('1');
    return `(?:${alts.join('|')})${punctPat}`;
  }

  if (/^[IVXLCDM]+$/i.test(core)) {
    const ascii = escapeRegex(core.toUpperCase());
    const unicodeForm = Object.entries(UNICODE_ROMAN_TO_ASCII).find(
      ([, a]) => a === ascii,
    )?.[0];
    const alts = unicodeForm
      ? [ascii, escapeRegex(unicodeForm)]
      : [ascii];
    if (core.toUpperCase() === 'I') alts.push('1');
    return `(?:${alts.join('|')})${punctPat}`;
  }

  if (punctMatch) {
    return `${escapeRegex(core)}${punctPat}`;
  }

  // 「5단계로」처럼 한글이 섞인 낱말 — 자간 넓힌 PDF(5 단 계 로)도 찾기
  if (/[가-힣]/u.test(token)) {
    return `${buildHangulSyllablePattern(token)}\\.?`;
  }

  return `${escapeRegex(token)}\\.?`;
}

/**
 * PDF 추출 시 음절·줄이 쪼개져도 찾기 (감 / 수 / 의 / 글)
 * @param {string} word
 */
function buildHangulSyllablePattern(word) {
  return [...word].map((c) => escapeRegex(c)).join(TOC_SYLLABLE_GAP);
}

/**
 * PDF에 `경제 왕국`처럼 띄어 쓴 경우 — 목차 `경제왕국`도 찾기
 * @param {string} word
 */
function buildHangulWordPattern(word) {
  const syllable = buildHangulSyllablePattern(word);
  if (word.length < 4) return syllable;
  const headLen = Math.min(2, word.length - 2);
  const head = word.slice(0, headLen);
  const tail = word.slice(headLen);
  const split = `${buildHangulSyllablePattern(head)}${TOC_TITLE_FLEX_SPACE}${buildHangulSyllablePattern(tail)}`;
  return `(?:${syllable}|${split})`;
}

function buildWordPattern(word) {
  if (isHangulWord(word)) {
    return buildHangulWordPattern(word);
  }
  return buildLatinTokenPattern(word);
}

/** 목차·본문 제목 — 한글 어절 사이 조사·구둣점(분위기와 경제, 분위기·경제 등) */
const TOC_HANGUL_PART_BRIDGE =
  String.raw`(?:[와과]\s*|[·•・/]\s*|[,，]\s*)`;

/** 어절 사이 — 띄어쓰기·줄바꿈 또는 제목 기호(콜론 등) 1개 이상 */
const TOC_SPACE_OR_SYMBOL = String.raw`(?:[ \t   -   　​﻿\r\n]|${TITLE_SYMBOL_CLASS})`;

/** 제목 기호 — 있어도 되고 없어도 됨 */
const TOC_SYMBOL_OPTIONAL = `${TITLE_SYMBOL_CLASS}*`;

/**
 * 한글 어절 사이는 공백 없어도 검색 (띄어쓰기 불일치 검출용)
 * @param {string} left
 * @param {string} right
 */
function buildTitlePartGap(left, right) {
  if (isHangulWord(left) && isHangulWord(right)) {
    return `(?:${TOC_SPACE_OR_SYMBOL}+|${TOC_HANGUL_PART_BRIDGE})?`;
  }
  return `${TOC_SPACE_OR_SYMBOL}+`;
}

const TOC_SYMBOL_EDGE_RE = new RegExp(
  `^(${TITLE_SYMBOL_CLASS}*)(.*?)(${TITLE_SYMBOL_CLASS}*)$`,
  'u',
);

/**
 * 목차 제목 → 본문 검색식.
 * 어절 앞뒤 기호는 떼어 「있어도 없어도 되는 표시」로, 기호만 있는 어절(「·」「=」)은 어절 사이 간격으로 본다.
 * @param {string} title
 */
function buildTitleSearchRegex(title) {
  const trimmed = title.trim();
  const edges = trimmed.match(TOC_SYMBOL_EDGE_RE);
  const cores = trimmed
    .split(/\s+/)
    .map((token) => token.match(TOC_SYMBOL_EDGE_RE)?.[2] ?? token)
    .filter(Boolean);
  if (!cores.length) return null;
  const patterns = cores.map((p) => buildWordPattern(p));
  // 제목 맨 앞·맨 끝 기호는 목차에도 있을 때만 (본문 문장부호·말줄임까지 끌어오지 않게)
  let body = (edges?.[1] ? TOC_SYMBOL_OPTIONAL : '') + patterns[0];
  for (let i = 1; i < patterns.length; i++) {
    body += buildTitlePartGap(cores[i - 1], cores[i]) + patterns[i];
  }
  // 끝 기호 — 자간 넓힌 본문(할 까 ?)처럼 기호 앞 한 칸도 허용
  body += edges?.[3] ? `(?: ?${TITLE_SYMBOL_CLASS})*` : '';
  return new RegExp(body, 'giu');
}

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {RegExp} re
 * @param {number} [maxCount]
 */
function findTitleInstances(pages, re, maxCount = 1) {
  /** @type {import('./ruleEngine.js').MatchInstance[]} */
  const instances = [];
  const limit = Math.max(1, maxCount);
  for (const page of pages) {
    const text = page.text;
    const regex = new RegExp(re.source, re.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (!match[0]) {
        regex.lastIndex += 1;
        continue;
      }
      instances.push({
        find: `toc-body:${match[0]}`,
        replace: match[0],
        matchedText: match[0],
        suggestedText: match[0],
        pageNum: page.pageNum,
        index: match.index,
      });
      if (instances.length >= limit) return instances;
    }
  }
  return instances;
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {RegExp} re
 * @param {PdfHeadingLine[]} headingLines
 * @param {number} [maxCount]
 */
function findTitleInstancesOnHeadings(pages, re, headingLines, maxCount = 1) {
  const pageSet = new Set(pages.map((p) => p.pageNum));
  /** @type {import('./ruleEngine.js').MatchInstance[]} */
  const instances = [];
  const limit = Math.max(1, maxCount);
  for (const line of headingLines) {
    if (!pageSet.has(line.pageNum)) continue;
    const regex = new RegExp(re.source, re.flags);
    let match;
    while ((match = regex.exec(line.text)) !== null) {
      if (!match[0]) {
        regex.lastIndex += 1;
        continue;
      }
      instances.push({
        find: `toc-body:${match[0]}`,
        replace: match[0],
        matchedText: match[0],
        suggestedText: match[0],
        pageNum: line.pageNum,
        index: line.startIndex + match.index,
      });
      if (instances.length >= limit) return instances;
    }
  }
  return instances;
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {RegExp} re
 * @param {string} title
 * @param {PdfHeadingLine[]} headingLines
 * @param {'exact-title-line' | 'title-line'} [only] 제목 줄만(본문 속 언급 버림), exact는 글자까지 목차와 같은 것만
 * @returns {import('./ruleEngine.js').MatchInstance[]}
 */
function findFirstValidTitleOnPages(
  pages,
  re,
  title,
  headingLines,
  only = undefined,
) {
  if (!pages.length) return [];

  const pageSet = new Set(pages.map((p) => p.pageNum));
  const headingsOnPages = headingLines.filter((h) => pageSet.has(h.pageNum));

  /** @type {import('./ruleEngine.js').MatchInstance[]} */
  const ordered = [];
  const seen = new Set();

  const pushUnique = (list) => {
    for (const inst of list) {
      const key = `${inst.pageNum}:${inst.index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ordered.push(inst);
    }
  };

  if (headingsOnPages.length) {
    pushUnique(
      findTitleInstancesOnHeadings(pages, re, headingsOnPages, 12),
    );
  }

  for (const row of collectTitleLineCandidates(pages, re)) {
    pushUnique([row.inst]);
  }

  pushUnique(findTitleInstances(pages, re, 8));

  // 제목만 있는 줄을 본문 속 언급보다 먼저 고른다
  /** @type {import('./ruleEngine.js').MatchInstance | null} */
  let firstValid = null;
  for (const inst of ordered) {
    const cls = classifyTocTitle(title, [inst]);
    if (cls === 'missing') continue;
    if (only === 'exact-title-line' && cls !== 'match') continue;
    const page = pages.find((p) => p.pageNum === inst.pageNum);
    if (page && isStandaloneTitleAt(page, inst.index, inst.matchedText)) {
      return [inst];
    }
    firstValid ??= inst;
  }
  if (only) return [];
  return firstValid ? [firstValid] : [];
}

/**
 * @param {string} title
 * @param {TocBodyStatus} status
 * @param {import('./ruleEngine.js').MatchInstance[]} found
 * @param {import('./pdfService.js').PageData[]} searchPages
 * @returns {{ status: TocBodyStatus, tocMismatchReason?: 'body-mention-only' }}
 */
export function resolveTocTitleStatus(title, status, found, searchPages) {
  if (status !== 'match' || !found.length) {
    return { status };
  }
  const inst = found[0];
  const page = searchPages.find((p) => p.pageNum === inst.pageNum);
  if (
    !page?.itemRefs?.length ||
    isStandaloneTitleAt(page, inst.index, inst.matchedText)
  ) {
    return { status };
  }
  return { status: 'mismatch', tocMismatchReason: 'body-mention-only' };
}

/**
 * @param {string} title
 * @param {PdfHeadingLine[]} headings
 * @param {Set<string>} usedIds
 */
function findBestOutlineMatch(title, headings, usedIds) {
  let best = null;
  let bestScore = 0;
  for (const h of headings) {
    if (usedIds.has(h.id)) continue;
    const score = tocTitleSimilarity(title, h.text);
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  if (!best || bestScore < OUTLINE_MATCH_THRESHOLD) return null;
  return best;
}

/**
 * @param {TocBodyEntry[]} tocEntries
 * @param {PdfHeadingLine[]} headings
 */
export function diffTocWithPdfOutline(tocEntries, headings) {
  const used = new Set();
  /** @type {Map<string, PdfHeadingLine>} */
  const hints = new Map();

  for (const entry of tocEntries) {
    const paired = findBestOutlineMatch(entry.title, headings, used);
    if (paired) {
      used.add(paired.id);
      continue;
    }
    let hint = null;
    let hintScore = 0;
    for (const h of headings) {
      const score = tocTitleSimilarity(entry.title, h.text);
      if (score > hintScore) {
        hintScore = score;
        hint = h;
      }
    }
    if (hint && hintScore >= OUTLINE_HINT_THRESHOLD) {
      hints.set(entry.title, hint);
    }
  }

  const outlineOnly = headings.filter((h) => !used.has(h.id));
  return { hints, outlineOnly };
}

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
 * @param {import('./ruleEngine.js').MatchInstance[]} instances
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
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseTocBodyStartPage(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number.parseInt(String(value).trim(), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return n;
}

/** @param {string} token */
function parseTocPageToken(token) {
  const t = token.trim().replace(/(?:쪽|P\.?)\s*$/iu, '');
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

const TOC_PAGE_RANGE_SEP = /[-–—~\u2010-\u2015\uFF0D～]+/;

/**
 * PDF 목차가 인쇄된 페이지(검색 제외). "18", "18-22", "17, 18, 19", "18~22쪽"
 * @param {unknown} value
 * @returns {Set<number>}
 */
export function parseTocBodyExcludePages(value) {
  /** @type {Set<number>} */
  const pages = new Set();
  if (value === null || value === undefined || value === '') return pages;
  const raw = String(value).trim();
  if (!raw) return pages;

  for (const part of raw.split(/[,，、]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(
      new RegExp(`^(\\d+)\\s*${TOC_PAGE_RANGE_SEP.source}\\s*(\\d+)`),
    );
    if (range) {
      const a = parseTocPageToken(range[1]);
      const b = parseTocPageToken(range[2]);
      if (a != null && b != null) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let p = lo; p <= hi; p++) pages.add(p);
      }
      continue;
    }
    const n = parseTocPageToken(trimmed);
    if (n != null) pages.add(n);
  }
  return pages;
}

/**
 * 검색 대상 장 고르기 — 쪽 대장 기준.
 * - 본문 시작 쪽(인쇄 쪽) 앞의 장은 뺀다.
 * - 목차판(인쇄 쪽 목록)이 하나라도 실린 장은 뺀다. (목차 줄 자체가 제목으로 잡히지 않게)
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {number | null | undefined} startPage 본문 시작 인쇄 쪽
 * @param {unknown} excludePages 목차판 인쇄 쪽 ("18-23")
 * @param {import('./printPageIndex.js').PrintPageIndex} index 쪽 대장
 */
export function filterPagesForTocBodyCheck(pages, startPage, excludePages, index) {
  const excludePrint = parseTocBodyExcludePages(excludePages);
  const from = parseTocBodyStartPage(startPage);
  return pages.filter((p) => {
    const stamp = getPrintStamp(index, p.pageNum);
    if (from != null && stamp.printEnd < from) return false;
    if (excludePrint.size && stampTouchesPrintSet(stamp, excludePrint)) {
      return false;
    }
    return true;
  });
}

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null | undefined} [bodyStartPage] 본문 시작 인쇄 쪽
 * @param {unknown} [excludePdfTocPages] 목차판 인쇄 쪽(검색 제외)
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 *   파일 쪽 → 인쇄 쪽 글자(`"24-25"`). 없으면 파일 쪽 = 인쇄 쪽.
 * @returns {TocBodyGroup[]}
 */
export function runTocBodyCheck(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
) {
  const entries = parseTocBodyEntries(tocBodyText);
  if (!entries.length) return [];

  // 쪽 대장 — 지면에 인쇄된 쪽 번호가 1순위, 못 읽으면 「쪽 맞추기」 설정
  const settingIndex = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  const folio = buildFolioPrintIndex(pages);
  const index = folio?.index ?? settingIndex;
  /** @type {'folio' | 'setting'} */
  const tocPageBasis = folio ? 'folio' : 'setting';
  const tocPageBasisDiffers = Boolean(
    folio &&
      filePageToPrintLabel &&
      pages.some((p) => {
        const f = getPrintStamp(folio.index, p.pageNum);
        const s = getPrintStamp(settingIndex, p.pageNum);
        return !stampCoversPrint(s, f.printStart) || !stampCoversPrint(s, f.printEnd);
      }),
  );

  /**
   * 찾은 제목이 실린 정확한 인쇄 쪽 — 펼침면이면 제목이 놓인 쪽(왼쪽·오른쪽)
   * @param {import('./ruleEngine.js').MatchInstance} inst
   */
  const exactPrintPage = (inst) => {
    const stamp = getPrintStamp(index, inst.pageNum);
    if (stamp.printStart === stamp.printEnd) return stamp.printStart;
    const page = pages.find((p) => p.pageNum === inst.pageNum);
    const ref = page?.itemRefs?.find((r) => r.start <= inst.index && inst.index < r.end);
    const x = ref ? page?.items?.[ref.itemIndex]?.transform?.[4] : undefined;
    return x == null ? null : printPageAtX(stamp, x);
  };
  const searchPages = filterPagesForTocBodyCheck(
    pages,
    bodyStartPage,
    excludePdfTocPages,
    index,
  );

  const headingLines = extractPdfHeadingLines(searchPages);
  const { hints } = diffTocWithPdfOutline(entries, headingLines);

  /** @type {TocBodyGroup[]} */
  const groups = [];

  /**
   * 제목 후보 하나를 찾아 판정
   * @param {string} title
   * @param {number | null} tocPage
   */
  const evaluate = (title, tocPage) => {
    const re = buildTitleSearchRegex(title);
    if (!re) return null;
    const { found, onListedPage } = locateTocTitle(
      searchPages,
      index,
      tocPage,
      [
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'exact-title-line'),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'title-line'),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines),
      ],
    );
    const rawStatus = classifyTocTitle(title, found);
    const resolved = resolveTocTitleStatus(title, rawStatus, found, searchPages);
    /** @type {TocBodyStatus} */
    let status = resolved.status;
    /** @type {TocBodyGroup['tocMismatchReason']} */
    let tocMismatchReason = resolved.tocMismatchReason;
    // 후보 고르기는 제목 글자만으로 (쪽수는 아래에서 따로 따진다)
    const score =
      status === 'match' ? 3 : status === 'mismatch' && !tocMismatchReason ? 2
        : status === 'mismatch' ? 1 : 0;
    /** @type {string | undefined} */
    let tocFoundPrintLabel;
    if (status === 'match' && tocPage != null) {
      const exact = exactPrintPage(found[0]);
      // 펼침면 — 같은 장이라도 반대쪽 면에 있으면 쪽수 다름
      if (onListedPage === false || (exact != null && exact !== Math.floor(tocPage))) {
        status = 'mismatch';
        tocMismatchReason = 'page-differs';
        tocFoundPrintLabel =
          exact != null
            ? String(exact)
            : formatPrintStamp(getPrintStamp(index, found[0].pageNum));
      }
    }
    return { title, found, status, tocMismatchReason, tocFoundPrintLabel, score };
  };

  entries.forEach(({ title: tocTitle, tocPage, titleAlts = [] }, tocLineIndex) => {
    // 줄바꿈을 이은 항목은 붙여 쓴 것·띄어 쓴 것 중 본문과 맞는 쪽을 고른다
    let best = null;
    for (const candidate of [tocTitle, ...titleAlts]) {
      const r = evaluate(candidate, tocPage);
      if (r && (!best || r.score > best.score)) best = r;
    }
    if (!best) return;
    // 통째로 못 찾으면 맨 앞 낱말(「대담」 같은 머리말)을 떼고 다시 — 찾으면 일치 + 수정 권고
    /** @type {string | null} */
    let droppedPrefix = null;
    const words = tocTitle.trim().split(/\s+/);
    if (best.status === 'missing' && words.length >= 2) {
      const r = evaluate(words.slice(1).join(' '), tocPage);
      if (r && (r.status === 'match' || r.tocMismatchReason === 'page-differs')) {
        best = { ...r, title: tocTitle };
        droppedPrefix = words[0];
      }
    }
    const { title, found, status, tocMismatchReason, tocFoundPrintLabel } = best;

    const chosen =
      status === 'missing' ? null : pickTocInstance(title, found, status);
    const instances = chosen ? [chosen] : [];
    const outlineHint =
      status === 'missing' ? hints.get(tocTitle) ?? null : null;
    const caseAdvice =
      status === 'match' && chosen && !droppedPrefix
        ? findCaseDifference(title, chosen.matchedText)
        : null;

    groups.push({
      find: `toc-body:${tocLineIndex}:${title}`,
      replace: title,
      label: title,
      category: 'consistency',
      patternKind: 'toc-body',
      tocStatus: status,
      tocLineIndex,
      groupDisplayLabel: TOC_STATUS_LABELS[status],
      instances,
      outlineHint,
      tocMismatchReason,
      tocListedPage: tocPage ?? null,
      tocFoundPrintLabel,
      tocPageBasis,
      tocPageBasisDiffers,
      tocAdvice: droppedPrefix ? 'prefix' : caseAdvice ? 'case' : undefined,
      tocAdviceDetail: droppedPrefix
        ? { toc: droppedPrefix, body: '' }
        : caseAdvice ?? undefined,
    });
  });

  // 기호·로마 숫자 표기 — 책 한 권 안에서 섞여 있으면 소수 쪽만 불일치 예상
  for (const [group, kind] of findNotationOutliers(groups)) {
    group.tocStatus = 'mismatch';
    group.groupDisplayLabel = TOC_STATUS_LABELS.mismatch;
    group.tocMismatchReason = 'notation-inconsistent';
    group.tocNotationLabel = kind.label;
  }

  return groups.sort((a, b) => {
    const sa = TOC_STATUS_ORDER[a.tocStatus] ?? 9;
    const sb = TOC_STATUS_ORDER[b.tocStatus] ?? 9;
    if (sa !== sb) return sa - sb;
    return a.tocLineIndex - b.tocLineIndex;
  });
}

/**
 * @param {string} tocBodyText
 */
export function hasTocBodyEntries(tocBodyText) {
  return parseTocBodyText(tocBodyText).length > 0;
}
