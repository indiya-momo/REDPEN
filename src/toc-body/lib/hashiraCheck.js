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

/** @typedef {'absent' | 'chapter' | 'text' | 'listed' | 'position' | 'missing-page'} HashiraIssue */
/** @typedef {{ text: string, v: 'top' | 'bottom', h: 'left' | 'center' | 'right' | 'unknown' }} HashiraSlot */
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
// 「Ⅰ. 바다」「2. 산책」처럼 앞에 붙은 번호
const LEADING_ENUM_RE = /^\s*([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVX]{1,5}|\d{1,2})\s*[.．]\s+(?=\S)/u;

/**
 * @param {string} text
 * @returns {{ num: string, rest: string } | null}
 */
function splitLeadingEnum(text) {
  const m = String(text ?? '').match(LEADING_ENUM_RE);
  if (!m) return null;
  return { num: romanToAscii(m[1]).toUpperCase(), rest: normSpace(text.slice(m[0].length)) };
}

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
 * @returns {{ text: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]}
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
    if (lines[0]) edge.push({ text: lines[0], x: 0, y: 1000, x0: 0, x1: 0, side: 'top' });
    if (lines.length > 1 && lines[lines.length - 1] !== lines[0]) {
      edge.push({ text: lines[lines.length - 1], x: 0, y: 0, x0: 0, x1: 0, side: 'bottom' });
    }
    return edge;
  }
  const ys = items.map((it) => it.transform?.[5] ?? 0);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  /** @type {{ x: number, x0: number, x1: number, y: number, str: string }[]} */
  const edgeItems = [];
  for (const it of items) {
    const y = it.transform?.[5] ?? 0;
    if (y > yMin + EDGE_LINE_SLACK && y < yMax - EDGE_LINE_SLACK) continue;
    const x0 = it.transform?.[4] ?? 0;
    const cx = itemCenterX(it);
    edgeItems.push({ x: cx, x0, x1: x0 + 2 * (cx - x0), y, str: it.str });
  }
  edgeItems.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  /** @type {{ text: string, x: number, y: number, x0: number, x1: number, side: 'top' | 'bottom' }[]} */
  const lines = [];
  /** @type {{ parts: string[], xs: number[], x0: number, x1: number, y: number } | null} */
  let cur = null;
  const flush = () => {
    if (!cur) return;
    lines.push({
      text: normSpace(cur.parts.join('')),
      x: (cur.x0 + cur.x1) / 2,
      y: cur.y,
      x0: cur.x0,
      x1: cur.x1,
      side: cur.y >= (yMin + yMax) / 2 ? 'top' : 'bottom',
    });
  };
  for (const it of edgeItems) {
    // 조각 끝과 다음 조각 시작 사이로 잰다 — 가운데끼리 재면 짧은 「Ⅱ」와 긴 제목이 갈린다
    if (
      cur &&
      Math.abs(cur.y - it.y) <= EDGE_LINE_SLACK &&
      it.x0 - cur.x1 < EDGE_X_GAP
    ) {
      cur.parts.push(it.str);
      cur.xs.push(it.x);
      cur.x1 = Math.max(cur.x1, it.x1);
      continue;
    }
    flush();
    cur = { parts: [it.str], xs: [it.x], x0: it.x0, x1: it.x1, y: it.y };
  }
  flush();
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
  // 앞 번호의 마침표(「Ⅰ. 바다」)는 문장 부호로 보지 않는다
  const body = splitLeadingEnum(t)?.rest ?? t;
  const compact = t.replace(/\s+/g, '');
  return (
    compact.length >= 2 &&
    compact.length <= 48 &&
    !/[.。?!？]/.test(body)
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
 * 쪽마다 면주 후보를 자리(위·아래, 왼·가운데·오른쪽)와 함께 모두 읽는다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @returns {Map<number, { slots: HashiraSlot[], hasText: boolean, hasFolio: boolean }>}
 */
export function readHashiraSlotsByPrintPage(page, stamp) {
  /** @type {Map<number, { slots: HashiraSlot[], hasText: boolean, hasFolio: boolean, lo: number, hi: number }>} */
  const out = new Map();
  for (let p = stamp.printStart; p <= stamp.printEnd; p++) {
    out.set(p, { slots: [], hasText: false, hasFolio: false, lo: Infinity, hi: -Infinity });
  }
  const single = stamp.printStart === stamp.printEnd;
  const mid = single ? null : stamp.splitX ?? pageContentMidX(page);
  /** @param {number} x */
  const printAt = (x) =>
    single
      ? stamp.printStart
      : printPageAtX(stamp, x) ??
        (mid == null || x < mid ? stamp.printStart : stamp.printEnd);

  const items = (page.items ?? []).filter((it) => it.str?.trim());
  for (const it of items) {
    const cell = out.get(printAt(itemCenterX(it)));
    if (!cell) continue;
    const x0 = it.transform?.[4] ?? 0;
    const x1 = x0 + 2 * (itemCenterX(it) - x0);
    cell.hasText = true;
    cell.lo = Math.min(cell.lo, x0);
    cell.hi = Math.max(cell.hi, x1);
  }
  if (!items.length && String(page.text ?? '').trim()) {
    for (const cell of out.values()) cell.hasText = true;
  }

  for (const edge of readEdgeLines(page)) {
    const cell = out.get(printAt(edge.x));
    if (!cell) continue;
    const text = stripTrailingHashiraPage(edge.text);
    // 쪽 번호가 있는 쪽만 본문 쪽으로 본다 (판권·도비라는 보통 쪽 번호가 없다)
    if (isPageNumberOnly(edge.text) || text !== normSpace(edge.text)) cell.hasFolio = true;
    if (!isHashiraCandidate(text, null)) continue;
    /** @type {HashiraSlot['h']} */
    let h = 'unknown';
    if (items.length && cell.hi > cell.lo) {
      const rel = (edge.x - cell.lo) / (cell.hi - cell.lo);
      h = rel < 0.35 ? 'left' : rel > 0.65 ? 'right' : 'center';
    }
    cell.slots.push({ text, v: edge.side, h });
  }
  /** @type {Map<number, { slots: HashiraSlot[], hasText: boolean, hasFolio: boolean }>} */
  const res = new Map();
  for (const [p, c] of out) {
    res.set(p, { slots: c.slots, hasText: c.hasText, hasFolio: c.hasFolio });
  }
  return res;
}

const H_WORD = { left: '왼쪽', center: '가운데', right: '오른쪽', unknown: '' };

/**
 * 「홀수쪽 위 오른쪽」
 * @param {'odd' | 'even' | 'both'} parity
 * @param {'top' | 'bottom'} v
 * @param {HashiraSlot['h']} h
 */
export function describeHashiraSlot(parity, v, h) {
  const side = parity === 'odd' ? '홀수쪽' : parity === 'even' ? '짝수쪽' : '모든 쪽';
  return [side, v === 'top' ? '위' : '아래', H_WORD[h]].filter(Boolean).join(' ');
}

/**
 * @param {string} text
 * @param {HashiraRange[]} ranges
 */
function matchesAnyRangeTitle(text, ranges) {
  const en = splitLeadingEnum(text);
  return ranges.some((r) => {
    if (r.kind === 'gap' || r.kind === 'dovira') return false;
    if (sameText(text, r.title)) return true;
    const rest = r.label
      ? normSpace(r.title.slice(r.title.indexOf(r.label) + r.label.length))
      : '';
    if (rest && sameText(text, rest)) return true;
    // 책 제목 + 부·장 제목이 한 줄(「바다 이야기 1부 산책」)인 면주
    const c = compactHashiraText(text);
    const ct = compactHashiraText(r.title);
    if (ct.length >= 4 && c.length > ct.length && c.endsWith(ct)) return true;
    // 「Ⅱ. 산책」 ↔ 「PART Ⅱ 산책」: 번호와 뒤 제목이 모두 같아야 한다
    if (en && rest && sameText(en.rest, rest)) {
      const labelNum = String(r.label ?? '').match(/([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVX]{1,5}|\d{1,3})\s*$/u);
      return !labelNum || romanToAscii(labelNum[1]).toUpperCase() === en.num.replace(/^0+/, '');
    }
    return false;
  });
}

/**
 * @template T
 * @param {T[]} list
 * @returns {T | null}
 */
function mostCommon(list) {
  /** @type {Map<T, number>} */
  const counts = new Map();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = null;
  let n = 0;
  for (const [v, c] of counts) {
    if (c > n) {
      best = v;
      n = c;
    }
  }
  return best;
}

/**
 * 찾은 면주를 종류별로 모으고(장 이름 / 늘 같은 글), 자리가 다르거나 빠진 쪽을 찾는다.
 * @param {Map<number, { pageNum: number, slots: HashiraSlot[], hasText: boolean, hasFolio?: boolean }>} byPrint
 * @param {HashiraRange[]} ranges
 * @returns {TocBodyGroup[]}
 */
export function surveyHashiraPlacement(byPrint, ranges) {
  const all = [...byPrint.keys()].sort((a, b) => a - b);
  if (!all.length) return [];
  // 쪽 번호를 대부분 읽었으면 쪽 번호 없는 쪽(판권·도비라·전면 그림)은 뺀다
  const withText = all.filter((p) => byPrint.get(p).hasText);
  const withFolio = withText.filter((p) => byPrint.get(p).hasFolio);
  const prints =
    withText.length && withFolio.length >= withText.length * 0.5 ? withFolio : all;

  /** @type {Map<string, { key: string, chapter: boolean, text: string, hits: { print: number, pageNum: number, slot: HashiraSlot }[] }>} */
  const roles = new Map();
  /** @type {Map<string, number>} */
  const textPages = new Map();
  for (const p of prints) {
    const seen = new Set();
    for (const slot of byPrint.get(p).slots) {
      const c = compactHashiraText(slot.text);
      if (seen.has(c)) continue;
      seen.add(c);
      textPages.set(c, (textPages.get(c) ?? 0) + 1);
    }
  }
  for (const p of prints) {
    const cell = byPrint.get(p);
    const used = new Set();
    for (const slot of cell.slots) {
      // 「3부」처럼 이름표만 있는 줄은 장 시작 쪽 큰 제목이다
      const onlyLabel = hashiraLabelPrefix(slot.text);
      if (
        onlyLabel &&
        /[\dⅠ-Ⅻ]|^[IVX]+$|[^A-Z][IVX]+$/u.test(compactHashiraText(onlyLabel)) &&
        compactHashiraText(onlyLabel) === compactHashiraText(slot.text)
      ) {
        continue;
      }
      const chapter =
        !!hashiraLabelPrefix(slot.text) || matchesAnyRangeTitle(slot.text, ranges);
      const c = compactHashiraText(slot.text);
      if (!chapter && (textPages.get(c) ?? 0) < 3) continue;
      const key = chapter ? 'chapter' : `fixed:${c}`;
      if (used.has(key)) continue;
      used.add(key);
      let role = roles.get(key);
      if (!role) {
        role = { key, chapter, text: slot.text, hits: [] };
        roles.set(key, role);
      }
      role.hits.push({ print: p, pageNum: cell.pageNum, slot });
    }
  }

  /** @param {{ print: number }} h */
  const parityOf = (h) => (h.print % 2 ? 'odd' : 'even');
  /**
   * 홀수쪽·짝수쪽이 둘 다 넉넉하면(각 20% 이상) 쪽마다 자리를 따로 본다
   * (짝수쪽 왼쪽 부 이름 · 홀수쪽 오른쪽 장 이름). 아니면 많은 쪽 하나로 본다.
   * @param {{ print: number, pageNum: number, slot: HashiraSlot }[]} hits
   * @returns {{ parity: 'odd' | 'even', hits: typeof hits, all: typeof hits }[]}
   */
  const splitByParity = (hits) => {
    const odd = hits.filter((h) => parityOf(h) === 'odd');
    const even = hits.filter((h) => parityOf(h) === 'even');
    if (odd.length >= hits.length * 0.2 && even.length >= hits.length * 0.2) {
      return [
        { parity: 'odd', hits: odd, all: odd },
        { parity: 'even', hits: even, all: even },
      ];
    }
    return [{ parity: odd.length >= even.length ? 'odd' : 'even', hits, all: hits }];
  };
  /** @param {{ slot: HashiraSlot }[]} hits */
  const domSlotOf = (hits) => ({
    v: mostCommon(hits.map((h) => h.slot.v)),
    h:
      mostCommon(hits.map((x) => x.slot.h).filter((x) => x !== 'unknown')) ??
      'unknown',
  });
  /** @param {{ print: number, slot: HashiraSlot }[]} hits */
  const slotKeys = (hits) =>
    new Set(
      splitByParity(hits).map((part) => {
        const own = part.hits.filter((h) => parityOf(h) === part.parity);
        const d = domSlotOf(own);
        return `${part.parity}|${d.v}|${d.h}`;
      }),
    );

  // 장 이름과 같은 자리에 늘 같은 글(「부록」)이 오면 그것도 장 이름으로 본다
  const chapterRole = roles.get('chapter');
  if (chapterRole) {
    const keys = slotKeys(chapterRole.hits);
    for (const role of [...roles.values()]) {
      if (role.chapter) continue;
      const own = slotKeys(role.hits);
      if (![...own].every((k) => keys.has(k))) continue;
      const have = new Set(chapterRole.hits.map((h) => h.print));
      for (const h of role.hits) if (!have.has(h.print)) chapterRole.hits.push(h);
      roles.delete(role.key);
    }
    chapterRole.hits.sort((a, b) => a.print - b.print);
  }

  // 장 시작 쪽·도비라·구간 밖은 면주가 빠져도 괜찮다
  const starts = new Set(ranges.filter((r) => r.kind !== 'gap').map((r) => r.start));
  /** @param {number} p */
  const exempt = (p) => {
    if (starts.has(p)) return true;
    const covering = ranges.filter(
      (r) => r.kind !== 'gap' && r.start <= p && (r.end == null || p <= r.end),
    );
    if (!covering.length) return true;
    return covering.every((r) => r.kind === 'dovira');
  };

  /** @type {TocBodyGroup[]} */
  const groups = [];
  for (const role of roles.values()) {
    const parts = splitByParity(role.hits);
    for (const part of parts) {
      const hits = part.hits;
      const domParity = part.parity;
      const own = hits.filter((h) => parityOf(h) === domParity);
      const { v: domV, h: domH } = domSlotOf(own);
      const first = hits[0].print;
      const last = hits.at(-1).print;
      const keySuffix = parts.length > 1 ? `:${domParity}` : '';

      // 늘 같은 글인데 띄엄띄엄(그 쪽들의 절반 미만)이면 면주가 아니라 본문 되풀이로 본다
      if (!role.chapter) {
        const slotsInSpan = prints.filter(
          (p) =>
            p >= first &&
            p <= last &&
            (p % 2 ? 'odd' : 'even') === domParity &&
            !exempt(p),
        ).length;
        if (own.length < Math.max(3, slotsInSpan * 0.5)) continue;
      }

      const slotDesc = describeHashiraSlot(domParity, domV, domH);
      const label = role.chapter ? '장 이름' : role.text;
      const names = role.chapter
        ? [...new Set(hits.map((h) => normSpace(h.slot.text)))]
        : [];
      const instOf = (h, text) => ({
        pageNum: h.pageNum,
        matchedText: text,
        startIndex: 0,
        endIndex: 0,
        // 펼침면은 한 파일 쪽에 두 쪽 — 쪽마다 따로 숨기고 고를 수 있게
        index: h.print,
        printPage: h.print,
      });
      groups.push({
        find: `toc-hashira:listed:${role.key}${keySuffix}`,
        label,
        patternKind: 'toc-body',
        tocStatus: 'match',
        tocLineIndex: -1,
        tocHashira: true,
        hashiraIssue: 'listed',
        hashiraSlot: slotDesc,
        hashiraSpan: { first, last, count: hits.length },
        hashiraNames: names,
        tocListedPage: first,
        instances: hits.map((h) => instOf(h, normSpace(h.slot.text))),
      });

      const off = hits.filter((h) => {
        // 장 시작 쪽의 큰 제목은 면주가 아니다
        if (starts.has(h.print)) return false;
        if (parityOf(h) !== domParity) return true;
        if (h.slot.v !== domV) return true;
        return h.slot.h !== 'unknown' && domH !== 'unknown' && h.slot.h !== domH;
      });
      if (off.length) {
        groups.push({
          find: `toc-hashira:position:${role.key}${keySuffix}`,
          label,
          patternKind: 'toc-body',
          tocStatus: 'mismatch',
          tocLineIndex: -1,
          tocHashira: true,
          hashiraIssue: 'position',
          hashiraSlot: slotDesc,
          tocListedPage: off[0].print,
          instances: off.map((h) =>
            instOf(
              h,
              `${normSpace(h.slot.text)} · ${describeHashiraSlot(
                parityOf(h),
                h.slot.v,
                h.slot.h,
              )}`,
            ),
          ),
        });
      }

      const have = new Set(hits.map((h) => h.print));
      const lacking = prints.filter(
        (p) =>
          p > first &&
          p < last &&
          (p % 2 ? 'odd' : 'even') === domParity &&
          !have.has(p) &&
          byPrint.get(p).hasText &&
          !exempt(p),
      );
      if (lacking.length) {
        groups.push({
          find: `toc-hashira:missing-page:${role.key}${keySuffix}`,
          label,
          patternKind: 'toc-body',
          tocStatus: 'missing',
          tocLineIndex: -1,
          tocHashira: true,
          hashiraIssue: 'missing-page',
          hashiraSlot: slotDesc,
          tocListedPage: lacking[0],
          instances: lacking.map((p) => ({
            pageNum: byPrint.get(p).pageNum,
            matchedText: '',
            startIndex: 0,
            endIndex: 0,
            index: p,
            printPage: p,
          })),
        });
      }
    }
  }
  return groups;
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
      index: f.printPage,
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

  /** @type {Map<number, { pageNum: number, slots: HashiraSlot[], hasText: boolean, hasFolio: boolean }>} */
  const slotsByPrint = new Map();

  for (const page of searchPages) {
    const stamp = getPrintStamp(index, page.pageNum);
    for (const [p, cell] of readHashiraSlotsByPrintPage(page, stamp)) {
      if (!slotsByPrint.has(p)) slotsByPrint.set(p, { pageNum: page.pageNum, ...cell });
    }
    const byPrint = readHashiraByPrintPage(page, stamp, (printPage) => {
      const exp = expectedHashiraChapter(ranges, printPage);
      return exp?.title ?? null;
    });
    for (const [printPage, found] of byPrint) {
      const expected = expectedHashiraChapter(ranges, printPage, found);
      if (!expected) continue;
      let issue = judgeHashira(found, expected);
      // 이름표 없는 면주(「Ⅱ. …」)가 다른 장 제목과 같으면 장이 어긋난 것
      if (
        issue == null &&
        found &&
        !hashiraLabelPrefix(found) &&
        !matchesAnyRangeTitle(
          found,
          ranges.filter(
            (r) => r.start <= printPage && (r.end == null || printPage <= r.end),
          ),
        ) &&
        matchesAnyRangeTitle(found, ranges)
      ) {
        issue = 'chapter';
      }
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

  const placement = surveyHashiraPlacement(slotsByPrint, ranges);
  // 찾은 면주 목록을 먼저, 문제는 그 뒤에
  return [
    ...placement.filter((g) => g.hashiraIssue === 'listed'),
    ...placement.filter((g) => g.hashiraIssue !== 'listed'),
    ...groupHashiraFindings(findings),
  ];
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
