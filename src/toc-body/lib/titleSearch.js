/**
 * 본문에서 목차 제목 찾기 — 찾기 패턴 만들기, 제목 줄·큰 글씨에서 찾기, 비슷한 제목 찾기, PDF 개요와 맞추기.
 */
import { escapeRegex } from '../../lib/compoundPatternCommon.js';
import {
  collectTitleLineCandidates,
  getTextItemFontSize,
} from '../../lib/pdfHeadingExtract.js';
import { buildLineChains, isStandaloneTitleAt } from './titleLine.js';
import {
  isContentSymbolRun,
  romanToAscii,
  TITLE_SYMBOL_CLASS,
  titleLooseKey,
  titleNotationKey,
  UNICODE_ROMAN_TO_ASCII,
} from './titleNotation.js';
import {
  TOC_MISMATCH_SIMILARITY_THRESHOLD,
  normalizeCompareText,
  tocTitleSimilarity,
} from './titleCompare.js';
import { classifyTocTitle } from './titleJudge.js';
import {
  PART_ONLY_LINE_RE,
  instancePartCore,
  isPartNumeralToken,
  partNumeralCanonical,
  partTitleCore,
} from './tocEntries.js';

/** @typedef {import('./tocBodyCheck.js').TocBodyEntry} TocBodyEntry */
/** @typedef {import('./tocBodyCheck.js').TocBodyStatus} TocBodyStatus */
/** @typedef {import('./tocBodyCheck.js').PdfHeadingLine} PdfHeadingLine */

/** 목차 제목 — 단어(어절) 사이: 공백·줄바꿈 1칸 이상 */
const TOC_TITLE_FLEX_SPACE = String.raw`(?:[ \t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]+|[\r\n])+`;

/** 같은 어절 안 음절 사이: 붙어 있거나(PDF 한 덩어리) 줄바꿈으로 쪼개진 경우 모두 */
const TOC_SYLLABLE_GAP = String.raw`(?:[ \t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]|[\r\n])*`;

const OUTLINE_MATCH_THRESHOLD = 0.88;

const OUTLINE_HINT_THRESHOLD = 0.72;

/** 목차·본문 제목이 이 비율 이상 같으면 누락이 아니라 불일치 예상 */
export const TOC_NEAR_TITLE_SIMILARITY = 0.6;

/**
 * @param {string} title
 * @param {import('../../lib/ruleEngine.js').MatchInstance[]} instances
 * @returns {import('../../lib/ruleEngine.js').MatchInstance | null}
 */
