/**
 * 맞춤법 검수가 끝난 결과에서 쪽번호·머리말·바닥글·글꼴 깨진 줄 안의 지적을 뺀다.
 * 줄 분류는 페이지 경계 이음과 같은 것을 쓴다(pageBoundaryWordJoin). page.text·오프셋은 바꾸지 않는다.
 * 매칭 로직(ruleEngine·cautionRules)은 건드리지 않는다.
 * @see project-docs/page-boundary-word-join-2026-11-30.md
 */
import {
  classifyJoinLine,
  collectChromeKeys,
  linesForJoinPage,
  medianBodyFontH,
  yExtent,
} from './pageBoundaryWordJoin.js';
import { normalizeTxtLineKey } from './pdfTxtBodyClean.js';

const NON_BODY_KINDS = new Set(['page-number', 'chrome']);

/** 「!」+한글 음절이 한 줄에 2번 이상. */
const BANG_HANGUL_RE = /![가-힣]/g;
/** ❶~❿ · ㉠~㉻ · 합용 원(U+20DD) — PDF 글꼴 깨짐 표지. */
const GARBLED_MARK_RE = /[❶-❿㉠-㉻\u20DD]/u;

/**
 * PDF 글꼴이 깨져 읽히는 줄인가. 지우지 않고 검수 결과에서만 건너뛴다.
 * @param {string} line
 */
export function isGarbledProofreadLine(line) {
  const s = String(line ?? '');
  if (!s) return false;
  BANG_HANGUL_RE.lastIndex = 0;
  const bangHangul = s.match(BANG_HANGUL_RE);
  if ((bangHangul?.length ?? 0) >= 2) return true;
  return GARBLED_MARK_RE.test(s);
}

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @returns {Map<number, Set<string>>} 쪽번호 → 쪽번호·머리말·바닥글 줄의 정규화 키
 */
export function collectNonBodyLineKeysByPage(pages) {
  const ready = [];
  for (const page of pages ?? []) {
    const lines = linesForJoinPage(page);
    if (lines) ready.push({ page, lines });
  }
  const chromeKeys = collectChromeKeys(
    ready.map(({ page, lines }) => ({ pageNum: page.pageNum, lines })),
  );
  /** @type {Map<number, Set<string>>} */
  const out = new Map();
  for (const { page, lines } of ready) {
    if (!lines.every((l) => Number.isFinite(l?.y) && Number.isFinite(l?.fontH))) {
      continue;
    }
    const ext = yExtent(lines);
    const ctx = {
      ...ext,
      medianFont: medianBodyFontH(lines, ext.yMin, ext.yMax),
      chromeKeys,
    };
    /** @type {Set<string>} */
    const keys = new Set();
    for (const line of lines) {
      if (!NON_BODY_KINDS.has(classifyJoinLine(line, ctx))) continue;
      const key = normalizeTxtLineKey(line.text);
      if (key) keys.add(key);
    }
    if (keys.size) out.set(page.pageNum, keys);
  }
  return out;
}

/** 면주 비교용 — joinLines는 띄어 쓰고 page.text는 붙여 쓸 수 있다. */
function compactNonBodyKey(text) {
  return normalizeTxtLineKey(text).replace(/\s+/gu, '');
}

/**
 * page.text 한 줄이 쪽번호·머리말·바닥글 줄에 속하는가.
 * 항목 줄(`468 세이노의 가르침`)이 page.text에서는 `468`·`의 가르침`처럼 쪼개질 수 있어
 * 줄 전체가 같거나, 줄 전체가 그 바닥글 줄 안에 통째로 들어 있을 때만 본다.
 * 공백만 다른 면주(`겉과 속을` vs `겉과속을`)도 같은 줄로 본다.
 * @param {string} part
 * @param {Set<string>} keys
 */
function isNonBodyPart(part, keys) {
  const key = normalizeTxtLineKey(part);
  if (!key) return false;
  if (keys.has(key)) return true;
  const compact = compactNonBodyKey(key);
  for (const k of keys) {
    if (k.length > key.length && k.includes(key)) return true;
    const kc = compactNonBodyKey(k);
    if (!kc) continue;
    if (kc === compact) return true;
    if (kc.length > compact.length && kc.includes(compact)) return true;
  }
  return false;
}

