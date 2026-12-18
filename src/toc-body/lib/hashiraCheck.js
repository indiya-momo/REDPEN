/**
 * 면주(하시라) — 본문 쪽 가장자리 장 표시가 기대 장·목차 제목과 맞는지.
 * 목차 제목 찾기(runTocBodyCheck)와 분리. 검수 훅에서 결과를 붙인다.
 */
import { getTextItemFontSize } from './pdfHeadingExtract.js';
import {
  filterPagesForTocBodyCheck,
  parseTocBodyEntries,
  parseTocBodyExcludePages,
  pagesMatchingTocRange,
  resolveTocBodySearchStart,
  selectTocListingEntries,
  startsWithTocSectionLabel,
  tocSectionLabelPrefix,
} from './tocBodyCheck.js';
import {
  buildPrintPageIndex,
  getPrintStamp,
  printPageAtX,
} from './printPageIndex.js';
import { romanToAscii } from './titleNotation.js';

/** @typedef {'absent' | 'chapter' | 'text'} HashiraIssue */
/** @typedef {import('./tocBodyCheck.js').TocBodyGroup} TocBodyGroup */

const EDGE_LINE_SLACK = 3;
/** 같은 높이라도 가로로 이만큼 떨어지면 다른 줄 */
const EDGE_X_GAP = 40;
const PAGE_NUM_ONLY_RE = /^\s*\d{1,4}\s*$/u;
const PAGE_PAIR_ONLY_RE =
  /^\s*\d{1,4}\s*[•·・∙\-–—|/]\s*\d{1,4}\s*$/u;
const TRAILING_PAGE_RE =
  /(?:\s|[•·・∙\-–—|/])*\d{1,4}\s*$/u;
const LEADING_PAGE_RE =
  /^\d{1,4}(?:\s|[•·・∙\-–—|/])+(?=\D)/u;

/**
 * @param {string} text
 */