export function pickTocInstance(title, instances, status) {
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
    const ascii = escapeRegex(romanToAscii(core));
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
    // 낱말 안의 가운뎃점은 종류(·ㆍ・•)가 달라도 같은 표시로 찾는다
    const pattern = [...token]
      .map((c) => (/[·ㆍ・•]/u.test(c) ? '[·ㆍ・•]' : escapeRegex(c)))
      .join(TOC_SYLLABLE_GAP);
    return `${pattern}\\.?`;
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
  String.raw`(?:[와과]\s*|[·ㆍ•・/]\s*|[,，]\s*)`;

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
export function buildTitleSearchRegex(title) {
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
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {RegExp} re
 * @param {number} [maxCount]
 */
function findTitleInstances(pages, re, maxCount = 1) {
  /** @type {import('../../lib/ruleEngine.js').MatchInstance[]} */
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
  /** @type {import('../../lib/ruleEngine.js').MatchInstance[]} */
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
 * @returns {import('../../lib/ruleEngine.js').MatchInstance[]}
 */
export function findFirstValidTitleOnPages(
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

  /** @type {import('../../lib/ruleEngine.js').MatchInstance[]} */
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
  /** @type {{ inst: import('../../lib/ruleEngine.js').MatchInstance, score: number }[]} */
  const titleLines = [];
  /** @type {import('../../lib/ruleEngine.js').MatchInstance | null} */
  let firstValid = null;
  const wantStrict = normalizeCompareText(title);
  /** @param {import('../../lib/ruleEngine.js').MatchInstance} inst @param {number} fs */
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
 * @returns {import('../../lib/ruleEngine.js').MatchInstance | null}
 */
export function findSimilarTitleInstance(page, title, headingLines) {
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
 * @param {import('../../lib/ruleEngine.js').MatchInstance} inst
 */
export function matchedTextIsWholeLine(page, inst) {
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
export function tocCompactKey(text) {
  return String(text ?? '').replace(/[\s│｜┃|]+/gu, '');
}

/** 본문 제목 줄에 목차보다 더 붙은 글자 — 이보다 길면 제목이 아니라 문장으로 본다 */
const BODY_TITLE_EXTRA_MAX = 8;

/**
 * 찾은 제목이 줄 맨 앞에서 시작하는데 같은 줄에 글자가 더 이어지면(목차 「바다」 / 본문 「바다풍경」)
 * 목차 쪽 글자와 본문 줄 전체를 돌려준다. 문장(마침표·쉼표)이나 긴 덧붙임은 본문 언급으로 보고 null.
 * @param {import('../../lib/pdfService.js').PageData | undefined} page
 * @param {import('../../lib/ruleEngine.js').MatchInstance} inst
 * @returns {{ toc: string, body: string } | null}
 */
export function findBodyTitleExtension(page, inst) {
  if (!page || !inst?.matchedText) return null;
  const src = String(page.text ?? '');
  const end = sourceEndOfMatch(src, inst.index, inst.matchedText);
  // 찾은 제목이 그 위치 글과 실제로 맞지 않으면(펼침면 글 섞임 등) 덧말을 따지지 않는다
  if (end < 0) return null;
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
 * 찾은 글자가 원문에서 끝나는 자리.
 * 두 줄 제목은 원문에 「침팬지와 ⏎장난감」처럼 줄 끝 빈칸까지 있지만 찾은 글자는 「침팬지와 장난감」이라
 * 길이만 더하면 끝이 모자란다. 빈칸을 건너뛰며 글자를 하나씩 맞춰 끝을 잡는다(못 맞추면 길이로).
 * @param {string} src
 * @param {number} index
 * @param {string} matched
 */
function sourceEndOfMatch(src, index, matched) {
  let pos = index;
  for (const ch of matched) {
    if (/\s/u.test(ch)) continue;
    while (pos < src.length && /\s/u.test(src[pos])) pos += 1;
    if (src[pos] !== ch) return -1;
    pos += 1;
  }
  return pos;
}

/**
 * 찾은 글자 첫 조각의 글씨 크기
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('../../lib/ruleEngine.js').MatchInstance} inst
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
 * @returns {{ inst: import('../../lib/ruleEngine.js').MatchInstance, fs: number } | null}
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
  // 제목 줄이 목차 제목 + 붙은 글자 몇 개(목차 「폭력」 / 본문 「폭력성」) — 그 줄을 본문 제목으로 찾는다
  const wantKey = titleLooseKey(title);
  for (const chain of chains) {
    // 짧은 제목(「지배」 ⊂ 「지배성과」)은 다른 낱말일 수 있어 보지 않는다
    if (!chain.large || wantKey.length < 4) continue;
    // 띄어쓰기·기호는 빼고 견준다(「제8장 폭력성」 ⊃ 「제 8 장 폭력」)
    let cut = -1;
    for (let i = 1; i <= chain.text.length; i += 1) {
      const key = titleLooseKey(chain.text.slice(0, i));
      if (key === wantKey) {
        cut = i;
        break;
      }
      if (key.length > wantKey.length || !wantKey.startsWith(key)) break;
    }
    if (cut < 0) continue;
    const head = chain.text.slice(0, cut);
    const rest = chain.text.slice(cut);
    if (!/^[\p{L}]+$/u.test(rest) || rest.length > Math.min(BODY_TITLE_EXTRA_MAX, wantKey.length / 2)) continue;
    // 본문 제목은 줄 전체(「제8장 폭력성」)로 보인다 — 목차와 글자가 달라 불일치(이표기)
    const inst = make(chain.text, chain.firstItemIndex, chain.itemIndexes);
    if (!inst || !head) continue;
    return { inst, fs: chain.fs };
  }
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
 * @param {import('../../lib/ruleEngine.js').MatchInstance[]} found
 * @param {import('../../lib/pdfService.js').PageData[]} searchPages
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