/**
 * @param {string} text
 * @param {Set<string>} keys
 * @returns {{ start: number, end: number }[]}
 */
function nonBodyRanges(text, keys) {
  const ranges = [];
  let start = 0;
  for (const part of String(text ?? '').split('\n')) {
    const end = start + part.length;
    if (isNonBodyPart(part, keys) || isGarbledProofreadLine(part)) {
      ranges.push({ start, end });
    }
    start = end + 1;
  }
  return ranges;
}

/**
 * TXT처럼 줄 y·fontH가 없어도 글꼴 깨진 줄 구간을 모은다.
 * @param {string} text
 * @returns {{ start: number, end: number }[]}
 */
function garbledRanges(text) {
  const ranges = [];
  let start = 0;
  for (const part of String(text ?? '').split('\n')) {
    const end = start + part.length;
    if (isGarbledProofreadLine(part)) ranges.push({ start, end });
    start = end + 1;
  }
  return ranges;
}

/**
 * 쪽번호·머리말·바닥글 줄 키에서 그 쪽의 쪽번호를 모은다.
 * 앞 쪽수(`152 베이비 위스퍼 골드`)와 뒤 쪽수(`3장. 유동식 153`)를 본다.
 * @param {Set<string>} keys
 * @returns {Set<string>}
 */
function folioNumbersOf(keys) {
  const out = new Set();
  for (const k of keys) {
    const lead = k.match(/^(\d+)\s/u);
    if (lead) out.add(lead[1]);
    const trail = k.match(/\s(\d+)$/u);
    if (trail) out.add(trail[1]);
  }
  return out;
}

/**
 * 지적이 시작하는 줄이 쪽번호 숫자 하나뿐인 줄이고, 그 숫자가 이 쪽 쪽번호인가.
 * 예: `152 ` 다음 줄 `만 괄약근…`에서 `152 \n만`처럼 쪽번호에서 시작하는 지적만 본다.
 * 본문 줄의 `2\n백`처럼 쪽번호가 아닌 숫자는 해당하지 않는다.
 * @param {string} text
 * @param {number} start
 * @param {Set<string>} folios
 */
function startsOnFolioOnlyLine(text, start, folios) {
  const src = String(text ?? '');
  const lineStart = src.lastIndexOf('\n', start - 1) + 1;
  const nl = src.indexOf('\n', start);
  const lineEnd = nl === -1 ? src.length : nl;
  const m = src.slice(lineStart, lineEnd).match(/^\s*(\d+)\s*$/u);
  return Boolean(m) && folios.has(m[1]);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./pdfService.js').PageData[]} pages
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function pruneSpellingHitsOnNonBodyLines(groups, pages) {
  const list = Array.isArray(groups) ? groups : [];
  if (!list.some((g) => g?.instances?.length)) return list;
  const keysByPage = collectNonBodyLineKeysByPage(pages);
  const pageByNum = new Map((pages ?? []).map((p) => [p.pageNum, p]));
  /** @type {Map<number, { start: number, end: number }[]>} */
  const rangeCache = new Map();
  const rangesOf = (pageNum) => {
    if (rangeCache.has(pageNum)) return rangeCache.get(pageNum);
    const keys = keysByPage.get(pageNum);
    const page = pageByNum.get(pageNum);
    const ranges = page
      ? keys
        ? nonBodyRanges(page.text, keys)
        : garbledRanges(page.text)
      : [];
    rangeCache.set(pageNum, ranges);
    return ranges;
  };
  const inNonBody = (inst) => {
    if (inst?.pageBoundaryJoin) return false;
    const start = Number(inst?.index);
    if (!Number.isFinite(start)) return false;
    const end = start + String(inst?.matchedText ?? '').length;
    if (rangesOf(inst.pageNum).some((r) => start >= r.start && end <= r.end)) {
      return true;
    }
    const keys = keysByPage.get(inst.pageNum);
    const page = pageByNum.get(inst.pageNum);
    if (!keys || !page) return false;
    return startsOnFolioOnlyLine(page.text, start, folioNumbersOf(keys));
  };
  return list.flatMap((g) => {
    const instances = g?.instances ?? [];
    if (!instances.length) return [g];
    const kept = instances.filter((inst) => !inNonBody(inst));
    if (kept.length === instances.length) return [g];
    return kept.length ? [{ ...g, instances: kept }] : [];
  });
}