function normSpace(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactHashiraText(text) {
  return romanToAscii(String(text ?? '').replace(/\s+/g, '')).toUpperCase();
}

/**
 * @param {string} a
 * @param {string} b
 */
function sameText(a, b) {
  const na = normSpace(a);
  const nb = normSpace(b);
  if (na === nb) return true;
  // PDF가 면주 띄어를 전부 붙여 뽑은 경우, 이름표와 제목 사이 장식(◆ 등)
  const bare = (x) => x.replace(HASHIRA_ORNAMENT_RE, '').replace(/\s+/g, '');
  return bare(na) === bare(nb);
}

/**
 * 펼침면 좌우 나눔 — 장 전체 글 가운데(가장자리만 쓰면 한쪽 면주·쪽수에 끌림)
 * @param {import('../../lib/pdfService.js').PageData} page
 */
function pageContentMidX(page) {
  const items = (page.items ?? []).filter((it) => it.str?.trim());
  if (!items.length) return null;
  const xs = items.map((it) => it.transform?.[4] ?? 0);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * @param {string} a
 * @param {string} b
 */
function sameLabel(a, b) {
  return (
    normSpace(a).replace(/\s+/g, '').toLowerCase() ===
    normSpace(b).replace(/\s+/g, '').toLowerCase()
  );
}

/** @typedef {'named' | 'bu' | 'jang' | 'other'} HashiraKind */
/** @typedef {{
 *   title: string,
 *   label: string,
 *   kind: HashiraKind,
 *   start: number,
 *   end: number | null,
 *   tocPage: number,
 * }} HashiraRange */

/**
 * 면주용 이름표 — 「가장」「~성과장」처럼 숫자 없는 ~장 오탐 제외
 * @param {string} text
 */
export function hashiraLabelPrefix(text) {
  const p = tocSectionLabelPrefix(text);
  if (!p) return '';
  if (/^(?:추천사|프롤로그|에필로그|주|참고한\s*책)$/iu.test(p)) return p;
  if (/[0-9０-９Ⅰ-ⅫIVXLCDM]/u.test(p)) return p;
  if (/^(?:PART|CHAPTER|CHAPER|APPENDIX|부록)/i.test(p)) return p;
  return '';
}

/**
 * @param {string} title
 * @returns {HashiraKind}
 */
export function hashiraSectionKind(title) {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^PART\b/i.test(t)) return 'bu';
  if (/^(?:CHAPTER|CHAPER)\b/i.test(t)) return 'jang';
  const p = hashiraLabelPrefix(title) || tocSectionLabelPrefix(title);
  if (!p) return 'other';
  if (/부$/u.test(p) || /^PART\b/i.test(p)) return 'bu';
  if (/장$/u.test(p) || /^CHAPTER\b/i.test(p) || /^CHAPER\b/i.test(p)) {
    return 'jang';
  }
  if (/편$/u.test(p)) return 'other';
  return 'named';
}

/**
 * 머리말·감사의 말·찾아보기처럼 이름표 없이 오는 책 앞뒤 차례.
 * 목차에 쪽이 있으면 이름표 구간(named)으로 둔다 — 마지막 장이 책 끝까지 늘어나지 않게.
 */
const BOOK_MATTER_LEAD_RE =
  /^(?:추천(?:의\s*)?(?:글|말)|추천사|머리말|머리글|들어가(?:며|는\s*(?:글|말))|서문|서론|프롤로그|에필로그|맺음말|나가(?:며|는\s*(?:글|말))|나오(?:며|는\s*(?:글|말))|마치(?:며|는\s*(?:글|말))|감사(?:의\s*)?(?:글|말)|옮긴이(?:의\s*)?(?:글|말)|역자\s*후기|해제|주석|미주|주|부록|참고\s*문헌|참고한\s*책|찾아보기|색인)(?=$|[\s:：·])/u;

/**
 * @param {string} title
 * @returns {string} 앞뒤 차례 이름(「부록: …」이면 「부록」). 아니면 빈 문자열.
 */
export function bookMatterLabel(title) {
  const t = normSpace(title);
  const m = t.match(BOOK_MATTER_LEAD_RE);
  return m ? m[0].trim() : '';
}

/** 면주에서 이름표와 제목 사이 장식(「제 1 장 ◆ 산책」) — 비교할 때 뺀다 */
const HASHIRA_ORNAMENT_RE = /[◆◇■□●○◎★☆▪▫•∙・|│｜]/gu;

/**
 * 숫자 없는 한글 이름표(입문편·○○장) 뒤에 띄어쓰기·마침표 없이 글자가 이어지면 낱말의 일부
 * @param {string} title
 * @param {string} label
 */
function isWordEndingLikeLabel(title, label) {
  if (!/^[가-힣]{1,6}[편장]$/u.test(label)) return false;
  const after = normSpace(title).slice(label.length);
  return after !== '' && !/^[\s.:：]/u.test(after);
}

function isPartHeadingTitle(title) {
  return /^PART\b/i.test(String(title ?? '').replace(/\s+/g, ' ').trim());
}

function buMatchOnBlob(bu, blob) {
  const lab = compactHashiraText(bu.label);
  const restStart = bu.title.indexOf(bu.label);
  const titleRest = compactHashiraText(
    restStart >= 0 ? bu.title.slice(restStart + bu.label.length) : bu.title,
  );
  const roman = lab.replace(/^(PART|CHAPTER|CHAPER)/i, '');
  const restHead = titleRest.slice(0, Math.min(6, titleRest.length));
  const hitLabel = lab.length >= 2 && blob.includes(lab);
  const hitTitle = titleRest.length >= 2 && blob.includes(restHead);
  const hitRomanTitle =
    roman.length >= 1 &&
    restHead.length >= 2 &&
    blob.includes(`${roman}${restHead}`);
  const shortPage = blob.length < 80;
  const strong = hitRomanTitle || (hitLabel && hitTitle);
  const weak = !strong && shortPage && hitTitle;
  return { strong, weak };
}

/**
 * 본문에서 「N부」제목면(보통 펼침 두 쪽) 시작 인쇄 쪽
 * @param {{ title: string, label: string }[]} buEntries
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @returns {Map<string, number>} label → start print page
 */
export function findBuTitleStartPages(buEntries, pages, index) {
  /** @type {Map<string, number>} */
  const found = new Map();
  if (!buEntries.length || !pages?.length) return found;

  for (const bu of buEntries) {
    let strong = null;
    let weak = null;
    for (const page of pages) {
      const blob = compactHashiraText(page.text ?? '');
      if (!blob) continue;
      const hit = buMatchOnBlob(bu, blob);
      if (!hit.strong && !hit.weak) continue;
      const stamp = getPrintStamp(index, page.pageNum);
      const print = stamp.printStart;
      if (hit.strong) {
        if (strong == null || print < strong) strong = print;
      } else if (weak == null || print < weak) {
        weak = print;
      }
    }
    const start = strong ?? weak;
    if (start == null) continue;
    found.set(bu.title, start);
    if (bu.label && !found.has(bu.label)) found.set(bu.label, start);
  }
  return found;
}

/**
 * 쪽 없는 부 다음에 적힌 첫 목차 쪽
 * @param {{ title: string, tocPage?: number | null }[]} entries
 * @param {string} title
 */
function nextTocPageAfterTitle(entries, title) {
  const i = (entries ?? []).findIndex((e) => normSpace(e.title) === title);
  if (i < 0) return null;
  for (let j = i + 1; j < entries.length; j += 1) {
    const n = entries[j].tocPage;
    if (n != null && Number.isFinite(n)) return Math.floor(n);
  }
  return null;
}

/**
 * 쪽 없는 장 앞에 적힌 마지막 목차 쪽
 * @param {{ title: string, tocPage?: number | null }[]} entries
 * @param {string} title
 */
function prevTocPageBeforeTitle(entries, title) {
  const i = (entries ?? []).findIndex((e) => normSpace(e.title) === title);
  for (let j = i - 1; j >= 0; j -= 1) {
    const n = entries[j].tocPage;
    if (n != null && Number.isFinite(n)) return Math.floor(n);
  }
  return null;
}

/**
 * 장 표제면: 앞 목차 쪽 뒤 ~ 첫 절 쪽 사이에서 장 이름표와 제목이 함께 있는 마지막 쪽.
 * (머리말이 「제1장」을 말해도 표제면이 첫 절에 더 가깝다)
 * @param {{ title: string, label: string }} jang
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @param {number} after
 * @param {number} upTo
 * @returns {number | null}
 */
function findJangOpenerPage(jang, pages, index, after, upTo) {
  let strong = null;
  let weak = null;
  for (const page of pages) {
    const print = getPrintStamp(index, page.pageNum).printStart;
    if (!(print > after && print <= upTo)) continue;
    const blob = compactHashiraText(page.text ?? '');
    if (!blob) continue;
    const hit = buMatchOnBlob(jang, blob);
    if (hit.strong) {
      if (strong == null || print > strong) strong = print;
    } else if (hit.weak && (weak == null || print > weak)) {
      weak = print;
    }
  }
  return strong ?? weak;
}

/**
 * 목차 이름표 + 부 제목면 → 시작·끝 구간 리스트
 * @param {import('./tocBodyCheck.js').TocBodyEntry[] | { title: string, tocPage: number | null }[]} entries
 * @param {import('../../lib/pdfService.js').PageData[]} [pages]
 * @param {import('./printPageIndex.js').PrintPageIndex} [index]
 * @returns {HashiraRange[]}
 */
export function buildHashiraChapterRanges(entries, pages = [], index = null) {
  /** @type {{ title: string, label: string, kind: HashiraKind, start: number | null }[]} */
  const raw = [];
  /** @type {{ title: string, label: string }[]} */
  const buNeedStart = [];
  /** @type {{ title: string, label: string }[]} */
  const jangNeedStart = [];

  for (const e of entries ?? []) {
    const title = normSpace(e.title);
    if (!title) continue;
    const hasPage = e.tocPage != null && Number.isFinite(e.tocPage);
    if (!startsWithTocSectionLabel(title) && !isPartHeadingTitle(title)) {
      const matter = bookMatterLabel(title);
      if (matter && hasPage && !(matter === '주' && title !== matter)) {
        raw.push({ title, label: matter, kind: 'named', start: Math.floor(e.tocPage) });
      }
      continue;
    }
    const kind = hashiraSectionKind(title);
    const label = tocSectionLabelPrefix(title) || title;
    // 「바닷가시장이란」「시장에」처럼 「…장」「…편」으로 끝나는 낱말이 이어지면 이름표가 아니다
    if (isWordEndingLikeLabel(title, label)) continue;
    // 「주」는 그 한 글자만 있을 때 이름표(「주 5일제 근무…」는 소제목)
    if (/^주$/u.test(label) && title !== label) continue;
    if (hasPage) {
      raw.push({ title, label, kind, start: Math.floor(e.tocPage) });
    } else if (kind === 'bu') {
      buNeedStart.push({ title, label });
    } else if (kind === 'jang') {
      jangNeedStart.push({ title, label });
    }
  }

  // 쪽 없는 장(「제1장 산책」 다음 줄에 절 제목과 쪽) — 장 표제면은 첫 절 쪽 바로 앞
  for (const jang of jangNeedStart) {
    const next = nextTocPageAfterTitle(entries, jang.title);
    const prev = prevTocPageBeforeTitle(entries, jang.title);
    const opener =
      pages?.length && index && next != null
        ? findJangOpenerPage(jang, pages, index, prev ?? -Infinity, next)
        : null;
    const start = opener ?? next;
    if (start == null) continue;
    raw.push({ title: jang.title, label: jang.label, kind: 'jang', start });
  }

  if (buNeedStart.length) {
    const starts =
      pages?.length && index
        ? findBuTitleStartPages(buNeedStart, pages, index)
        : new Map();
    let prevStart = -Infinity;
    for (const bu of buNeedStart) {
      const next = nextTocPageAfterTitle(entries, bu.title);
      const bodyStart = starts.get(bu.title) ?? starts.get(bu.label);
      let start = bodyStart ?? next;
      if (start != null && start <= prevStart) {
        start = next != null && next > prevStart ? next : null;
      }
      if (start == null) continue;
      raw.push({
        title: bu.title,
        label: bu.label,
        kind: 'bu',
        start,
      });
      prevStart = start;
    }
  }

  raw.sort(
    (a, b) =>
      (a.start ?? 0) - (b.start ?? 0) || a.title.localeCompare(b.title, 'ko'),
  );

  /** @type {HashiraRange[]} */
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    if (cur.start == null) continue;
    let end = null;
    for (let j = i + 1; j < raw.length; j++) {
      const n = raw[j];
      if (n.start == null) continue;
      const cuts =
        cur.kind === 'named'
          ? n.kind === 'named' || n.kind === 'bu' || n.kind === 'jang'
          : cur.kind === 'bu'
            ? n.kind === 'bu' || n.kind === 'named'
            : cur.kind === 'jang'
              ? n.kind === 'jang' || n.kind === 'bu' || n.kind === 'named'
              : true;
      if (cuts) {
        if (n.start <= cur.start) continue;
        end = n.start - 1;
        break;
      }
    }
    out.push({
      title: cur.title,
      label: cur.label,
      kind: cur.kind,
      start: cur.start,
      end,
      tocPage: cur.start,
    });
  }
  return out;
}

