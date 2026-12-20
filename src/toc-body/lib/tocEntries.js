/**
 * 목차 글 → 목차 항목. 줄 나누기·쪽 번호 떼기·줄바꿈으로 잘린 제목 잇기·부 번호 잇기,
 * 그리고 본문에서 찾을 항목 고르기(목차판 이름·구조 줄 빼기).
 */
import { isNumberedTocShape } from './tocHierarchy.js';
import { levenshteinDistance, normalizeCompareText } from './titleCompare.js';

/** @typedef {import('./tocBodyCheck.js').TocBodyEntry} TocBodyEntry */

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
    // 자간을 벌린 「제 1 0 장」 → 「제 10 장」
    .replace(
      /(제\s*)([0-9０-９](?:\s+[0-9０-９]){1,2})(?=\s*[장부편절권])/gu,
      (_, head, digits) => `${head}${digits.replace(/\s+/g, '')}`,
    )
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
 * 줄바꿈으로 이은 두 제목의 붙임·띄움 후보를 모두 합쳐 둔다.
 * 이어 붙일 때마다 앞 후보(붙임/띄움)와 뒤 후보를 모두 조합해 본문에서 맞는 쪽을 고르게 한다.
 * @param {string} leftTitle
 * @param {string[] | undefined} leftAlts
 * @param {string} rightTitle
 * @param {string[] | undefined} rightAlts
 * @returns {{ title: string, titleAlts: string[] }}
 */
function accumulateWrappedTitleJoin(leftTitle, leftAlts, rightTitle, rightAlts) {
  const lefts = [leftTitle, ...(leftAlts ?? [])].filter(Boolean);
  const rights = [rightTitle, ...(rightAlts ?? [])].filter(Boolean);
  /** @type {string[]} */
  const variants = [];
  for (const left of lefts.slice(0, 4)) {
    for (const right of rights.slice(0, 4)) {
      const joined = joinTocTitles(left, right);
      variants.push(joined.title, ...joined.titleAlts);
    }
  }
  const unique = [...new Set(variants.filter(Boolean))].slice(0, 16);
  if (!unique.length) {
    const joined = joinTocTitles(leftTitle, rightTitle);
    return { title: joined.title, titleAlts: joined.titleAlts };
  }
  return { title: unique[0], titleAlts: unique.slice(1) };
}

/**
 * 덧붙임 분할에서 이름표·이름표 조각만 제목으로 쓰지 않는다.
 * @param {string} head
 * @param {string} fullTitle
 */
export function isTocSectionLabelHeadFragment(head, fullTitle) {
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

export const PART_ONLY_LINE_RE = /^(PART|CHAPTER|CHAPER)$/i;

export const ROMAN_ONLY_LINE_RE = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]|[IVXLCDM]{1,6})\.?$/u;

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
  // 「제 3 장 바다 산책」처럼 장 이름이 붙은 제목 줄은 다음 꼭지와 잇지 않는다.
  if (
    !TOC_LISTING_LEAD_RE.test(leftTrim) &&
    !tocSectionLabelPrefix(leftTrim) &&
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
export function wrapTitleCandidates(title, titleAlts = []) {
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
export function wrapSpacingFit(title, matchedText) {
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
        const joined = accumulateWrappedTitleJoin(
          prev.title,
          prev.titleAlts,
          cur.title,
          cur.titleAlts,
        );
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
export function isPartNumeralToken(token) {
  const core = String(token ?? '').replace(/[.)]$/u, '');
  return /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVXLCDM]+|[0-9０-９]{1,4})$/u.test(core);
}

/**
 * PART Ⅰ 제목과 PART 제목 Ⅰ을 같은 제목으로 본다.
 * @param {string} s
 */
