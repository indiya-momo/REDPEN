import { escapeRegex } from '../../lib/compoundPatternCommon.js';
import { shouldInsertSpaceBetweenPdfItems } from '../../lib/pdfPageText.js';
import {
  collectTitleLineCandidates,
  extractPdfHeadingLines,
  getTextItemFontSize,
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
import { buildLineChains, isStandaloneTitleAt } from './titleLine.js';
import {
  TITLE_SYMBOL_CLASS,
  findNotationOutliers,
  isContentSymbolRun,
  stripBodyFootnoteMarks,
  titleLooseKey,
  titleNotationKey,
} from './titleNotation.js';

export { stripBodyFootnoteMarks };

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
 *   tocAdvice?: 'case' | 'prefix' | 'suffix' | 'extra',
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
/** 목차·본문 제목이 이 비율 이상 같으면 누락이 아니라 불일치 예상 */
export const TOC_NEAR_TITLE_SIMILARITY = 0.6;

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
    new RegExp(`[.…··•・∙\\u2024-\\u2027]+\\s*(${TOC_PAGE_NUM})\\s*$`),
  );
  if (leader) return parseTocPageDigits(leader[1]);
  const splitDigits = t.match(/(\d{1,4}(?:[ \u00A0]+\d{1,4}){1,3})\s*$/);
  if (
    splitDigits &&
    !isTitleNumberLabel(t.slice(0, splitDigits.index))
  ) {
    const n = parseTocPageDigits(splitDigits[1].replace(/\s+/g, ''));
    if (n != null) return n;
  }
  const spaced = t.match(new RegExp(`\\s+(${TOC_PAGE_NUM})\\s*$`));
  if (spaced && !isTitleNumberLabel(t.slice(0, spaced.index))) {
    return parseTocPageDigits(spaced[1]);
  }
  const glued = t.match(new RegExp(`([^\\d\\s])(${TOC_PAGE_NUM})\\s*$`, 'u'));
  if (glued) {
    const before = t.slice(0, glued.index + glued[1].length);
    if (!isTitleNumberLabel(before)) return parseTocPageDigits(glued[2]);
  }
  return null;
}

/**
 * @param {string} segment
 */