/**
 * 목차 인쇄 쪽 직전에서 구간을 끊는다 (예: 프롤로그 → 목차 앞).
 * @param {HashiraRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} tocSourcePages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 */
function trimRangesBeforeToc(ranges, tocSourcePages, index) {
  if (!ranges.length || !tocSourcePages?.length || !index) return ranges;
  let tocMin = Infinity;
  for (const p of tocSourcePages) {
    const stamp = getPrintStamp(index, p.pageNum);
    tocMin = Math.min(tocMin, stamp.printStart);
  }
  if (!Number.isFinite(tocMin)) return ranges;
  return ranges
    .map((r) => {
      if (r.start >= tocMin) return r;
      if (r.end != null && r.end < tocMin) return r;
      return { ...r, end: tocMin - 1 };
    })
    .filter((r) => r.end == null || r.end >= r.start);
}

/**
 * 그 쪽을 덮는 구간(표 소속). 면주 이름표가 있으면 그 급을 고르고,
 * 없으면 장 > 도비라 > 부 > 이름표. 편집배열표 ranges(도비라·gap 포함)도 받는다.
 * @param {HashiraRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 */
export function expectedHashiraChapter(ranges, printPage, foundHashira = null) {
  const covering = ranges.filter(
    (r) =>
      r.kind !== 'gap' &&
      r.start <= printPage &&
      (r.end == null || printPage <= r.end),
  );
  if (!covering.length) return null;

  if (foundHashira) {
    const fl = hashiraLabelPrefix(foundHashira);
    if (fl) {
      // 같은 이름표여도 장·부를 도비라보다 먼저 — 도비라 면주 「2부 무엇이…」는
      // 「2부 도비라」가 아니라 부 제목과 비교한다.
      const byLabel =
        covering.find((r) => r.kind === 'jang' && sameLabel(r.label, fl)) ??
        covering.find((r) => r.kind === 'bu' && sameLabel(r.label, fl)) ??
        covering.find((r) => sameLabel(r.label, fl));
      if (byLabel) return byLabel;
    }
  }

  const pick =
    covering.filter((r) => r.kind === 'jang').at(-1) ??
    covering.filter((r) => r.kind === 'dovira').at(-1) ??
    covering.filter((r) => r.kind === 'bu').at(-1) ??
    covering.filter((r) => r.kind === 'named').at(-1) ??
    covering.at(-1);
  return pick ?? null;
}