export function partNumeralCanonical(s) {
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

export function partTitleCore(s) {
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

export function instancePartCore(matched) {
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

/** 꼭지 목록 구분 기호 — 줄마다 `제목 ♥ 제목 ♥ …` (쪽수 없음) */
const TOC_HEART = '♥';

/**
 * ♥로 이어 적은 꼭지 목록 한 덩어리.
 * 줄 끝이 ♥가 아니면 다음 줄 첫 조각은 앞 꼭지의 이어진 글이다.
 * @param {string[]} lines
 * @param {number} start
 * @returns {{ items: TocBodyEntry[], nextIndex: number }}
 */
function readHeartListBlock(lines, start) {
  /** @type {TocBodyEntry[]} */
  const items = [];
  let li = start;
  let prevEndedHeart = false;
  for (; li < lines.length; li += 1) {
    const line = String(lines[li] ?? '').trim();
    if (!line) continue;
    const hasHeart = line.includes(TOC_HEART);
    if (li > start && !hasHeart) {
      if (
        TOC_HEADING_LINE_RE.test(line) ||
        looksLikeNewTocHeading(line) ||
        parseTrailingTocPage(line) != null ||
        isTocBoardLabelTitle(line) ||
        /^\s*[0-9０-９]{1,4}\s*$/.test(line)
      ) {
        break;
      }
    }
    const parts = line.split(TOC_HEART);
    const endsHeart = /♥\s*$/.test(line);
    parts.forEach((part, idx) => {
      const text = part.trim().replace(/\s+/g, ' ');
      if (!text) return;
      if (idx === 0 && items.length && !prevEndedHeart) {
        const last = items[items.length - 1];
        /** @type {string[]} */
        const variants = [];
        for (const base of [last.title, ...(last.titleAlts ?? [])]) {
          const joined = joinWrappedTocTitle(base, text);
          variants.push(joined.title, ...joined.titleAlts);
        }
        const unique = [...new Set(variants.filter(Boolean))];
        last.title = unique[0] ?? last.title;
        last.titleAlts = unique.slice(1);
      } else {
        items.push({
          title: text,
          tocPage: null,
          titleAlts: [],
          tocListItem: true,
        });
      }
    });
    prevEndedHeart = endsHeart;
  }
  return { items, nextIndex: li };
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
      const joined = accumulateWrappedTitleJoin(
        prev.title,
        prev.titleAlts,
        entry.title,
        entry.titleAlts,
      );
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
  /** ┃ 목록 줄 끝에서 끊긴 항목 — 글자 위치가 있는 목차에서도 다음 줄과 잇는다 */
  let pendingBarWrap = false;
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
    if (lines[li].includes(TOC_HEART)) {
      if (pending) {
        push(pending);
        pending = null;
        pendingAlwaysJoin = false;
        pendingBarWrap = false;
      }
      const block = readHeartListBlock(lines, li);
      block.items.forEach(push);
      li = block.nextIndex - 1;
      continue;
    }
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
      // 다음 줄이 ┃로 시작하면 앞 줄 끝 항목은 끝난 항목
      const startsWithBar = TOC_BAR_SPLIT.test(line.trim().charAt(0));
      const wrap =
        !heading &&
        !startsWithTocSectionLabel(first.title) &&
        !(pendingBarWrap && startsWithBar) &&
        (joinAcrossLines || pendingBarWrap
          ? pendingAlwaysJoin ||
            shouldJoinWrappedTocTitle(
              pending.title,
              first.title,
              first.tocPage,
            )
          : isTocSectionLabelTitle(pending.title));
      if (attach || wrap) {
        const joined = accumulateWrappedTitleJoin(
          pending.title,
          pending.titleAlts,
          first.title,
          first.titleAlts,
        );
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
      pendingBarWrap = false;
    }
    if (pending) {
      push(pending);
      pending = null;
      pendingAlwaysJoin = false;
      pendingBarWrap = false;
    }
    const last = lineEntries[lineEntries.length - 1];
    const lastIsLabelOnly = Boolean(last && isTocSectionLabelTitle(last.title));
    // ┃ 목록 줄이 ┃ 없이 끝나면 끝 항목이 다음 줄로 이어질 수 있다(「…신입을 맞」 / 「이하다 | …」)
    const barWrap =
      !joinAcrossLines &&
      !heading &&
      TOC_BAR_SPLIT.test(line) &&
      !TOC_BAR_SPLIT.test(line.trim().slice(-1)) &&
      lineEntries.length > 1;
    if (last && last.tocPage == null && (!heading || lastIsLabelOnly)) {
      if (joinAcrossLines || lastIsLabelOnly || barWrap) {
        pendingAlwaysJoin =
          TOC_BAR_SPLIT.test(line) || lineEntries.length > 1 || lastIsLabelOnly;
        pendingBarWrap = barWrap;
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
export function isTocBoardLabelTitle(title) {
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
  // ♥ 목차줄에서 뽑은 꼭지는 길이·쉼표와 상관없이 목차 항목이다
  if (entry.tocListItem) return true;
  if (entry.tocPage != null) return true;
  if (isTocStructureTitle(entry.title)) return true;
  // 「I. …」「1. …」「(1) …」처럼 번호로 시작하는 줄은 쪽수가 없어도 목차 줄이다
  if (isNumberedTocShape(t)) return true;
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
 * @param {string} tocBodyText
 */
export function hasTocBodyEntries(tocBodyText) {
  return parseTocBodyText(tocBodyText).length > 0;
}
