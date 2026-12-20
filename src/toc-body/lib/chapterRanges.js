/**
 * 편집배열표 뼈대 — 목차 항목에서 부·장·이름표 구간을 만들고, 쪽마다 기대 구간을 고른다.
 * 편집배열표가 이것으로 구간을 만들고, 면주 검사는 그 구간을 기준으로 삼는다.
 */
import { getTextItemFontSize } from '../../lib/pdfHeadingExtract.js';
import { getPrintStamp } from './printPageIndex.js';
import { pageLeaves } from './spreadLeaves.js';
import { romanToAscii } from './titleNotation.js';
import { tocSeriesLevels } from './tocHierarchy.js';
import {
  startsWithTocSectionLabel,
  tocSectionLabelPrefix,
} from './tocEntries.js';

/**
 * @param {string} text
 */
export function normSpace(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactTitleText(text) {
  return romanToAscii(String(text ?? '').replace(/\s+/g, '')).toUpperCase();
}
/**
 * @param {string} a
 * @param {string} b
 */
export function sameLabel(a, b) {
  return (
    normSpace(a).replace(/\s+/g, '').toLowerCase() ===
    normSpace(b).replace(/\s+/g, '').toLowerCase()
  );
}

/** @typedef {'named' | 'bu' | 'jang' | 'other'} ChapterKind */
/** @typedef {{
 *   title: string,
 *   label: string,
 *   kind: ChapterKind,
 *   start: number,
 *   end: number | null,
 *   tocPage: number,
 * }} ChapterRange */

/**
 * 면주용 이름표 — 「가장」「~성과장」처럼 숫자 없는 ~장 오탐 제외
 * @param {string} text
 */
export function chapterLabelPrefix(text) {
  const p = tocSectionLabelPrefix(text);
  if (!p) return '';
  if (/^(?:추천사|프롤로그|에필로그|주|참고한\s*책)$/iu.test(p)) return p;
  if (/[0-9０-９Ⅰ-ⅫIVXLCDM]/u.test(p)) return p;
  if (/^(?:PART|CHAPTER|CHAPER|APPENDIX|부록)/i.test(p)) return p;
  return '';
}

/**
 * @param {string} title
 * @returns {ChapterKind}
 */
export function chapterSectionKind(title) {
  const t = String(title ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^PART\b/i.test(t)) return 'bu';
  if (/^(?:CHAPTER|CHAPER)\b/i.test(t)) return 'jang';
  const p = chapterLabelPrefix(title) || tocSectionLabelPrefix(title);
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
  /^(?:감수자\s*추천의\s*글|추천(?:의\s*)?(?:글|말)|추천사|머리말|머리글|들어가(?:며|는\s*(?:글|말))|서문|서론|프롤로그|에필로그|맺음말|나가(?:며|는\s*(?:글|말))|나오(?:며|는\s*(?:글|말))|마치(?:며|는\s*(?:글|말))|감사(?:의\s*)?(?:글|말)|옮긴이(?:의\s*)?(?:글|말)|역자\s*후기|해제|주석|미주|주|부록|참고\s*문헌|참고한\s*책|찾아보기|색인)(?=$|[\s:：·])/u;

/**
 * @param {string} title
 * @returns {string} 앞뒤 차례 이름(「부록: …」이면 「부록」). 아니면 빈 문자열.
 */
export function bookMatterLabel(title) {
  const t = normSpace(title);
  const m = t.match(BOOK_MATTER_LEAD_RE);
  return m ? m[0].trim() : '';
}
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

/** 도비라(부 제목면)로 볼 만큼 글이 적은 쪽(띄어쓰기 뺀 글자 수) */
const DOVIRA_MAX_CHARS = 120;

/**
 * 쪽 글(띄어쓰기 뺀 것)에 머리의 이름표·제목이 있는지. strong = 이름표+제목(또는 로마 숫자+제목).
 * @param {{ title: string, label: string }} bu
 * @param {string} blob
 */
export function buMatchOnBlob(bu, blob) {
  const lab = compactTitleText(bu.label);
  const restStart = bu.title.indexOf(bu.label);
  const titleRest = compactTitleText(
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
  // 이름표 없이 제목만 있는 표제면 — 제목 앞 몇 글자가 아니라 제목 전체가 있어야 본다
  // (다른 장 면주의 「2000년대…」 같은 머리말 조각에 끌리지 않게)
  const hitRestFull = titleRest.length >= 2 && blob.includes(titleRest);
  const weak = !strong && shortPage && hitRestFull;
  return { strong, weak };
}

/** 이 책 본문 글씨 크기 — 글자 수가 가장 많은 크기 */
export function bookBodyFontSize(pages) {
  /** @type {Map<number, number>} */
  const chars = new Map();
  for (const page of pages ?? []) {
    for (const it of page.items ?? []) {
      const s = String(it?.str ?? '').replace(/\s+/g, '');
      if (!s) continue;
      const fs = getTextItemFontSize(it);
      if (!(fs > 0)) continue;
      const k = Math.round(fs * 2) / 2;
      chars.set(k, (chars.get(k) ?? 0) + s.length);
    }
  }
  let best = 0;
  let bestChars = -1;
  for (const [k, n] of chars) {
    if (n > bestChars) {
      best = k;
      bestChars = n;
    }
  }
  return best;
}

/**
 * 인쇄 쪽 하나에 부 이름표(「1부」)가 본문보다 큰 글씨로 제목처럼 놓여 있나.
 * 부제가 그림·윤곽선이라 텍스트층에 없어도 이름표만으로 부 표제면을 찾는다.
 * @param {{ label: string }} bu
 * @param {{ items?: any[] }} leaf
 * @param {number} bodyFont
 */
export function leafShowsPartHeading(bu, leaf, bodyFont) {
  if (!(bodyFont > 0) || !leaf?.items?.length) return false;
  const label = compactTitleText(bu.label);
  if (label.length < 2) return false;
  const big = leaf.items
    .filter((it) => {
      const fs = getTextItemFontSize(it);
      return fs >= bodyFont * 1.28 && fs >= bodyFont + 2;
    })
    .sort(
      (a, b) =>
        (b.transform?.[5] ?? 0) - (a.transform?.[5] ?? 0) ||
        (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0),
    );
  if (!big.length) return false;
  const text = compactTitleText(big.map((it) => it.str).join(''));
  return text === label || text.startsWith(label);
}

/**
 * 부 이름표(「1부」)가 본문보다 큰 글씨로 제목처럼 놓인 인쇄 쪽들 — 부 도비라 쪽 찾기.
 * @param {{ label: string, title?: string }} bu
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @param {number} [bodyFont]
 * @returns {{ pageNum: number, printPage: number }[]}
 */
export function findPartLabelHeadingPages(bu, pages, index, bodyFont = bookBodyFontSize(pages)) {
  /** @type {{ pageNum: number, printPage: number }[]} */
  const hits = [];
  for (const page of pages ?? []) {
    const stamp = getPrintStamp(index, page.pageNum);
    if (!stamp) continue;
    for (const leaf of pageLeaves(page, stamp)) {
      if (!leafShowsPartHeading(bu, leaf, bodyFont)) continue;
      hits.push({ pageNum: page.pageNum, printPage: leaf.printPage });
      break;
    }
  }
  return hits;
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
  const bodyFont = bookBodyFontSize(pages);

  for (const bu of buEntries) {
    let strong = null;
    let weak = null;
    // 글이 적은 쪽(도비라)에 나온 것을 먼저 — 머리말이 「1부」를 소개한 쪽은 뒤로
    let titlePage = null;
    for (const page of pages) {
      const stamp = getPrintStamp(index, page.pageNum);
      const print = stamp.printStart;
      // 펼침면은 인쇄 쪽별로 따로 본다 — 반대쪽 면 글에 속지 않게
      for (const leaf of pageLeaves(page, stamp)) {
        const blob = compactTitleText(leaf.text ?? '');
        const heading = leafShowsPartHeading(bu, leaf, bodyFont);
        const hit = blob ? buMatchOnBlob(bu, blob) : { strong: false, weak: false };
        const isStrong = hit.strong || heading;
        if (!isStrong && !hit.weak) continue;
        if (isStrong && blob.length <= DOVIRA_MAX_CHARS) {
          if (titlePage == null || print < titlePage) titlePage = print;
        }
        if (isStrong) {
          if (strong == null || print < strong) strong = print;
        } else if (weak == null || print < weak) {
          weak = print;
        }
      }
    }
    const start = titlePage ?? strong ?? weak;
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
    const stamp = getPrintStamp(index, page.pageNum);
    const print = stamp.printStart;
    if (!(print > after && print <= upTo)) continue;
    for (const leaf of pageLeaves(page, stamp)) {
      const blob = compactTitleText(leaf.text ?? '');
      if (!blob) continue;
      const hit = buMatchOnBlob(jang, blob);
      if (hit.strong) {
        if (strong == null || print > strong) strong = print;
      } else if (hit.weak && (weak == null || print > weak)) {
        weak = print;
      }
    }
  }
  return strong ?? weak;
}

/**
 * 쪽수 없는 앞 차례 제목: 다음 목차 쪽 앞에서 제목 머리가 처음 나오는 쪽.
 * @param {string} title
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 * @param {number} upTo
 */
function findTitleFirstPage(title, pages, index, upTo) {
  const head = compactTitleText(title).slice(0, 8);
  if (head.length < 2) return null;
  let best = null;
  for (const page of pages) {
    const stamp = getPrintStamp(index, page.pageNum);
    const print = stamp.printStart;
    if (!(print < upTo)) continue;
    if (!pageLeaves(page, stamp).some((leaf) => compactTitleText(leaf.text ?? '').includes(head))) {
      continue;
    }
    if (best == null || print < best) best = print;
  }
  return best;
}

/**
 * 이름으로 부·장을 알 수 없는 줄기(「첫마당」「1걸음」 등)에 부·장 자리를 준다.
 * 이름으로 이미 부·장이 있으면 남은 자리만, 바깥(먼저 나오는) 줄기부터 준다.
 * @param {{ title: string, tocPage: number | null }[]} entries
 * @returns {{ kindAt: Map<number, { kind: 'bu' | 'jang', label: string }>, firstSeriesIndex: number }}
 */
function seriesKinds(entries) {
  const { hits } = tocSeriesLevels(entries);
  /** @type {Map<string, { first: number, members: { index: number, label: string }[], named: Set<string> }>} */
  const byKey = new Map();
  for (const hit of hits.values()) {
    const g = byKey.get(hit.key) ?? { first: hit.index, members: [], named: new Set() };
    g.first = Math.min(g.first, hit.index);
    g.members.push({ index: hit.index, label: hit.label });
    const title = normSpace(entries[hit.index].title);
    if (startsWithTocSectionLabel(title) || isPartHeadingTitle(title)) {
      g.named.add(chapterSectionKind(title));
    }
    byKey.set(hit.key, g);
  }
  const all = [...byKey.values()].sort((a, b) => a.first - b.first);
  const firstSeriesIndex = all.length ? all[0].first : -1;
  const firstOf = (kind) =>
    Math.min(...all.filter((g) => g.named.has(kind)).map((g) => g.first), Infinity);
  const firstBu = firstOf('bu');
  const firstJang = firstOf('jang');
  const unnamed = all.filter(
    (g) => !g.named.has('bu') && !g.named.has('jang') && !g.named.has('named'),
  );
  /** @type {Map<number, { kind: 'bu' | 'jang', label: string }>} */
  const kindAt = new Map();
  /** @type {('bu' | 'jang')[]} */
  let slots;
  if (Number.isFinite(firstBu) && Number.isFinite(firstJang)) slots = [];
  else if (Number.isFinite(firstBu)) slots = ['jang'];
  else if (Number.isFinite(firstJang)) slots = ['bu'];
  else slots = unnamed.length === 1 ? ['jang'] : ['bu', 'jang'];
  for (const g of unnamed) {
    const kind = slots[0];
    if (!kind) break;
    // 이름 있는 장보다 뒤에서 시작한 줄기는 장 안쪽(꼭지 묶음)이다
    if (kind === 'bu' && Number.isFinite(firstJang) && g.first > firstJang) break;
    if (kind === 'jang' && Number.isFinite(firstBu) && g.first < firstBu) break;
    slots = slots.slice(1);
    for (const m of g.members) kindAt.set(m.index, { kind, label: m.label });
  }
  return { kindAt, firstSeriesIndex };
}

/**
 * 목차 이름표 + 부 제목면 → 시작·끝 구간 리스트
 * @param {import('./tocBodyCheck.js').TocBodyEntry[] | { title: string, tocPage: number | null }[]} entries
 * @param {import('../../lib/pdfService.js').PageData[]} [pages]
 * @param {import('./printPageIndex.js').PrintPageIndex} [index]
 * @returns {ChapterRange[]}
 */
export function buildChapterRanges(entries, pages = [], index = null) {
  /** @type {{ title: string, label: string, kind: ChapterKind, start: number | null }[]} */
  const raw = [];
  /** @type {{ title: string, label: string }[]} */
  const buNeedStart = [];
  /** @type {{ title: string, label: string }[]} */
  const jangNeedStart = [];
  /** @type {{ title: string, label: string, upTo: number }[]} */
  const frontNeedStart = [];
  const { kindAt, firstSeriesIndex } = seriesKinds(entries ?? []);
  // 위계를 정한 줄기가 없으면 이름표로만 판단한다
  const firstLevelIndex = kindAt.size ? firstSeriesIndex : -1;

  for (const [i, e] of (entries ?? []).entries()) {
    const title = normSpace(e.title);
    if (!title) continue;
    const hasPage = e.tocPage != null && Number.isFinite(e.tocPage);
    const series = kindAt.get(i);
    if (series) {
      if (hasPage) {
        raw.push({ title, label: series.label, kind: series.kind, start: Math.floor(e.tocPage) });
      } else if (series.kind === 'bu') {
        buNeedStart.push({ title, label: series.label });
      } else {
        jangNeedStart.push({ title, label: series.label });
      }
      continue;
    }
    if (!startsWithTocSectionLabel(title) && !isPartHeadingTitle(title)) {
      // 첫 줄기 앞에 홀로 있는 줄은 앞 차례(이름과 상관없이).
      // 쪽수 없이 바로 다음 줄 머리에 붙은 장식 글(「Appetizer」 같은)은 뺀다
      const decoration = !hasPage && kindAt.has(i + 1);
      if (firstLevelIndex >= 0 && i < firstLevelIndex && !decoration) {
        const label = bookMatterLabel(title) || title;
        if (hasPage) {
          raw.push({ title, label, kind: 'named', start: Math.floor(e.tocPage) });
        } else {
          const upTo = nextTocPageAfterTitle(entries, title);
          if (upTo != null) frontNeedStart.push({ title, label, upTo });
        }
        continue;
      }
      const matter = bookMatterLabel(title);
      if (matter && hasPage && !(matter === '주' && title !== matter)) {
        raw.push({ title, label: matter, kind: 'named', start: Math.floor(e.tocPage) });
      }
      continue;
    }
    const kind = chapterSectionKind(title);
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

  for (const front of frontNeedStart) {
    const start =
      pages?.length && index
        ? findTitleFirstPage(front.title, pages, index, front.upTo)
        : null;
    if (start == null) continue;
    raw.push({ title: front.title, label: front.label, kind: 'named', start });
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

  /** @type {ChapterRange[]} */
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
 * @param {ChapterRange[]} ranges
 * @param {import('../../lib/pdfService.js').PageData[]} tocSourcePages
 * @param {import('./printPageIndex.js').PrintPageIndex} index
 */
export function trimRangesBeforeToc(ranges, tocSourcePages, index) {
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
 * @param {ChapterRange[]} ranges
 * @param {number} printPage
 * @param {string | null} [foundHashira]
 */
export function expectedChapterRange(ranges, printPage, foundHashira = null) {
  const covering = ranges.filter(
    (r) =>
      r.kind !== 'gap' &&
      r.start <= printPage &&
      (r.end == null || printPage <= r.end),
  );
  if (!covering.length) return null;

  if (foundHashira) {
    const fl = chapterLabelPrefix(foundHashira);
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