/**
 * @param {{ str?: string, width?: number, transform?: number[] }} item
 */
function itemCenterX(item) {
  const x0 = item.transform?.[4] ?? 0;
  const w =
    (item.width ?? 0) > 0
      ? item.width
      : getTextItemFontSize(item) * (item.str?.length ?? 1) * 0.5;
  return x0 + w / 2;
}

/**
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {{ text: string, x: number, y: number }[]}
 */
export function readEdgeLines(page) {
  const items = (page.items ?? []).filter((it) => it.str?.trim());
  if (!items.length) {
    // items 없으면 text 첫·끝 줄로 폴백 (시험·텍스트만 있는 쪽)
    const lines = String(page.text ?? '')
      .split(/\r?\n/)
      .map((t) => normSpace(t))
      .filter(Boolean);
    if (!lines.length) return [];
    const edge = [];
    if (lines[0]) edge.push({ text: lines[0], x: 0, y: 1000 });
    if (lines.length > 1 && lines[lines.length - 1] !== lines[0]) {
      edge.push({ text: lines[lines.length - 1], x: 0, y: 0 });
    }
    return edge;
  }
  const ys = items.map((it) => it.transform?.[5] ?? 0);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  /** @type {{ x: number, y: number, str: string }[]} */
  const edgeItems = [];
  for (const it of items) {
    const y = it.transform?.[5] ?? 0;
    if (y > yMin + EDGE_LINE_SLACK && y < yMax - EDGE_LINE_SLACK) continue;
    edgeItems.push({ x: itemCenterX(it), y, str: it.str });
  }
  edgeItems.sort((a, b) => b.y - a.y || a.x - b.x);
  /** @type {{ text: string, x: number, y: number }[]} */
  const lines = [];
  /** @type {{ parts: string[], xs: number[], y: number } | null} */
  let cur = null;
  for (const it of edgeItems) {
    if (
      cur &&
      Math.abs(cur.y - it.y) <= EDGE_LINE_SLACK &&
      it.x - Math.max(...cur.xs) < EDGE_X_GAP
    ) {
      cur.parts.push(it.str);
      cur.xs.push(it.x);
      continue;
    }
    if (cur) {
      lines.push({
        text: normSpace(cur.parts.join('')),
        x: cur.xs.reduce((a, b) => a + b, 0) / cur.xs.length,
        y: cur.y,
      });
    }
    cur = { parts: [it.str], xs: [it.x], y: it.y };
  }
  if (cur) {
    lines.push({
      text: normSpace(cur.parts.join('')),
      x: cur.xs.reduce((a, b) => a + b, 0) / cur.xs.length,
      y: cur.y,
    });
  }
  return lines;
}