function stripTrailingTocPage(segment) {
  let t = segment;
  t = t.replace(
    new RegExp(`[.…··•・∙\\u2024-\\u2027]+\\s*${TOC_PAGE_NUM}\\s*$`),
    '',
  );
  t = t.replace(/[.…··•・∙\u2024-\u2027]+\s*$/u, '');
  const splitDigits = t.match(/(\d{1,4}(?:[ \u00A0]+\d{1,4}){1,3})\s*$/);
  if (
    splitDigits &&
    !isTitleNumberLabel(t.slice(0, splitDigits.index))
  ) {
    t = t.slice(0, splitDigits.index);
  } else {
    const spaced = t.match(new RegExp(`\\s+${TOC_PAGE_NUM}\\s*$`));
    if (spaced && !isTitleNumberLabel(t.slice(0, spaced.index))) {
      t = t.slice(0, spaced.index);
    } else {
      const glued = t.match(new RegExp(`([^\\d\\s])(${TOC_PAGE_NUM})\\s*$`, 'u'));
      if (glued && !isTitleNumberLabel(t.slice(0, glued.index + glued[1].length))) {
        t = t.slice(0, glued.index + glued[1].length);
      }
    }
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

/** @typedef {{ title: string, tocPage: number | null, titleAlts?: string[], tocLeadMarker?: string }} TocBodyEntry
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
  /** @type {string[]} */
  const rawParts = [];
  for (const part of line.split(TOC_BAR_SPLIT)) {
    const prev = rawParts[rawParts.length - 1];
    // 앞 조각이 「부록 1」「2부」 같은 번호 이름표뿐이면 뒤 제목과 한 항목
    if (prev != null && isTocSectionLabelTitle(prev) && part.trim()) {
      rawParts[rawParts.length - 1] = `${prev.trim()} ${part.trim()}`;
    } else {
      rawParts.push(part);
    }
  }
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

/** 목차 이름표 앞부분 — 1부·1장·part 1·chapter1·입문편 등 */
const TOC_SECTION_LABEL_LEAD_RE =
  /^(?:(?:부록|APPENDIX)\s*[0-9０-９A-ZⅠ-ⅫIVXLCDM]{1,4}|(?:PART|CHAPTER|CHAPER)\s*[0-9０-９A-ZⅠ-ⅫIVXLCDM]{1,4}|(?:제\s*)?[0-9０-９Ⅰ-ⅫIVXLCDM]{1,4}\s*[장부편절권]|[가-힣]{1,6}(?:편|장))\.?/iu;

/** 추천사·프롤로그·에필로그·주·참고한 책 — 2부와 같은 이름표 */
const TOC_NAMED_SECTION_LABEL_RE =
  /^(?:추천사|프롤로그|에필로그|주|참고한\s*책)$/iu;
const TOC_NAMED_SECTION_LABEL_LEAD_RE =
  /^(?:추천사|프롤로그|에필로그|주|참고한\s*책)(?=\s|$)/iu;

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
 * @param {string} line
 */
function stripTrailingRunningHeader(line) {
  const m = String(line ?? '').match(
    /^(.*?)([A-Za-z](?:\s+[A-Za-z]{1,4}){3,})\s*$/u,
  );
  if (!m) return String(line ?? '');
  const tokens = m[2].trim().split(/\s+/);
  const singles = tokens.filter((tok) => tok.length === 1).length;
  if (singles < tokens.length * 0.5) return String(line ?? '');
  const compact = tokens.join('');
  if (!/^[A-Za-z]{5,24}$/.test(compact)) return String(line ?? '');
  return m[1].trimEnd();
}

/**
 * @param {string} text
 * @returns {string[]}
 */
export function preprocessTocTextLines(text, options = {}) {
  const joinAcrossLines = options.joinAcrossLines !== false;
  const rawLines = String(text ?? '')
    .replace(/(\d)\s*(?=(?:Chapter|CHAPTER|CHAPER|PART)\b)/gi, '$1\n')
    .split(/\r?\n/);
  /** @type {string[]} */
  const merged = [];
  for (const line of rawLines) {
    const t = stripTrailingRunningHeader(line.trim());
    if (!t) continue;
    if (
      joinAcrossLines &&
      merged.length > 0 &&
      isTocLineContinuation(t)
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${t}`;
    } else {
      merged.push(t);
    }
  }
  return merged;
}

/**
 * @param {string} title
 */
function tocSectionLabelCompact(title) {
  return String(title ?? '')
    .replace(/\s+/g, '')
    .replace(/\.+$/g, '')
    .toLowerCase();
}

/**
 * 제목 맨 앞 이름표(1부·CHAPTER 1·입문편). 없으면 빈 문자열.
 * @param {string} title
 */
export function tocSectionLabelPrefix(title) {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  const named = t.match(TOC_NAMED_SECTION_LABEL_LEAD_RE);
  if (named) return named[0].replace(/\.+$/g, '').trim();
  const m = t.match(TOC_SECTION_LABEL_LEAD_RE);
  if (!m) return '';
  const raw = m[0].replace(/\.+$/g, '').trim();
  if (/^(?:편|장)$/u.test(raw)) return '';
  return raw;
}

/** 목차 한 줄의 「2부」「1장」「part 1」「chapter1」처럼 이름표만인 앞부분 */
export function isTocSectionLabelTitle(title) {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/g, '');
  if (!t) return false;
  if (TOC_NAMED_SECTION_LABEL_RE.test(t)) return true;
  if (ROMAN_ONLY_LINE_RE.test(t)) return true;
  const p = tocSectionLabelPrefix(t);
  if (!p) return false;
  return tocSectionLabelCompact(p) === tocSectionLabelCompact(t);
}

/**
 * 이름표 바로 뒤 제목 — 한 세트. 다음 줄이 다른 이름표(CHAPTER·1장)로 시작하면 잇지 않는다.
 * @param {string} label
 * @param {string} follow
 */
function shouldAttachTocSectionFollowTitle(label, follow) {
  if (!isTocSectionLabelTitle(label)) return false;
  const next = String(follow ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!next) return false;
  if (TOC_LISTING_LEAD_RE.test(next)) return false;
  if (isTocSectionLabelTitle(next)) return false;
  if (tocSectionLabelPrefix(next)) return false;
  return true;
}

/**
 * 둘 다 쪽이 있으면 따로 항목 (「주•480」 다음 「부록: …•497」)
 * @param {{ tocPage?: number | null }} a
 * @param {{ tocPage?: number | null }} b
 */
function bothHaveTocPage(a, b) {
  return a?.tocPage != null && b?.tocPage != null;
}

/**
 * @param {string} left
 * @param {string} right
 */
function joinSectionLabelFollowTitle(left, right) {
  const label = String(left ?? '').trim();
  const follow = String(right ?? '').trim();
  const numeral = ROMAN_ONLY_LINE_RE.test(label)
    ? label.replace(/\.$/u, '')
    : '';
  const title = numeral
    ? `PART ${numeral} ${follow}`
    : `${label} ${follow}`.replace(/\s+/g, ' ');
  return { title: title.replace(/\s+/g, ' '), titleAlts: [] };
}

/**
 * @param {string} left
 * @param {string} right
 */
function joinTocTitles(left, right) {
  if (shouldAttachTocSectionFollowTitle(left, right)) {
    return joinSectionLabelFollowTitle(left, right);
  }
  return joinWrappedTocTitle(left, right);
}

/**
 * 덧붙임 분할에서 이름표·이름표 조각만 제목으로 쓰지 않는다.
 * @param {string} head
 * @param {string} fullTitle
 */
function isTocSectionLabelHeadFragment(head, fullTitle) {
  const h = String(head ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!h) return false;
  const rest = String(fullTitle ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(h.length)
    .trim();
  if (shouldAttachTocSectionFollowTitle(h, rest)) return true;
  if (/^(?:PART|CHAPTER|CHAPER|APPENDIX|부록|제)$/i.test(h)) return true;
  const label = tocSectionLabelPrefix(fullTitle);
  if (!label) return false;
  return label === h || label.startsWith(`${h} `);
}

/** 장 제목 줄 — 원래 쪽 번호가 없으므로 줄 이어 붙이기 대상이 아니다 */
const TOC_HEADING_LINE_RE = /^\s*(?:PART|CHAPTER|CHAPER|제\s*\d+\s*[장부])\b/iu;
/** 1. 6) 같은 목차 목록 머리 */
const TOC_LISTING_LEAD_RE = /^\s*[0-9０-９]+\s*[.)]/u;
const PART_ONLY_LINE_RE = /^(PART|CHAPTER|CHAPER)$/i;
const ROMAN_ONLY_LINE_RE = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]|[IVXLCDM]{1,6})\.?$/u;

/** 줄 맨 앞 쪽 번호(`92┃…`, `107`) — 앞 줄 마지막 항목의 쪽 번호 */
const TOC_LEADING_PAGE_RE = new RegExp(`^\\s*(${TOC_PAGE_NUM})\\s*(?:[│｜┃|]|$)`, 'u');

/** 줄바꿈 이음 — 앞 어절이 끝난 말(공략한 / 광고로)이면 띄우고, 아니면 붙인다 */
const TOC_WRAP_FINISHED_TAIL = /[한로다라요까니며고음임함된할은을를던]$/;
const TOC_WRAP_PARTICLE_HEAD =
  /^(의|에|을|를|이|가|은|는|와|과|도|로|만|께|부터|까지|에서)/;
const TOC_WRAP_PARTICLE_TOK =
  /^(의|에|을|를|이|가|은|는|와|과|도|로|만|께|부터|까지|에서)$/;
/** 제목이 이 한 글자로 끝난 경우는 다음 줄과 잇지 않는다 */
const TOC_TITLE_FINAL_SYLLABLE = new Set(
  '말글것점편장법부권절책집방앞중후전등때수곳값'.split(''),
);

/**
 * @param {string} tok
 */
function hangulSyllableCount(tok) {
  return [...tok].filter((c) => c >= '\uAC00' && c <= '\uD7A3').length;
}

/**
 * @param {string} right
 */
function firstHangulToken(right) {
  const tok = String(right ?? '')
    .trim()
    .split(/\s+/)
    .shift() ?? '';
  return tok.replace(/^[^\uAC00-\uD7A3]+|[^\uAC00-\uD7A3]+$/g, '');
}

/** 이름표만 있거나 이름표로 시작하는 제목 */
export function startsWithTocSectionLabel(title) {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return false;
  if (isTocSectionLabelTitle(t)) return true;
  return Boolean(tocSectionLabelPrefix(t));
}

/**
 * ┃ 없이 한 줄에 항목 하나인 줄바꿈도 이을지.
 * 어절 한가운데(회/사가, 레스/토랑) · 조사 · 관형·부사(공략한/광고로)로 끊긴 경우만.
 * @param {string} left
 * @param {string} right
 * @param {number | null} [rightPage]
 */
function shouldJoinWrappedTocTitle(left, right, rightPage) {
  if (shouldAttachTocSectionFollowTitle(left, right)) return true;
  if (isTocSectionLabelTitle(left) || startsWithTocSectionLabel(right)) return false;
  if (isTocBoardLabelTitle(left) || isTocBoardLabelTitle(right)) return false;
  const leftTrim = left.trim();
  const rightTrim = String(right ?? '').trim();
  if (TOC_LISTING_LEAD_RE.test(rightTrim)) return false;
  const lastTok = leftTrim.split(/\s+/).pop() ?? '';
  if (!lastTok || !rightTrim) return false;
  const firstTok = rightTrim.split(/\s+/).shift() ?? '';
  const firstHangul = firstHangulToken(rightTrim);
  if (
    TOC_WRAP_PARTICLE_TOK.test(firstTok) ||
    TOC_WRAP_PARTICLE_TOK.test(firstHangul)
  ) {
    return true;
  }
  const lastCount = hangulSyllableCount(lastTok);
  const firstCount = hangulSyllableCount(firstHangul);
  if (
    !TOC_TITLE_FINAL_SYLLABLE.has(lastTok) &&
    lastCount === 1 &&
    firstCount >= 1 &&
    firstCount <= 2
  ) {
    return true;
  }
  // 미슐랭 레스 / 토랑 — 두 글자+두 글자이면서 다음 줄에 쪽수가 있을 때만.
  // 6) 목록 제목 다음에 오는 다른 장 제목은 여기 넣지 않는다.
  if (
    !TOC_LISTING_LEAD_RE.test(leftTrim) &&
    rightPage != null &&
    lastCount === 2 &&
    firstCount === 2
  ) {
    return true;
  }
  // 저자 서문 / 한국의 독자들에게 — 쪽수가 다음 줄에 없어도 잇는다
  if (/서문$/.test(lastTok)) return true;
  return /[한로]$/.test(lastTok) && lastCount >= 2;
}

/**
 * @param {string} left
 * @param {string} right
 * @returns {{ title: string, titleAlts: string[] }}
 */
function joinWrappedTocTitle(left, right) {
  const lastTokRaw = left.trim().split(/\s+/).pop() ?? '';
  const lastTok = lastTokRaw.replace(/[^\p{L}\p{N}]+$/u, '') || lastTokRaw;
  const hangulCount = hangulSyllableCount(lastTok);
  const firstCount = hangulSyllableCount(firstHangulToken(right));
  const space =
    hangulCount >= 2 &&
    !TOC_WRAP_PARTICLE_HEAD.test(right.trim()) &&
    (TOC_WRAP_FINISHED_TAIL.test(lastTok) || firstCount >= 3);
  // 제목은 붙임, 띄움은 후보. 본문과 맞는 쪽은 찾을 때 고른다.
  const glued = `${left}${right}`;
  const spaced = `${left} ${right}`;
  return space
    ? { title: spaced, titleAlts: [glued] }
    : { title: glued, titleAlts: [spaced] };
}

/**
 * 줄바꿈 이음 후보 — 붙임(공백 적은 쪽)을 먼저.
 * @param {string} title
 * @param {string[]} [titleAlts]
 */
function wrapTitleCandidates(title, titleAlts = []) {
  /** @type {string[]} */
  const out = [];
  const seen = new Set();
  for (const t of [title, ...titleAlts]) {
    const s = String(t ?? '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  out.sort(
    (a, b) => (a.match(/\s+/g) || []).length - (b.match(/\s+/g) || []).length,
  );
  return out;
}

/**
 * 본문에 나온 띄움·붙임에 더 가까운 줄바꿈 이음.
 * @param {string} title
 * @param {string} matchedText
 */
function wrapSpacingFit(title, matchedText) {
  const a = String(title ?? '')
    .replace(/[^\uAC00-\uD7A3\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const b = String(matchedText ?? '')
    .replace(/[^\uAC00-\uD7A3\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshteinDistance(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

/**
 * @param {string} title
 */
function isMultiWordTocTitle(title) {
  return String(title ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length >= 2;
}

/**
 * 다음 항목의 제목 줄(들어가며·마치며·○편) — 앞 항목 줄바꿈과 구분
 * @param {string} line
 */
function looksLikeNewTocHeading(line) {
  const t = String(line ?? '').trim();
  if (!t) return false;
  if (new RegExp(`^${TOC_PAGE_NUM}$`).test(t)) return false;
  if (parseTrailingTocPage(t) != null) return false;
  if (TOC_HEADING_LINE_RE.test(t)) return true;
  if (isTocSectionLabelTitle(t) || tocSectionLabelPrefix(t)) return true;
  if (/^(?:들어가며|마치며|차례|목차|contents)$/i.test(t)) {
    return true;
  }
  return false;
}

/**
 * @param {string[]} lines
 * @param {number} from
 */
function nextNonEmptyLine(lines, from) {
  for (let i = from; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t) return t;
  }
  return '';
}

/**
 * 쪽수 있는 항목 바로 다음, 다음 쪽수 항목 전까지 줄이 하나면 같은 항목(두 줄 목차)
 * @param {TocBodyEntry[]} entries
 */
function joinPagelessContinuation(entries, joinAcrossLines = true) {
  /** @type {TocBodyEntry[]} */
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const cur = entries[i];
    const prev = out[out.length - 1];
    const next = entries[i + 1];
    if (
      prev &&
      !bothHaveTocPage(prev, cur) &&
      shouldAttachTocSectionFollowTitle(prev.title, cur.title)
    ) {
      const joined = joinSectionLabelFollowTitle(prev.title, cur.title);
      out[out.length - 1] = {
        title: joined.title,
        tocPage: cur.tocPage ?? prev.tocPage,
        titleAlts: joined.titleAlts,
      };
      continue;
    }
    if (!joinAcrossLines) {
      out.push(cur);
      continue;
    }
    if (
      cur.tocPage == null &&
      prev?.tocPage != null &&
      !isTocBoardLabelTitle(prev.title) &&
      !isTocBoardLabelTitle(cur.title) &&
      !looksLikeNewTocHeading(cur.title)
    ) {
      if (next?.tocPage != null) {
        if (looksLikeNewTocHeading(prev.title)) {
          out.push({ ...cur, tocPage: prev.tocPage });
          continue;
        }
        if (
          TOC_LISTING_LEAD_RE.test(prev.title) &&
          !shouldJoinWrappedTocTitle(prev.title, cur.title, prev.tocPage)
        ) {
          out.push(cur);
          continue;
        }
        const joined = joinTocTitles(prev.title, cur.title);
        out[out.length - 1] = {
          title: joined.title,
          tocPage: prev.tocPage,
          titleAlts: joined.titleAlts,
        };
        continue;
      }
      if (next == null || looksLikeNewTocHeading(next.title)) {
        out.push({ ...cur, tocPage: prev.tocPage });
        continue;
      }
    }
    out.push(cur);
  }
  return out;
}

/**
 * @param {string} token
 */
function isPartNumeralToken(token) {
  const core = String(token ?? '').replace(/[.)]$/u, '');
  return /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVXLCDM]+|[0-9０-９]{1,4})$/u.test(core);
}

/**
 * PART Ⅰ 제목과 PART 제목 Ⅰ을 같은 제목으로 본다.
 * @param {string} s
 */
function partNumeralCanonical(s) {
  const text = normalizeCompareText(s);
  const m = text.match(/^(PART|CHAPTER|CHAPER)\s+(.+)$/i);
  if (!m) return '';
  const tokens = m[2].split(/\s+/).filter(Boolean);
  const idx = tokens.findIndex((tok) => isPartNumeralToken(tok));
  if (idx < 0) return '';
  const numeral = tokens[idx].replace(/[.)]$/u, '');
  const rest = tokens.filter((_, i) => i !== idx);
  return `${m[1].toUpperCase()} ${numeral} ${rest.join(' ')}`;
}

function partTitleCore(s) {
  const text = normalizeCompareText(s);
  const m = text.match(/^(PART|CHAPTER|CHAPER)\s*(.*)$/i);
  if (!m) return '';
  const rest = m[2]
    .split(/\s+/)
    .filter((tok) => tok && !isPartNumeralToken(tok))
    .join(' ');
  return `${m[1].toUpperCase()} ${rest}`.trim();
}

function partTitleNeedsNumeral(line) {
  const t = String(line ?? '').trim();
  if (PART_ONLY_LINE_RE.test(t)) return true;
  const m = t.match(/^(PART|CHAPTER|CHAPER)\s+(.+)$/i);
  if (!m) return false;
  return !m[2].split(/\s+/).some((tok) => isPartNumeralToken(tok));
}

function insertPartNumeral(line, numeral) {
  const t = String(line ?? '').trim();
  const n = String(numeral ?? '').replace(/\.$/u, '');
  if (!n) return t;
  if (PART_ONLY_LINE_RE.test(t)) return `${t} ${n}`;
  const m = t.match(/^(PART|CHAPTER|CHAPER)\s+(.+)$/i);
  if (!m) return t;
  if (m[2].split(/\s+/).some((tok) => isPartNumeralToken(tok))) return t;
  return `${m[1]} ${n} ${m[2]}`.replace(/\s+/g, ' ');
}

/** 목록 줄 앞에 붙은 부 번호(`Ⅰ 1.` · `Ⅰ1.`) */
function peelLeadingPartNumeral(line) {
  const t = String(line ?? '').trim();
  const m = t.match(
    /^((?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVXLCDM]{1,6}))\.?(?:\s+|$)(.*)$/u,
  );
  if (!m) return null;
  const rest = m[2].trim();
  if (!rest || !TOC_LISTING_LEAD_RE.test(rest)) return null;
  return { numeral: m[1], rest };
}

function instancePartCore(matched) {
  const t = String(matched ?? '').trim();
  const direct = partTitleCore(t);
  if (direct) return direct;
  if (/^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVXLCDM]{1,6})\b/u.test(t)) {
    return partTitleCore(`PART ${t}`);
  }
  return '';
}

/**
 * PART·CHAPTER와 숫자·로마자를 붙여 「PART Ⅰ 제목」으로 만든다.
 * @param {string[]} lines
 * @returns {string[]}
 */
function joinPartNumeralLines(lines) {
  const src = lines.slice();
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < src.length; i += 1) {
    const peeledLead = peelLeadingPartNumeral(src[i]);
    if (
      peeledLead &&
      out.length &&
      partTitleNeedsNumeral(out[out.length - 1])
    ) {
      out[out.length - 1] = insertPartNumeral(
        out[out.length - 1],
        peeledLead.numeral,
      );
      src[i] = peeledLead.rest;
    }
    if (
      ROMAN_ONLY_LINE_RE.test(src[i]) &&
      out.length &&
      partTitleNeedsNumeral(out[out.length - 1])
    ) {
      out[out.length - 1] = insertPartNumeral(
        out[out.length - 1],
        src[i],
      );
      continue;
    }
    const title = src[i + 1];
    if (
      ROMAN_ONLY_LINE_RE.test(src[i]) &&
      title &&
      !TOC_LISTING_LEAD_RE.test(title) &&
      !PART_ONLY_LINE_RE.test(title) &&
      !ROMAN_ONLY_LINE_RE.test(title)
    ) {
      out.push(`PART ${src[i].replace(/\.$/u, '')} ${title}`);
      i += 1;
      continue;
    }
    if (
      !PART_ONLY_LINE_RE.test(src[i]) ||
      !title ||
      TOC_LISTING_LEAD_RE.test(title) ||
      PART_ONLY_LINE_RE.test(title)
    ) {
      out.push(src[i]);
      continue;
    }
    if (ROMAN_ONLY_LINE_RE.test(title)) {
      const name = src[i + 2];
      if (
        name &&
        !TOC_LISTING_LEAD_RE.test(name) &&
        !PART_ONLY_LINE_RE.test(name) &&
        !ROMAN_ONLY_LINE_RE.test(name)
      ) {
        out.push(`${src[i]} ${title.replace(/\.$/u, '')} ${name}`);
        i += 2;
        continue;
      }
    }
    const titleLead = title.match(/^(\S+)\s+(.+)$/u);
    if (
      titleLead &&
      isPartNumeralToken(titleLead[1]) &&
      !TOC_LISTING_LEAD_RE.test(title)
    ) {
      out.push(
        `${src[i]} ${titleLead[1].replace(/\.$/u, '')} ${titleLead[2]}`,
      );
      i += 1;
      continue;
    }
    let numeral = '';
    let skipLone = false;
    const third = src[i + 2];
    if (third && ROMAN_ONLY_LINE_RE.test(third)) {
      numeral = third.replace(/\.$/u, '');
      skipLone = true;
    } else if (third) {
      const lead = third.match(/^(\S+)\s+(.+)$/u);
      if (
        lead &&
        isPartNumeralToken(lead[1]) &&
        TOC_LISTING_LEAD_RE.test(lead[2])
      ) {
        numeral = lead[1].replace(/\.$/u, '');
        src[i + 2] = lead[2];
      }
    }
    if (!numeral) {
      for (let j = i + 2; j < src.length; j += 1) {
        if (PART_ONLY_LINE_RE.test(src[j])) break;
        if (ROMAN_ONLY_LINE_RE.test(src[j])) {
          numeral = src[j].replace(/\.$/u, '');
          src.splice(j, 1);
          break;
        }
      }
    }
    if (!numeral) {
      out.push(src[i]);
      continue;
    }
    out.push(`${src[i]} ${numeral} ${title}`);
    i += skipLone ? 2 : 1;
  }
  return out;
}

export function parseTocBodyEntries(text, options = {}) {
  const joinAcrossLines = options.joinAcrossLines !== false;
  const lines = joinPartNumeralLines(
    preprocessTocTextLines(text, { joinAcrossLines }),
  );
  /** @type {TocBodyEntry[]} */
  const entries = [];
  const seen = new Set();
  /** @param {TocBodyEntry} entry */
  const push = (entry) => {
    const title = stripLeadingBoardLabel(entry.title);
    if (!title || seen.has(title)) return;
    seen.add(title);
    entries.push({ ...entry, title });
  };
  /** 쪽수를 받은 항목 앞에, 쪽수 없는 짧은 제목(저자 서문)이 있으면 한 항목으로 잇는다 */
  const pushWithPage = (entry) => {
    const prev = entries[entries.length - 1];
    if (
      prev &&
      prev.tocPage == null &&
      (joinAcrossLines
        ? shouldJoinWrappedTocTitle(prev.title, entry.title, entry.tocPage)
        : shouldAttachTocSectionFollowTitle(prev.title, entry.title))
    ) {
      const joined = joinTocTitles(prev.title, entry.title);
      entries.pop();
      seen.delete(prev.title);
      push({
        title: joined.title,
        tocPage: entry.tocPage,
        titleAlts: joined.titleAlts,
      });
      return;
    }
    push(entry);
  };

  /** @type {TocBodyEntry | null} 줄 끝에서 끊겨 다음 줄을 기다리는 항목 */
  let pending = null;
  /** ┃·한 줄 여러 항목이면 다음 줄과 무조건 잇는다. 아니면 어절 한가운데만. */
  let pendingAlwaysJoin = false;
  /** 두 줄 제목 뒤에 온 쪽수 — 다음 제목 줄(들어가며) 것 */
  let heldLonePage = /** @type {number | null} */ (null);
  const lonePageRe = new RegExp(`^\\s*(${TOC_PAGE_NUM})\\s*$`);
  const pageBelongsToNextHeading = (pendingTitle, lineIndex) => {
    if (isTocBoardLabelTitle(pendingTitle)) return true;
    const peek = nextNonEmptyLine(lines, lineIndex + 1);
    return (
      isMultiWordTocTitle(pendingTitle) &&
      Boolean(peek) &&
      looksLikeNewTocHeading(peek)
    );
  };
  for (let li = 0; li < lines.length; li++) {
    const heading = TOC_HEADING_LINE_RE.test(lines[li]);
    let line = lines[li];
    const lonePage = line.match(lonePageRe);
    if (lonePage && !heading) {
      const n = parseTocPageDigits(lonePage[1]);
      if (pending) {
        if (pageBelongsToNextHeading(pending.title, li)) {
          push(pending);
          pending = null;
          pendingAlwaysJoin = false;
          heldLonePage = n;
          continue;
        }
        pushWithPage({ ...pending, tocPage: n });
        pending = null;
        pendingAlwaysJoin = false;
        continue;
      }
      const last = entries[entries.length - 1];
      if (last && last.tocPage == null) {
        if (pageBelongsToNextHeading(last.title, li)) {
          heldLonePage = n;
          continue;
        }
        entries.pop();
        seen.delete(last.title);
        pushWithPage({ ...last, tocPage: n });
        continue;
      }
      // 앞 항목에 이미 쪽수가 있으면(추천사 7 다음 줄 11) 다음 제목(프롤로그) 쪽수
      heldLonePage = n;
      continue;
    }
    if (pending && !heading) {
      const lead = line.match(TOC_LEADING_PAGE_RE);
      if (lead) {
        pushWithPage({ ...pending, tocPage: parseTocPageDigits(lead[1]) });
        pending = null;
        pendingAlwaysJoin = false;
        line = line.slice(lead[0].length);
      }
    }
    const lineEntries = line.trim() ? expandTocRawLineEntries(line) : [];
    if (heldLonePage != null && lineEntries.length) {
      const target = lineEntries.find((e) => e.tocPage == null) ?? lineEntries[0];
      if (target.tocPage == null) target.tocPage = heldLonePage;
      heldLonePage = null;
    }
    if (pending && lineEntries.length) {
      const first = lineEntries[0];
      const attach = shouldAttachTocSectionFollowTitle(pending.title, first.title);
      const wrap =
        !heading &&
        !startsWithTocSectionLabel(first.title) &&
        (joinAcrossLines
          ? pendingAlwaysJoin ||
            shouldJoinWrappedTocTitle(
              pending.title,
              first.title,
              first.tocPage,
            )
          : isTocSectionLabelTitle(pending.title));
      if (attach || wrap) {
        const joined = joinTocTitles(pending.title, first.title);
        lineEntries[0] = {
          title: joined.title,
          tocPage: first.tocPage,
          titleAlts: joined.titleAlts,
        };
      } else {
        push(pending);
      }
      pending = null;
      pendingAlwaysJoin = false;
    }
    if (pending) {
      push(pending);
      pending = null;
      pendingAlwaysJoin = false;
    }
    const last = lineEntries[lineEntries.length - 1];
    const lastIsLabelOnly = Boolean(last && isTocSectionLabelTitle(last.title));
    if (last && last.tocPage == null && (!heading || lastIsLabelOnly)) {
      if (joinAcrossLines || lastIsLabelOnly) {
        pendingAlwaysJoin =
          TOC_BAR_SPLIT.test(line) || lineEntries.length > 1 || lastIsLabelOnly;
        pending = lineEntries.pop() ?? null;
      }
    }
    lineEntries.forEach(push);
  }
  if (pending) push(pending);
  return joinSectionLabelFollowEntries(
    joinPagelessContinuation(
      stripRepeatedLeadMarker(entries),
      joinAcrossLines,
    ),
  );
}

/**
 * 2부·3부 등 이름표와 바로 뒤 제목을 한 항목으로 잇는다.
 * @param {TocBodyEntry[]} entries
 */
function joinSectionLabelFollowEntries(entries) {
  /** @type {TocBodyEntry[]} */
  const out = [];
  for (const cur of entries) {
    const prev = out[out.length - 1];
    if (
      prev &&
      !bothHaveTocPage(prev, cur) &&
      shouldAttachTocSectionFollowTitle(prev.title, cur.title)
    ) {
      const joined = joinSectionLabelFollowTitle(prev.title, cur.title);
      out[out.length - 1] = {
        title: joined.title,
        tocPage: cur.tocPage ?? prev.tocPage,
        titleAlts: joined.titleAlts,
      };
      continue;
    }
    out.push(cur);
  }
  return out;
}

/** 글머리 표시로 볼 머리 낱말 — 숫자만 또는 기호만 */
const TOC_LEAD_MARKER_RE = /^(?:[0-9]+|[^\p{L}\p{N}\s]+)$/u;

/**
 * 여러 항목 맨 앞에 똑같이 반복되는 숫자·기호 낱말은 글머리 표시로 보고 지운다.
 * (PDF에서 • 가 글자 「2022」로 뽑히는 경우) 뒤에 숫자가 오는 것(「2022 3분기」 등)은 내용이라 두지 않는다.
 * @param {TocBodyEntry[]} entries
 * @returns {TocBodyEntry[]}
 */
function stripRepeatedLeadMarker(entries) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const e of entries) {
    const [head, next] = e.title.split(/\s+/);
    if (next && TOC_LEAD_MARKER_RE.test(head) && !/^[0-9]/.test(next)) {
      counts.set(head, (counts.get(head) ?? 0) + 1);
    }
  }
  const markers = [...counts.entries()]
    .filter(([, n]) => n >= TOC_LEAD_MARKER_MIN && n >= entries.length * 0.3)
    .map(([head]) => head);
  if (!markers.length) return entries;
  return entries.map((e) => {
    const [head, ...rest] = e.title.split(/\s+/);
    // 이 책의 글머리 표시로 정해졌으면 뒤에 숫자가 와도(「• 10분 이상…」) 뗀다
    if (!markers.includes(head) || !rest.length) return e;
    const strip = (/** @type {string} */ t) => t.replace(/^\S+\s+/, '');
    return {
      ...e,
      title: rest.join(' '),
      tocLeadMarker: head,
      ...(e.titleAlts ? { titleAlts: e.titleAlts.map(strip) } : {}),
    };
  });
}

/** 글머리 표시로 보려면 최소 이만큼 반복 */
const TOC_LEAD_MARKER_MIN = 5;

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
    .map((token) =>
      // ○○○처럼 같은 기호가 이어진 낱말은 내용 — 그대로 찾는다
      isContentSymbolRun(token) ? token : token.match(TOC_SYMBOL_EDGE_RE)?.[2] ?? token,
    )
    .filter(Boolean);
  if (!cores.length) return null;
  if (
    cores.length >= 3 &&
    PART_ONLY_LINE_RE.test(cores[0]) &&
    isPartNumeralToken(cores[1])
  ) {
    const label = buildWordPattern(cores[0]);
    const numeral = buildWordPattern(cores[1]);
    const restCores = cores.slice(2);
    let rest = buildWordPattern(restCores[0]);
    for (let i = 1; i < restCores.length; i += 1) {
      rest +=
        buildTitlePartGap(restCores[i - 1], restCores[i]) +
        buildWordPattern(restCores[i]);
    }
    const gapLabel = buildTitlePartGap(cores[0], cores[1]);
    const gapNumeral = buildTitlePartGap(cores[1], restCores[0]);
    const gapTail = buildTitlePartGap(restCores[restCores.length - 1], cores[1]);
    const gapLabelRest = buildTitlePartGap(cores[0], restCores[0]);
    const partOpt = `(?:${label}${gapLabel})?`;
    const ordered = `${partOpt}${numeral}${gapNumeral}${rest}`;
    const numeralAfter = `${partOpt}${rest}${gapTail}${numeral}`;
    const withoutNumeral = `${label}${gapLabelRest}${rest}`;
    const flexBody =
      (edges?.[1] ? TOC_SYMBOL_OPTIONAL : '') +
      `(?:${ordered}|${numeralAfter}|${withoutNumeral})` +
      (edges?.[3] ? `(?: ?${TITLE_SYMBOL_CLASS})*` : '');
    return new RegExp(flexBody, 'giu');
  }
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
        ...(line.itemIndexes?.length &&
        titleLooseKey(match[0]) === titleLooseKey(line.text)
          ? { visualItemIndexes: line.itemIndexes }
          : {}),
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
 * @param {'text' | 'visual' | 'both'} [source] 제목 줄을 글 순서에서만 / 눈에 보이는 줄에서만 / 둘 다
 * @param {string[]} [leadMarkers] 제목 줄 맨 앞에 붙어도 되는 글머리 표시
 * @returns {import('./ruleEngine.js').MatchInstance[]}
 */
function findFirstValidTitleOnPages(
  pages,
  re,
  title,
  headingLines,
  only = undefined,
  source = 'both',
  leadMarkers = [],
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

  if (source !== 'visual') {
    if (headingsOnPages.length) {
      pushUnique(
        findTitleInstancesOnHeadings(pages, re, headingsOnPages, 12),
      );
    }

    for (const row of collectTitleLineCandidates(pages, re)) {
      pushUnique([row.inst]);
    }

    pushUnique(findTitleInstances(pages, re, 8));
  }

  // 제목만 있는 줄을 본문 속 언급보다 먼저 고른다.
  // 제목 줄 후보가 여럿이면 글자까지 목차와 같은 것 → 글씨가 큰 것 (본문 속 소제목에 끌려가지 않게)
  /** @type {{ inst: import('./ruleEngine.js').MatchInstance, score: number }[]} */
  const titleLines = [];
  /** @type {import('./ruleEngine.js').MatchInstance | null} */
  let firstValid = null;
  const wantStrict = normalizeCompareText(title);
  /** @param {import('./ruleEngine.js').MatchInstance} inst @param {number} fs */
  const scoreOf = (inst, fs) =>
    (normalizeCompareText(inst.matchedText) === wantStrict ? 1000 : 0) + fs;
  for (const inst of source === 'visual' ? [] : ordered) {
    const cls = classifyTocTitle(title, [inst]);
    if (cls === 'missing') continue;
    // 글자까지 같은 제목 줄 = 기호까지 목차와 똑같은 글
    if (only === 'exact-title-line' && normalizeCompareText(inst.matchedText) !== wantStrict) continue;
    const page = pages.find((p) => p.pageNum === inst.pageNum);
    if (page && isStandaloneTitleAt(page, inst.index, inst.matchedText, leadMarkers)) {
      titleLines.push({ inst, score: scoreOf(inst, instanceFontSize(page, inst)) });
      continue;
    }
    firstValid ??= inst;
  }
  // 글 순서로는 낱말이 흩어진 제목 — 눈에 보이는 줄 묶음에서도 찾는다
  for (const page of source === 'text' ? [] : pages) {
    const visual = findVisualTitleOnPage(page, re, title, only);
    if (visual) titleLines.push({ inst: visual.inst, score: scoreOf(visual.inst, visual.fs) });
  }
  if (titleLines.length) {
    titleLines.sort((a, b) => b.score - a.score);
    return [titleLines[0].inst];
  }
  if (only) return [];
  return firstValid ? [firstValid] : [];
}

/**
 * 글자가 60% 이상 같은 제목 줄 — 목차와 한 글자만 달라도 찾는다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {string} title
 * @param {PdfHeadingLine[]} headingLines
 * @returns {import('./ruleEngine.js').MatchInstance | null}
 */
function findSimilarTitleInstance(page, title, headingLines) {
  const want = titleLooseKey(title);
  if (want.length < 2) return null;
  let best = /** @type {{ text: string, index: number } | null} */ (null);
  let bestSim = TOC_NEAR_TITLE_SIMILARITY;
  const consider = (text, index) => {
    const trimmed = String(text ?? '').trim();
    if (!trimmed) return;
    const got = titleLooseKey(trimmed);
    if (got.length < 2) return;
    if (Math.abs(got.length - want.length) > Math.max(want.length * 0.4, 2)) {
      return;
    }
    const sim = tocTitleSimilarity(title, trimmed);
    if (sim >= bestSim) {
      bestSim = sim;
      best = { text: trimmed, index };
    }
  };
  for (const line of headingLines) {
    if (line.pageNum === page.pageNum) consider(line.text, line.startIndex);
  }
  let pos = 0;
  for (const line of String(page.text ?? '').split('\n')) {
    const lead = line.match(/^\s*/) ?? [''];
    consider(line, pos + lead[0].length);
    pos += line.length + 1;
  }
  if (!best) return null;
  return {
    find: `toc-body:${best.text}`,
    replace: best.text,
    matchedText: best.text,
    suggestedText: best.text,
    pageNum: page.pageNum,
    index: best.index,
  };
}

/**
 * 찾은 글자가 그 줄 전체와 같은가 — 앞 낱말만 같으면 덧붙임 분할을 쓰지 않는다.
 * @param {import('../../lib/pdfService.js').PageData | undefined} page
 * @param {import('./ruleEngine.js').MatchInstance} inst
 */
function matchedTextIsWholeLine(page, inst) {
  if (!page) return false;
  const src = String(page.text ?? '');
  const start = src.lastIndexOf('\n', Math.max(0, inst.index - 1)) + 1;
  let end = src.indexOf('\n', inst.index);
  if (end < 0) end = src.length;
  return titleLooseKey(src.slice(start, end)) === titleLooseKey(inst.matchedText);
}

/**
 * 목차 글 비교용 — 띄어쓰기·줄바꿈·세로선을 모두 뺀다
 * @param {string} text
 */
function tocCompactKey(text) {
  return String(text ?? '').replace(/[\s│｜┃|]+/gu, '');
}

/** 본문 제목 줄에 목차보다 더 붙은 글자 — 이보다 길면 제목이 아니라 문장으로 본다 */
const BODY_TITLE_EXTRA_MAX = 8;

/**
 * 찾은 제목이 줄 맨 앞에서 시작하는데 같은 줄에 글자가 더 이어지면(목차 「바다」 / 본문 「바다풍경」)
 * 목차 쪽 글자와 본문 줄 전체를 돌려준다. 문장(마침표·쉼표)이나 긴 덧붙임은 본문 언급으로 보고 null.
 * @param {import('../../lib/pdfService.js').PageData | undefined} page
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @returns {{ toc: string, body: string } | null}
 */
export function findBodyTitleExtension(page, inst) {
  if (!page || !inst?.matchedText) return null;
  const src = String(page.text ?? '');
  const end = inst.index + inst.matchedText.length;
  const lineStart = src.lastIndexOf('\n', Math.max(0, end - 1)) + 1;
  let lineEnd = src.indexOf('\n', end);
  if (lineEnd < 0) lineEnd = src.length;
  // 찾은 글자의 마지막 줄 조각이 그 줄 맨 앞에서 시작해야 한다
  if (inst.index > lineStart && src.slice(lineStart, inst.index).trim()) return null;
  const rawExtra = src.slice(end, lineEnd);
  const extra = rawExtra.trim();
  if (!extra) return null;
  // 낱말에 바로 붙은 글자만(「폭력」+「성」). 띄어 쓴 덧말(「이민」 「이민자 반대 폭동」)은 다른 제목일 수 있다
  if (/^\s/u.test(rawExtra) || /\s/u.test(extra)) return null;
  if (!/^[\p{L}]/u.test(extra)) return null;
  if (extra.length > BODY_TITLE_EXTRA_MAX) return null;
  if (/[.,。、!?？!]/u.test(extra)) return null;
  const tocPart = src.slice(Math.max(lineStart, inst.index), end).trim();
  const bodyLine = src.slice(lineStart, lineEnd).trim();
  if (!tocPart || !bodyLine) return null;
  return { toc: tocPart, body: bodyLine };
}

/**
 * 찾은 글자 첫 조각의 글씨 크기
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('./ruleEngine.js').MatchInstance} inst
 */
function instanceFontSize(page, inst) {
  const ref = page.itemRefs?.find((r) => r.start <= inst.index && inst.index < r.end);
  const item = ref ? page.items?.[ref.itemIndex] : null;
  return item ? getTextItemFontSize(item) : 0;
}

/**
 * 눈에 보이는 줄 묶음(같은 단 1~4줄)에서 제목 찾기.
 * 1) 묶음 전체가 목차 제목과 같은 글(기호·띄어쓰기 차이 허용)
 * 2) 그게 없으면 본문보다 큰 글씨 묶음 가운데 목차 제목과 가장 비슷한 것(불일치 예상용)
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {RegExp} re
 * @param {string} title
 * @param {'exact-title-line' | 'title-line'} [only]
 * @returns {{ inst: import('./ruleEngine.js').MatchInstance, fs: number } | null}
 */
function findVisualTitleOnPage(page, re, title, only) {
  if (!page.items?.length || !page.itemRefs?.length) return null;
  /**
   * @param {string} text
   * @param {number} itemIndex
   * @param {number[]} [itemIndexes]
   */
  const make = (text, itemIndex, itemIndexes) => {
    const ref = page.itemRefs.find((r) => r.itemIndex === itemIndex);
    if (!ref) return null;
    const visualItemIndexes = itemIndexes?.length ? itemIndexes : [itemIndex];
    return {
      find: `toc-body:${text}`,
      replace: text,
      matchedText: text,
      suggestedText: text,
      pageNum: page.pageNum,
      index: ref.start,
      tocVisualTitleLine: true,
      visualItemIndexes,
    };
  };
  const chains = buildLineChains(page);
  // 본문보다 큰 글씨 묶음만 — 그림 설명 등 작은 글씨 줄에 끌려가지 않게
  for (const chain of chains) {
    if (!chain.large) continue;
    const m = new RegExp(re.source, re.flags).exec(chain.text);
    if (!m || titleLooseKey(m[0]) !== titleLooseKey(chain.text)) continue;
    const inst = make(m[0], chain.firstItemIndex, chain.itemIndexes);
    if (!inst) continue;
    const cls = classifyTocTitle(title, [inst]);
    if (cls === 'missing') continue;
    if (only === 'exact-title-line' && normalizeCompareText(inst.matchedText) !== normalizeCompareText(title)) continue;
    return { inst, fs: chain.fs };
  }
  if (only === 'exact-title-line') return null;
  const want = titleLooseKey(title);
  let best = null;
  let bestSim = TOC_MISMATCH_SIMILARITY_THRESHOLD;
  for (const chain of chains) {
    if (!chain.large) continue;
    const got = titleLooseKey(chain.text);
    if (Math.abs(got.length - want.length) > want.length * 0.4) continue;
    const sim = tocTitleSimilarity(title, chain.text);
    if (sim >= bestSim) {
      best = chain;
      bestSim = sim;
    }
  }
  const inst = best ? make(best.text, best.firstItemIndex, best.itemIndexes) : null;
  return inst && best ? { inst, fs: best.fs } : null;
}

/**
 * @param {string} title
 * @param {TocBodyStatus} status
 * @param {import('./ruleEngine.js').MatchInstance[]} found
 * @param {import('./pdfService.js').PageData[]} searchPages
 * @param {string[]} [leadMarkers] 제목 줄 맨 앞에 붙어도 되는 글머리 표시
 * @returns {{ status: TocBodyStatus, tocMismatchReason?: 'body-mention-only' }}
 */
export function resolveTocTitleStatus(title, status, found, searchPages, leadMarkers = []) {
  if (status !== 'match' || !found.length) {
    return { status };
  }
  const inst = found[0];
  const partCanon = partNumeralCanonical(title);
  if (
    partCanon &&
    partNumeralCanonical(inst.matchedText) &&
    titleNotationKey(partNumeralCanonical(inst.matchedText)) ===
      titleNotationKey(partCanon)
  ) {
    return { status };
  }
  const tocPartCore = partTitleCore(title);
  const bodyPartCore = instancePartCore(inst.matchedText);
  if (
    tocPartCore &&
    bodyPartCore &&
    titleNotationKey(tocPartCore) === titleNotationKey(bodyPartCore)
  ) {
    return { status };
  }
  const page = searchPages.find((p) => p.pageNum === inst.pageNum);
  if (
    !page?.itemRefs?.length ||
    (inst.tocVisualTitleLine ||
      isStandaloneTitleAt(page, inst.index, inst.matchedText, leadMarkers))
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
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseTocBodyStartPage(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number.parseInt(String(value).trim(), 10);
  if (!Number.isFinite(n) || n === 0) return null;
  return n;
}

/**
 * 목차 줄에 적힌 쪽 중 가장 앞. 그 앞 장(표지·판권 등)은 본문으로 보지 않는다.
 * @param {TocBodyEntry[]} entries
 * @returns {number | null}
 */
export function minTocListedPage(entries) {
  let min = null;
  for (const e of entries) {
    const n = e.tocPage;
    if (n == null || !Number.isFinite(n) || n < 1) continue;
    const page = Math.floor(n);
    min = min == null ? page : Math.min(min, page);
  }
  return min;
}

/**
 * 본문 검색 시작 쪽 — 칸에 적은 쪽이 있으면 그걸 쓰고, 없으면 목차의 첫 쪽.
 * @param {unknown} bodyStartPage
 * @param {TocBodyEntry[]} entries
 * @returns {number | null}
 */
export function resolveTocBodySearchStart(bodyStartPage, entries) {
  const explicit = parseTocBodyStartPage(bodyStartPage);
  if (explicit != null) return explicit;
  const firstNumbered = entries.findIndex((e) => e.tocPage != null);
  if (firstNumbered > 0) return null;
  return minTocListedPage(entries);
}

/** @param {string} token */
function parseTocPageToken(token) {
  const t = token.trim().replace(/(?:쪽|P\.?)\s*$/iu, '');
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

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
      new RegExp(
        `^(-?\\d+)\\s*(?:[-–—~\\u2010-\\u2015\\uFF0D～])\\s*(-?\\d+)`,
      ),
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
 * 사용자가 적은 목차 페이지에 해당하는 장만.
 * 「쪽 맞추기」가 있으면 그 인쇄 쪽, 없으면 파일 쪽. 면주(folio)로 다른 장을 보태지 않는다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {unknown} tocPageRange
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {import('../../lib/pdfService.js').PageData[]}
 */
export function pagesMatchingTocRange(
  pages,
  tocPageRange,
  filePageToPrintLabel,
) {
  const wanted = parseTocBodyExcludePages(tocPageRange);
  if (!wanted.size || !Array.isArray(pages) || !pages.length) return [];
  const settingIndex = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  return pages.filter((p) =>
    stampTouchesPrintSet(getPrintStamp(settingIndex, p.pageNum), wanted),
  );
}

/**
 * item transform y로 같은 줄만 한 줄. 다른 y는 다른 줄.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {string[]}
 */
export function physicalTocLinesFromPage(page) {
  const items = (page?.items ?? []).filter((it) => 'str' in it && it.str);
  if (!items.length) return [];
  /** @type {{ y: number, items: typeof items }[]} */
  const lines = [];
  for (const item of items) {
    const y = item.transform?.[5] ?? 0;
    const lineH =
      Math.max(
        Math.hypot(item.transform?.[2] ?? 0, item.transform?.[3] ?? 0),
        8,
      ) * 0.55;
    let line = lines.find((l) => Math.abs(l.y - y) <= lineH);
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }
  lines.sort((a, b) => b.y - a.y);
  return lines
    .map((line) => {
      const row = line.items
        .slice()
        .sort(
          (a, b) => (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0),
        );
      let text = '';
      for (let i = 0; i < row.length; i += 1) {
        const item = row[i];
        if (i > 0) {
          const prev = row[i - 1];
          const gap =
            (item.transform?.[4] ?? 0) -
            ((prev.transform?.[4] ?? 0) + (Number(prev.width) || 0));
          const gapH =
            Math.max(
              Math.hypot(prev.transform?.[2] ?? 0, prev.transform?.[3] ?? 0),
              8,
            ) * 0.35;
          if (
            shouldInsertSpaceBetweenPdfItems(
              gap,
              gapH,
              prev.str ?? '',
              item.str ?? '',
            )
          ) {
            text += ' ';
          }
        }
        text += item.str;
      }
      return text.trim();
    })
    .filter(Boolean);
}

function compactTocExtractLine(s) {
  return String(s ?? '').replace(/\s+/g, '');
}

function isTocExtractLabelLine(line) {
  const t = String(line ?? '').trim();
  return (
    PART_ONLY_LINE_RE.test(t) ||
    ROMAN_ONLY_LINE_RE.test(t) ||
    /^(PART|CHAPTER|CHAPER)\b/i.test(t)
  );
}

/**
 * 좌표 글(item)에 없는 PART·로마 번호가 page.text에만 있으면 끼워 넣는다.
 * @param {string[]} physical
 * @param {string} pageText
 */
function mergePhysicalWithTextLabels(physical, pageText) {
  const textLines = String(pageText ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!physical.length || !textLines.length) return physical;
  const out = physical.slice();
  const blob = compactTocExtractLine(out.join('\n'));
  for (let i = 0; i < textLines.length; i += 1) {
    const line = textLines[i];
    if (!isTocExtractLabelLine(line)) continue;
    const compact = compactTocExtractLine(line);
    if (!compact) continue;
    const existingIdx = out.findIndex((p) => {
      const pc = compactTocExtractLine(p);
      return pc.includes(compact) || compact.includes(pc);
    });
    if (existingIdx >= 0) {
      if (compact.length > compactTocExtractLine(out[existingIdx]).length) {
        out[existingIdx] = line;
      }
      continue;
    }
    if (blob.includes(compact)) continue;
    const next = textLines
      .slice(i + 1)
      .find((t) => t && !isTocExtractLabelLine(t));
    const idx = next
      ? out.findIndex((p) => {
          const pc = compactTocExtractLine(p);
          const nc = compactTocExtractLine(next);
          return pc.includes(nc) || nc.includes(pc);
        })
      : -1;
    if (idx >= 0) out.splice(idx, 0, line);
    else out.push(line);
  }
  return out;
}

/**
 * 목차 페이지에 해당하는 PDF 쪽에서 목차 글을 뽑는다.
 * 글자 좌표가 있으면 같은 y만 한 줄로 두고, 다른 줄은 이어 붙이지 않는다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {unknown} tocPageRange
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @returns {string}
 */
export function extractTocTextFromPdfPages(
  pages,
  tocPageRange,
  filePageToPrintLabel,
) {
  return pagesMatchingTocRange(pages, tocPageRange, filePageToPrintLabel)
    .map((p) => {
      const physical = physicalTocLinesFromPage(p);
      if (physical.length) {
        return mergePhysicalWithTextLabels(physical, p.text).join('\n');
      }
      return String(p.text ?? '').trim();
    })
    .filter(Boolean)
    .join('\n');
}

const TOC_PROSE_TAIL_RE =
  /(?:다|요|까|니다|는다|다고|하며|는데|지만|하고|던|했|고|에|은|는|을|를|의|도|만|며|이고|것이고)\s*[,，]?\s*$/u;

/** 쪽수 없는 서술 종결 — 목차 소제목(하라·할까·있다)은 해당 없음 */
const TOC_UNNUMBERED_PROSE_END_RE =
  /(?:습니다|합니다|입니다|집니다|중인|기에|해도)\s*$/u;

/** 목차판 이름 — 본문에서 찾지 않는다 */
const TOC_BOARD_LABEL_RE = /^(?:차례|목차|contents|table of contents)$/i;

/**
 * @param {string} title
 */
function isTocBoardLabelTitle(title) {
  return TOC_BOARD_LABEL_RE.test(String(title ?? '').replace(/\s+/g, ' ').trim());
}

/**
 * 목차판 이름이 다음 제목에 붙은 경우(차례저자 서문) 뗀다
 * @param {string} title
 */
function stripLeadingBoardLabel(title) {
  return String(title ?? '')
    .trim()
    .replace(
      /^(?:차례|목차|contents|table of contents)(?:\s+|(?=[A-Za-z가-힣]))/i,
      '',
    )
    .trim();
}

/** 1부·CHAPTER 1·추천사·프롤로그·그 뒤 제목까지 — 목차 구조 줄 */
function isTocStructureTitle(title) {
  const t = String(title ?? '');
  return (
    TOC_HEADING_LINE_RE.test(t) ||
    Boolean(tocSectionLabelPrefix(t)) ||
    isTocSectionLabelTitle(t)
  );
}

/**
 * 목차 줄로 볼 항목. 쪽수가 줄 끝에 없어도 둔다.
 * 본문이 잘린 문장(길고 서술형)만 뺀다.
 * @param {TocBodyEntry} entry
 */
export function isTocListingEntry(entry) {
  const t = String(entry.title ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return false;
  if (isTocBoardLabelTitle(t)) return false;
  if (entry.tocPage != null) return true;
  if (isTocStructureTitle(entry.title)) return true;
  if (/^[0-9０-９]{1,4}$/.test(t)) return false;
  if (/[.。]\s/.test(t) || /[,，;]/.test(t)) return false;
  if (/['"''"]\s*$/u.test(t)) return false;
  if (TOC_UNNUMBERED_PROSE_END_RE.test(t)) return false;
  if (t.length >= 24 && TOC_PROSE_TAIL_RE.test(t)) return false;
  if (t.length >= 28) return false;
  return true;
}

/**
 * 지정한 목차 페이지에서 목차 줄만. 쪽수가 없어도 목차 제목은 둔다.
 * 같은 장에 같이 실린 본문 문장·가사 덩어리는 뺀다.
 * @param {TocBodyEntry[]} entries
 * @returns {TocBodyEntry[]}
 */
export function selectTocListingEntries(entries) {
  if (!Array.isArray(entries) || !entries.length) return [];
  return entries.filter(isTocListingEntry);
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
    // 면주가 한 장 앞(파일 5=인쇄 4)이어도 목차 5쪽 제목이 있는 파일 5는 남긴다
    if (
      from != null &&
      stamp.printEnd < from &&
      (from < 0 || p.pageNum < from)
    ) {
      return false;
    }
    if (excludePrint.size && stampTouchesPrintSet(stamp, excludePrint)) {
      return false;
    }
    return true;
  });
}

/**
 * 결과 카드에 붙일 쪽수 — 목차에 적힌 숫자만. 파일 쪽·쪽 맞추기 값으로 바꾸지 않는다.
 * @param {TocBodyGroup} group
 */
export function tocResultPageNumber(group) {
  if (group?.tocListedPage != null) return Math.floor(group.tocListedPage);
  return null;
}

/**
 * 결과 알약에 쓸 인쇄 쪽. 펼침면 6-7에서 목차 7이면 7. 파일 쪽이 아니다.
 * @param {TocBodyGroup} group
 * @returns {string | null}
 */
export function tocResultDisplayPage(group) {
  if (group?.tocMismatchReason === 'page-differs' && group.tocFoundPrintLabel) {
    const found = String(group.tocFoundPrintLabel).trim();
    return found || null;
  }
  const listed = tocResultPageNumber(group);
  return listed != null ? String(listed) : null;
}

function instanceItemX(page, inst) {
  const ref = page?.itemRefs?.find((r) => r.start <= inst.index && inst.index < r.end);
  const x = page?.items?.[ref?.itemIndex]?.transform?.[4];
  return Number.isFinite(x) ? x : null;
}

function pageMidX(page) {
  const xs = (page?.items ?? [])
    .map((it) => it.transform?.[4])
    .filter((n) => Number.isFinite(n));
  if (xs.length < 2) return null;
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * 제목이 있는 그 장 아래 인쇄 쪽(동그라미 친 숫자).
 * 한 장이 펼침면(6-7)이면 제목 가로 위치로 왼쪽·오른쪽을 고른다. 모르면 null.
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @param {import('./pdfService.js').PageData | undefined} page
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @returns {number | null}
 */
function printedLeafOfTitle(stamp, page, inst) {
  if (stamp.printStart === stamp.printEnd) return stamp.printStart;
  const x = instanceItemX(page, inst);
  if (x == null) return null;
  const split = stamp.splitX ?? pageMidX(page);
  if (split == null) return null;
  return printPageAtX({ ...stamp, splitX: split }, x);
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
  options = {},
) {
  const tocCompactText = tocCompactKey(tocBodyText);
  const parsed = parseTocBodyEntries(tocBodyText, {
    joinAcrossLines: options.joinAcrossLines,
  });
  const entries = (
    parseTocBodyExcludePages(excludePdfTocPages).size > 0
      ? selectTocListingEntries(parsed)
      : parsed
  ).filter((e) => !isTocBoardLabelTitle(e.title));
  if (!entries.length) return [];

  // 쪽 대장 — 「쪽 맞추기」 그 장 인쇄 쪽. 파일 쪽·면주 OCR로 바꾸지 않는다.
  const index = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
  const tocPageBasis = /** @type {const} */ ('setting');
  const tocPageBasisDiffers = false;
  const tocSourcePages = pagesMatchingTocRange(
    pages,
    excludePdfTocPages,
    filePageToPrintLabel,
  );
  const tocFileNums = new Set(tocSourcePages.map((p) => p.pageNum));
  const searchPages = filterPagesForTocBodyCheck(
    pages,
    resolveTocBodySearchStart(bodyStartPage, entries),
    excludePdfTocPages,
    index,
  ).filter((p) => !tocFileNums.has(p.pageNum));

  const headingLines = extractPdfHeadingLines(searchPages);
  /** 목차에서 지운 글머리 표시 — 본문 제목 줄 앞에 붙어 있어도 제목 줄로 본다 */
  const leadMarkers = [...new Set(entries.map((e) => e.tocLeadMarker).filter((m) => m != null))];
  const { hints } = diffTocWithPdfOutline(entries, headingLines);

  /**
   * 편집배열표(표)가 있으면 제목은 그 항목의 구간 안에서만 찾는다 (표가 기준).
   * 표에 없는 항목(이름표 없는 소제목 등)은 지금처럼 책 전체에서 찾는다.
   */
  const sheetRanges = Array.isArray(options?.sheetRanges)
    ? options.sheetRanges
    : [];
  const normRangeTitle = (t) =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  const windowPagesFor = (entryTitle) => {
    if (!sheetRanges.length) return searchPages;
    const matched = sheetRanges.filter(
      (r) => normRangeTitle(r.title) === normRangeTitle(entryTitle),
    );
    if (!matched.length) return searchPages;
    return searchPages.filter((p) => {
      const stamp = getPrintStamp(index, p.pageNum);
      return matched.some(
        (r) =>
          stamp.printEnd >= r.start &&
          (r.end == null || stamp.printStart <= r.end),
      );
    });
  };

  /** @type {TocBodyGroup[]} */
  const groups = [];

  /**
   * 제목 후보 하나를 찾아 판정
   * @param {string} title
   * @param {number | null} tocPage
   * @param {import('../../lib/pdfService.js').PageData[]} windowPages
   */
  const evaluate = (title, tocPage, windowPages) => {
    const re = buildTitleSearchRegex(title);
    if (!re) return null;
    const { found, onTitleLine } = locateTocTitle(
      windowPages,
      index,
      tocPage,
      // 글자까지 같은 제목 줄(글 순서 → 눈에 보이는 줄) → 제목 줄(같은 순서) → 본문 언급
      [
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'exact-title-line', 'text', leadMarkers),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'exact-title-line', 'visual', leadMarkers),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'title-line', 'text', leadMarkers),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, 'title-line', 'visual', leadMarkers),
        (page) => findFirstValidTitleOnPages([page], re, title, headingLines, undefined, 'both', leadMarkers),
      ],
    );
    const rawStatus = classifyTocTitle(title, found);
    const resolved = resolveTocTitleStatus(title, rawStatus, found, windowPages, leadMarkers);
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
    if ((status === 'match' || (status === 'mismatch' && !tocMismatchReason)) && tocPage != null) {
      const listed = Math.floor(tocPage);
      const inst = found[0];
      const stamp = getPrintStamp(index, inst.pageNum);
      const page = pages.find((p) => p.pageNum === inst.pageNum);
      const leaf = printedLeafOfTitle(stamp, page, inst);
      // 목차 숫자 = 그 장 아래 인쇄 쪽. 펼침면 한 장에서 좌우를 모르면 범위에 있으면 일치.
      if (leaf != null ? leaf !== listed : !stampCoversPrint(stamp, listed)) {
        status = 'mismatch';
        tocMismatchReason = 'page-differs';
        tocFoundPrintLabel = leaf != null ? String(leaf) : formatPrintStamp(stamp);
      }
    }
    return { title, found, status, tocMismatchReason, tocFoundPrintLabel, score, onTitleLine };
  };

  entries.forEach(({ title: tocTitle, tocPage, titleAlts = [] }, tocLineIndex) => {
    // 편집배열표가 있으면 이 항목의 구간 안에서만 찾는다 (표가 기준)
    const windowPages = windowPagesFor(tocTitle);
    // 줄바꿈을 이은 항목은 붙여서 본문과 맞으면 붙임, 아니면 띄움
    const candidates = wrapTitleCandidates(tocTitle, titleAlts);
    let best = null;
    for (const candidate of candidates) {
      const r = evaluate(candidate, tocPage, windowPages);
      if (!r) continue;
      if (!best || r.score > best.score) {
        best = r;
        continue;
      }
      if (r.score < best.score) continue;
      const rFit = wrapSpacingFit(r.title, r.found?.[0]?.matchedText ?? '');
      const bFit = wrapSpacingFit(best.title, best.found?.[0]?.matchedText ?? '');
      if (rFit > bFit) best = r;
    }
    if (
      (!best || best.status === 'missing') &&
      /^PART\b/i.test(tocTitle) &&
      windowPages !== searchPages
    ) {
      for (const candidate of candidates) {
        const r = evaluate(candidate, tocPage, searchPages);
        if (!r || r.status === 'missing') continue;
        if (!best || r.score > best.score) best = r;
      }
    }
    if (!best) {
      best = {
        title: tocTitle,
        found: [],
        status: 'missing',
        score: 0,
        onTitleLine: false,
      };
    }
    // 통째로 못 찾으면 맨 앞 낱말(「대담」 같은 머리말)을 떼고 다시 — 찾으면 일치 + 수정 권고
    /** @type {string | null} */
    let droppedPrefix = null;
    if (best.status === 'missing') {
      for (const candidate of candidates) {
        const words = candidate.trim().split(/\s+/);
        if (words.length < 2) continue;
        if (isTocSectionLabelHeadFragment(words[0], candidate)) continue;
        const r = evaluate(words.slice(1).join(' '), tocPage, windowPages);
        if (r && (r.status === 'match' || r.tocMismatchReason === 'page-differs')) {
          best = { ...r, title: candidate };
          droppedPrefix = words[0];
          break;
        }
      }
    }
    const words = (best.title ?? tocTitle).trim().split(/\s+/);
    // 그래도 못 찾으면 「제목 + 덧붙은 말」(예: 글 제목 + 유물 이름)로 나눠 본다.
    // 제목은 제목 줄로 찾고, 덧붙은 말은 같은 쪽 어디에 있으면 일치 / 없으면 일치 + 수정 권고
    /** @type {string | null} */
    let missingSuffix = null;
    if (best.status === 'missing' && !droppedPrefix && words.length >= 2) {
      for (let k = words.length - 1; k >= 1; k--) {
        const head = words.slice(0, k).join(' ');
        const tail = words.slice(k).join(' ');
        if (titleLooseKey(head).length < 2) continue;
        if (isTocSectionLabelHeadFragment(head, tocTitle)) continue;
        const r = evaluate(head, tocPage, windowPages);
        if (!r?.found.length) continue;
        const headPage = windowPages.find((pg) => pg.pageNum === r.found[0].pageNum);
        // 글자 위치 정보가 있는 쪽이면 제목 줄이어야 한다
        if (!r.onTitleLine && headPage?.itemRefs?.length) continue;
        // 글만 있는 쪽 — 앞 낱말만 같은 줄이면 덧붙임이 아니라 제목 불일치
        if (!headPage?.itemRefs?.length && !matchedTextIsWholeLine(headPage, r.found[0])) {
          continue;
        }
        if (r.status !== 'match' && r.tocMismatchReason !== 'page-differs') continue;
        const tailRe = buildTitleSearchRegex(tail);
        const page = windowPages.find((pg) => pg.pageNum === r.found[0]?.pageNum);
        const tailFound =
          tailRe && page
            ? findFirstValidTitleOnPages([page], tailRe, tail, headingLines, undefined, 'both', leadMarkers)
            : [];
        best = { ...r, title: tocTitle };
        if (!tailFound.length) missingSuffix = tail;
        break;
      }
    }
    // 정확·제목 줄·본문 언급이 없을 때만: 글자가 60% 이상 같으면 불일치 예상
    if (best.status === 'missing') {
      let near = /** @type {import('./ruleEngine.js').MatchInstance | null} */ (null);
      let nearSim = TOC_NEAR_TITLE_SIMILARITY;
      let nearTitle = best.title;
      for (const candidate of candidates) {
        for (const page of windowPages) {
          const inst = findSimilarTitleInstance(page, candidate, headingLines);
          if (!inst) continue;
          if (
            isTocSectionLabelTitle(inst.matchedText) &&
            !isTocSectionLabelTitle(candidate)
          ) {
            continue;
          }
          if (isTocSectionLabelHeadFragment(inst.matchedText, candidate)) {
            continue;
          }
          const sim = tocTitleSimilarity(candidate, inst.matchedText);
          if (sim >= nearSim) {
            nearSim = sim;
            near = inst;
            nearTitle = candidate;
          }
        }
      }
      if (near) {
        /** @type {TocBodyGroup['tocMismatchReason']} */
        let tocMismatchReason;
        /** @type {string | undefined} */
        let tocFoundPrintLabel;
        if (tocPage != null) {
          const listed = Math.floor(tocPage);
          const stamp = getPrintStamp(index, near.pageNum);
          const page = pages.find((p) => p.pageNum === near.pageNum);
          const leaf = printedLeafOfTitle(stamp, page, near);
          if (leaf != null ? leaf !== listed : !stampCoversPrint(stamp, listed)) {
            tocMismatchReason = 'page-differs';
            tocFoundPrintLabel =
              leaf != null ? String(leaf) : formatPrintStamp(stamp);
          }
        }
        // 각주 번호만 더 붙은 본문 제목(「산책1) 기록」)은 같은 제목 — 쪽만 따진다
        const footnoteOnly =
          normalizeCompareText(stripBodyFootnoteMarks(near.matchedText)) ===
          normalizeCompareText(nearTitle);
        best = {
          title: nearTitle,
          found: [near],
          status: footnoteOnly && !tocMismatchReason ? 'match' : 'mismatch',
          tocMismatchReason,
          tocFoundPrintLabel,
          score: tocMismatchReason ? 1 : 2,
          onTitleLine: true,
        };
      }
    }
    const { title, found, status, tocMismatchReason, tocFoundPrintLabel } = best;

    const chosen =
      status === 'missing' ? null : pickTocInstance(title, found, status);
    const instances = chosen ? [chosen] : [];
    const outlineHint =
      status === 'missing' ? hints.get(tocTitle) ?? null : null;
    const caseAdvice =
      status === 'match' && chosen && !droppedPrefix && !missingSuffix
        ? findCaseDifference(title, chosen.matchedText)
        : null;
    // 본문 제목 줄이 목차보다 길다(목차 「바다」 / 본문 「바다풍경」) → 수정 권고
    let extraAdvice =
      status === 'match' && chosen && !droppedPrefix && !missingSuffix && !caseAdvice
        ? findBodyTitleExtension(
            pages.find((p) => p.pageNum === chosen.pageNum),
            chosen,
          )
        : null;
    // 목차 줄바꿈으로 잘린 제목(「바다 산책의 의」 / 다음 줄 「미 103」)이면 목차 쪽 문제 — 권고하지 않는다
    if (
      extraAdvice &&
      tocCompactText.includes(tocCompactKey(`${title}${extraAdvice.body.slice(extraAdvice.toc.length)}`))
    ) {
      extraAdvice = null;
    }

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
      tocAdvice: droppedPrefix
        ? 'prefix'
        : missingSuffix
          ? 'suffix'
          : caseAdvice
            ? 'case'
            : extraAdvice
              ? 'extra'
              : undefined,
      tocAdviceDetail: droppedPrefix
        ? { toc: droppedPrefix, body: '' }
        : missingSuffix
          ? { toc: missingSuffix, body: '' }
          : caseAdvice ?? extraAdvice ?? undefined,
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