/**
 * @param {string} text
 */
function isPageNumberOnly(text) {
  const t = normSpace(text);
  return PAGE_NUM_ONLY_RE.test(t) || PAGE_PAIR_ONLY_RE.test(t);
}

/**
 * 면주 끝에 붙은 쪽 숫자만 뗀다
 * @param {string} text
 */
export function stripTrailingHashiraPage(text) {
  const t = normSpace(text);
  if (!t || isPageNumberOnly(t)) return t;
  // 쪽 번호와 면주가 한 줄로 붙어 뽑힌 경우(「41 제 1 장 ◆ 산책」) 앞 숫자도 뗀다
  const stripped = t
    .replace(TRAILING_PAGE_RE, '')
    .replace(LEADING_PAGE_RE, '')
    .trim();
  return stripped || t;
}

/**
 * @param {string} text
 * @param {string | null | undefined} expectedTitle
 */
export function isHashiraCandidate(text, expectedTitle = null) {
  const t = stripTrailingHashiraPage(text);
  if (!t || isPageNumberOnly(t)) return false;
  // 마침표로 끝나는 줄은 본문(「주 손을 아래로 … 자극한다.」) — 면주가 아니다
  if (/[.。]\s*$/u.test(t)) return false;
  if (hashiraLabelPrefix(t)) return true;
  if (expectedTitle && sameText(t, expectedTitle)) return true;
  // 이름표 없이 기대 제목의 뒤쪽만 면주에 있는 경우
  if (expectedTitle) {
    const label = tocSectionLabelPrefix(expectedTitle);
    const rest = label
      ? normSpace(expectedTitle.slice(expectedTitle.indexOf(label) + label.length))
      : expectedTitle;
    if (rest && sameText(t, rest)) return true;
  }
  // 짧은·문장 아닌 이름표 없는 가장자리 → 책 제목 후보 (판정에서 통과)
  const compact = t.replace(/\s+/g, '');
  return (
    compact.length >= 2 &&
    compact.length <= 48 &&
    !/[.。?!？]/.test(t)
  );
}

/**
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @param {(printPage: number) => string | null} expectedTitleOf
 * @returns {Map<number, string | null>} printPage → hashira or null
 */
export function readHashiraByPrintPage(page, stamp, expectedTitleOf) {
  /** @type {Map<number, string | null>} */
  const out = new Map();
  for (let p = stamp.printStart; p <= stamp.printEnd; p++) {
    out.set(p, null);
  }
  const edges = readEdgeLines(page);
  const mid =
    stamp.printStart === stamp.printEnd
      ? null
      : stamp.splitX ?? pageContentMidX(page);

  for (const edge of edges) {
    const print =
      stamp.printStart === stamp.printEnd
        ? stamp.printStart
        : printPageAtX(stamp, edge.x) ??
          (mid == null
            ? stamp.printStart
            : edge.x < mid
              ? stamp.printStart
              : stamp.printEnd);
    const expected = expectedTitleOf?.(print) ?? null;
    const text = stripTrailingHashiraPage(edge.text);
    if (!isHashiraCandidate(text, expected)) continue;
    // 같은 쪽: 기대 제목과 같은 면주 > 이름표 있는 쪽 > 더 긴 글(머리 「프롤로그」보다 하시라 전체)
    const prev = out.get(print);
    const textLen = text.replace(/\s+/g, '').length;
    const prevLen = prev ? prev.replace(/\s+/g, '').length : 0;
    const better =
      prev == null ||
      (expected && sameText(text, expected) && !sameText(prev, expected)) ||
      (!hashiraLabelPrefix(prev) && !!hashiraLabelPrefix(text)) ||
      textLen > prevLen;
    if (better) out.set(print, text);
  }
  return out;
}

/**
 * @param {string} hashira
 * @param {{ title: string, label: string }} expected
 * @returns {HashiraIssue | null} null = 통과
 */
export function judgeHashira(hashira, expected) {
  if (hashira == null || !normSpace(hashira)) return 'absent';
  const found = normSpace(hashira);
  const foundLabel = hashiraLabelPrefix(found);
  if (foundLabel && !sameLabel(foundLabel, expected.label)) {
    return 'chapter';
  }
  if (sameText(found, expected.title)) return null;
  const rest = normSpace(
    expected.title.slice(
      expected.title.toLowerCase().indexOf(expected.label.toLowerCase()) >= 0
        ? expected.title.indexOf(expected.label) + expected.label.length
        : 0,
    ),
  );
  if (rest && sameText(found, rest)) return null;
  // 이름표 없음 → 책 제목 등으로 보고 통과
  if (!foundLabel) return null;
  // 이름표는 맞는데 뒤가 다름
  return 'text';
}

/**
 * @param {{
 *   printPage: number,
 *   pageNum: number,
 *   issue: HashiraIssue,
 *   expected: { title: string, tocPage: number, label: string },
 *   found: string | null,
 * }[]} findings
 * @returns {TocBodyGroup[]}
 */
export function groupHashiraFindings(findings) {
  /** @type {Map<string, TocBodyGroup>} */
  const map = new Map();
  for (const f of findings) {
    if (f.issue === 'absent') continue;
    const key = `${f.issue}|${f.expected.title}`;
    let group = map.get(key);
    if (!group) {
      group = {
        find: `toc-hashira:${f.issue}:${f.expected.title}`,
        label: f.issue === 'absent' ? f.expected.title : f.found || f.expected.title,
        patternKind: 'toc-body',
        tocStatus: f.issue === 'absent' ? 'missing' : 'mismatch',
        tocLineIndex: -1,
        tocHashira: true,
        hashiraIssue: f.issue,
        tocListedPage: f.printPage,
        tocAdviceDetail:
          f.issue === 'absent'
            ? undefined
            : { toc: f.expected.title, body: f.found ?? '' },
        instances: [],
      };
      map.set(key, group);
    }
    group.instances.push({
      pageNum: f.pageNum,
      matchedText: f.found ?? '',
      startIndex: 0,
      endIndex: 0,
      printPage: f.printPage,
    });
    // 묶음 표시 쪽수는 첫 문제 쪽
    if (
      group.tocListedPage == null ||
      f.printPage < /** @type {number} */ (group.tocListedPage)
    ) {
      group.tocListedPage = f.printPage;
    }
  }
  return [...map.values()].sort(
    (a, b) => (a.tocListedPage ?? 0) - (b.tocListedPage ?? 0),
  );
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null} [bodyStartPage]
 * @param {unknown} [excludePdfTocPages]
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 * @param {{ ranges?: HashiraRange[] }} [options]
 * @returns {TocBodyGroup[]}
 */
export function runHashiraCheck(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  options = {},
) {
  const parsed = parseTocBodyEntries(tocBodyText, {
    joinAcrossLines: options.joinAcrossLines,
  });
  const entries = (
    parseTocBodyExcludePages(excludePdfTocPages).size > 0
      ? selectTocListingEntries(parsed)
      : parsed
  );
  if (!pages?.length) return [];

  const index = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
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

  // 편집배열표 ranges가 있으면 그대로 쓴다 (표가 기준). 없으면 여기서 만든다.
  const ranges = Array.isArray(options?.ranges) && options.ranges.length
    ? options.ranges
    : trimRangesBeforeToc(
        buildHashiraChapterRanges(entries, searchPages, index),
        tocSourcePages,
        index,
      );
  if (!ranges.length) return [];

  /** @type {{ printPage: number, pageNum: number, issue: HashiraIssue, expected: HashiraRange, found: string | null }[]} */
  const findings = [];

  for (const page of searchPages) {
    const stamp = getPrintStamp(index, page.pageNum);
    const byPrint = readHashiraByPrintPage(page, stamp, (printPage) => {
      const exp = expectedHashiraChapter(ranges, printPage);
      return exp?.title ?? null;
    });
    for (const [printPage, found] of byPrint) {
      const expected = expectedHashiraChapter(ranges, printPage, found);
      if (!expected) continue;
      const issue = judgeHashira(found, expected);
      if (issue == null || issue === 'absent') continue;
      findings.push({
        printPage,
        pageNum: page.pageNum,
        issue,
        expected,
        found,
      });
    }
  }

  return groupHashiraFindings(findings);
}

/**
 * 구간 리스트만 (맞춤 전 확인용)
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null} [bodyStartPage]
 * @param {unknown} [excludePdfTocPages]
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 */
export function listHashiraRanges(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
) {
  const parsed = parseTocBodyEntries(tocBodyText);
  const entries = (
    parseTocBodyExcludePages(excludePdfTocPages).size > 0
      ? selectTocListingEntries(parsed)
      : parsed
  );
  const index = buildPrintPageIndex(
    pages.map((p) => p.pageNum),
    filePageToPrintLabel,
  );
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
  return trimRangesBeforeToc(
    buildHashiraChapterRanges(entries, searchPages, index),
    tocSourcePages,
    index,
  );
}
