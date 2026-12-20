/**
 * 편집배열표 화면에 그릴 내용을 계산하는 함수들.
 * 화면 파일(EditorialSheetGrid.jsx)은 여기서 계산한 값을 받아 그리기만 한다.
 */
import { editorialSheetPageCol } from './editorialSheet.js';
import { TOC_STATUS_LABELS } from './tocBodyCheck.js';

/** 같은 시작 칸에 이름이 겹치면 더 구체적인 쪽만 남긴다 */
const LABEL_RANK = { jang: 5, named: 4, bu: 3, gap: 1 };
const MARK_RANK = { hashira: 1, missing: 2, mismatch: 3 };
const MARK_TIP = {
  mismatch: TOC_STATUS_LABELS.mismatch,
  missing: TOC_STATUS_LABELS.missing,
  hashira: '면주(하시라)',
};

/**
 * 4, 8, 12, 16… 만 칸에 숫자를 둔다. 마지막 쪽은 4단위가 아니어도 둔다.
 * @param {number} page
 * @param {number | null | undefined} [lastPage]
 */
export function editorialSheetShowsPageNumber(page, lastPage) {
  if (page < 0) return true;
  if (lastPage != null && page === lastPage) return true;
  return page > 0 && page % 4 === 0;
}

/**
 * 칸 수만큼 글자가 들어갈 때만 이름을 보인다. 잘린 조각은 내지 않는다.
 * @param {string} text
 * @param {number} colSpan
 */
export function editorialSheetLabelFits(text, colSpan) {
  const chars = [...String(text ?? '').trim()];
  if (!chars.length || colSpan < 1) return false;
  return chars.length <= colSpan;
}

export function editorialSheetBlankLabel() {
  return '백';
}

/**
 * 부도비이거나, 한 장에 인쇄 쪽이 둘 이상인 펼침면.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 */
export function editorialSheetSpecialPages(ranges, index) {
  /** @type {Set<number>} */
  const set = new Set();
  for (const range of ranges) {
    if (range.kind !== 'dovira') continue;
    const end = range.end ?? range.start;
    for (let page = range.start; page <= end; page += 1) set.add(page);
  }
  if (index) {
    for (const stamp of index.values()) {
      if (!(stamp.printEnd > stamp.printStart)) continue;
      for (let page = stamp.printStart; page <= stamp.printEnd; page += 1) {
        set.add(page);
      }
    }
  }
  return set;
}

/**
 * 한 줄에서 이어진 특수 면을 한 막대로 잇는다.
 * @param {number[]} pages
 * @param {Set<number>} specialPages
 * @returns {{ colStart: number, colEnd: number }[]}
 */
export function editorialSheetFaceRuns(pages, specialPages) {
  /** @type {{ colStart: number, colEnd: number }[]} */
  const runs = [];
  let start = -1;
  for (let i = 0; i <= pages.length; i += 1) {
    const on = i < pages.length && specialPages.has(pages[i]);
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      runs.push({ colStart: start + 1, colEnd: i });
      start = -1;
    }
  }
  return runs;
}

/**
 * 이 줄에서 부가 덮는 칸. 목차 구간은 따로.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {number} rowStart
 * @param {number} rowEnd
 * @param {'bu' | 'toc'} kind
 */
export function editorialSheetBandSpans(ranges, rowStart, rowEnd, kind) {
  /** @type {{ colStart: number, colEnd: number }[]} */
  const spans = [];
  for (const range of ranges) {
    const isToc = range.kind === 'gap' && rangeName(range) === '목차';
    if (kind === 'bu' && range.kind !== 'bu') continue;
    if (kind === 'toc' && !isToc) continue;
    const end = range.end ?? rowEnd;
    const from = Math.max(range.start, rowStart);
    const to = Math.min(end, rowEnd);
    if (from > to) continue;
    spans.push({
      colStart: editorialSheetPageCol(from, rowStart),
      colEnd: editorialSheetPageCol(to, rowStart),
    });
  }
  return spans;
}

/**
 * 「1부 | 제목」. 제목에 이름표 뒤가 없으면 이름표만.
 * @param {import('./editorialSheet.js').EditorialRange} range
 */
export function editorialSheetPartBandText(range) {
  const label = rangeName(range);
  const title = String(range?.title || '').trim();
  if (!label) return title;
  if (title.startsWith(label)) {
    const rest = title.slice(label.length).replace(/^[\s|·:：-]+/, '').trim();
    return rest ? `${label} | ${rest}` : label;
  }
  return title || label;
}

/**
 * 「1장 (20~63P)」
 * @param {import('./editorialSheet.js').EditorialRange} range
 */
export function editorialSheetSubBandText(range) {
  const label = rangeName(range);
  const end = range.end ?? range.start;
  if (!label) return '';
  return `${label} (${range.start}~${end}P)`;
}

/**
 * 부도비·펼침면 마커. 제목과 쪽 구간만.
 * @param {import('./editorialSheet.js').EditorialRange} range
 */
export function editorialSheetDoviraText(range) {
  const title = rangeTipName(range);
  const end = range.end ?? range.start;
  if (!title) return '';
  return `${title} ${range.start}~${end}P`;
}

/**
 * 맨 위 띠에 올릴 구간 종류. 부가 있으면 부, 부 없이 장만 있으면 장.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @returns {'bu' | 'jang'}
 */
export function editorialSheetTopKind(ranges) {
  return ranges.some((item) => item.kind === 'bu') ? 'bu' : 'jang';
}

/**
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {import('./editorialSheet.js').EditorialRange} range
 */
export function editorialSheetPartTone(ranges, range) {
  const bus = ranges
    .filter((item) => item.kind === range.kind)
    .sort((a, b) => a.start - b.start);
  const index = bus.findIndex(
    (item) => item.start === range.start && item.label === range.label,
  );
  return (index < 0 ? 0 : index) % 4;
}

/**
 * 한 줄의 맨 위 띠(부, 부가 없으면 장), 그 아래 이름표 띠, 펼침면 마커.
 * 띠 제목(맨 위 띠·이름표 띠)은 구간이 시작하는 줄에만, 시작 칸 왼쪽에 한 번 쓴다.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {number} rowStart
 * @param {number} rowEnd
 */
export function editorialSheetChrome(ranges, rowStart, rowEnd) {
  const topKind = editorialSheetTopKind(ranges);
  /** @type {{ colStart: number, colEnd: number, text: string, short: string, title: string, tone: number | 'front' }[]} */
  const parts = [];
  /** @type {{ colStart: number, colEnd: number, text: string, short: string, title: string, tone: number | 'front', kind: string }[]} */
  const subs = [];
  /** @type {{ colStart: number, colEnd: number, page: number, text: string, title: string, tone: number | 'front' }[]} */
  const markers = [];
  /** 부·장 띠는 제목면(도비라) 쪽을 포함해 구간 시작부터 이어진다 (예: 1장 41~76) */
  const withoutDovira = (range) => [[range.start, range.end ?? Infinity]];
  for (const range of ranges) {
    if (range.kind === 'dovira') {
      const end = range.end ?? rowEnd;
      const from = Math.max(range.start, rowStart);
      const to = Math.min(end, rowEnd);
      if (from > to) continue;
      const bu = ranges
        .filter(
          (item) =>
            item.kind === topKind &&
            item.start <= from &&
            (item.end == null || item.end >= from),
        )
        .sort((a, b) => b.start - a.start)[0];
      markers.push({
        colStart: editorialSheetPageCol(from, rowStart),
        colEnd: editorialSheetPageCol(to, rowStart),
        page: range.start,
        text: editorialSheetDoviraText(range),
        title: rangeTipName(range),
        tone: bu ? editorialSheetPartTone(ranges, bu) : 'front',
      });
      continue;
    }
    const segments = withoutDovira(range);
    segments.forEach(([segStart, segEnd], segIdx) => {
      const end = Number.isFinite(segEnd) ? segEnd : rowEnd;
      const from = Math.max(segStart, rowStart);
      const to = Math.min(end, rowEnd);
      if (from > to) return;
      const colStart = editorialSheetPageCol(from, rowStart);
      const colEnd = editorialSheetPageCol(to, rowStart);
      const bu = ranges
        .filter(
          (item) =>
            item.kind === topKind &&
            item.start <= from &&
            (item.end == null || item.end >= from),
        )
        .sort((a, b) => b.start - a.start)[0];
      const tone = bu ? editorialSheetPartTone(ranges, bu) : 'front';
      const showText = segIdx === 0 && segStart >= rowStart && segStart <= rowEnd;
      const shownRange = { ...range, start: segStart, end: Number.isFinite(segEnd) ? segEnd : range.end };
      if (range.kind === topKind) {
        parts.push({
          colStart,
          colEnd,
          text: showText ? editorialSheetPartBandText(range) : '',
          short: rangeName(range),
          title: rangeTipName(range),
          tone,
        });
      } else if (
        range.kind === 'jang' ||
        range.kind === 'named' ||
        (range.kind === 'gap' && rangeName(range))
      ) {
        subs.push({
          colStart,
          colEnd,
          text: showText ? editorialSheetSubBandText(shownRange) : '',
          short: rangeName(range),
          title: rangeTipName(range),
          tone,
          kind:
            range.kind !== 'gap' ? range.kind : rangeName(range) === '목차' ? 'toc' : 'front',
        });
      }
    });
  }
  const byCol = (a, b) => a.colStart - b.colStart;
  parts.sort(byCol);
  subs.sort(byCol);
  markers.sort(byCol);
  return { parts, subs, markers };
}

/**
 * 꼭지 띠 — 시작 쪽 칸에서 다음 꼭지 시작 쪽 직전(그 장·이름표 구간 끝 안)까지.
 * 한 쪽에 꼭지가 둘 이상이면 한 띠로 묶고 글은 「…」, 툴팁에 제목을 모두 적는다.
 * 줄에 걸친 꼭지는 줄마다 잘라 돌려준다.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {{ page: number, title: string, order?: number }[]} items
 * @param {number} rowStart
 * @param {number} rowEnd
 */
export function editorialSheetItemBands(ranges, items, rowStart, rowEnd) {
  const sorted = (items ?? [])
    .filter((it) => it && Number.isFinite(it.page) && String(it.title ?? '').trim())
    .slice()
    .sort(
      (a, b) =>
        a.page - b.page ||
        (Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER) -
          (Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER) ||
        String(a.title).localeCompare(String(b.title), 'ko'),
    );
  /** @type {{ page: number, titles: string[] }[]} */
  const pageGroups = [];
  for (const it of sorted) {
    const title = String(it.title).trim();
    const lastGroup = pageGroups[pageGroups.length - 1];
    if (lastGroup && lastGroup.page === it.page) lastGroup.titles.push(title);
    else pageGroups.push({ page: it.page, titles: [title] });
  }
  const topKind = editorialSheetTopKind(ranges ?? []);
  /** @type {{ colStart: number, colEnd: number, page: number, title: string, text: string, showText: boolean, tone: number | 'front' }[]} */
  const out = [];
  for (let i = 0; i < pageGroups.length; i += 1) {
    const group = pageGroups[i];
    if (group.page > rowEnd) break;
    const next = pageGroups[i + 1]?.page ?? Infinity;
    let end = Number.isFinite(next) ? next - 1 : rowEnd;
    const covering = (ranges ?? []).filter(
      (r) =>
        (r.kind === 'jang' || r.kind === 'named') &&
        r.start <= group.page &&
        (r.end == null || group.page <= r.end),
    );
    const host =
      covering.filter((r) => r.kind === 'jang').at(-1) ??
      covering.filter((r) => r.kind === 'named').at(-1);
    if (host && host.end != null) end = Math.min(end, host.end);
    const a = Math.max(group.page, rowStart);
    const b = Math.min(end, rowEnd);
    if (a > b) continue;
    // 도비라 띠와 같은 색 — 이 꼭지가 속한 부(부가 없으면 장)의 색
    const hostPart = (ranges ?? [])
      .filter(
        (r) =>
          r.kind === topKind &&
          r.start <= a &&
          (r.end == null || r.end >= a),
      )
      .sort((x, y) => y.start - x.start)[0];
    out.push({
      colStart: editorialSheetPageCol(a, rowStart),
      colEnd: editorialSheetPageCol(b, rowStart),
      page: group.page,
      title: group.titles.join(' · '),
      text: group.titles.length > 1 ? '…' : group.titles[0],
      showText: group.page >= rowStart && group.page <= rowEnd,
      tone: hostPart ? editorialSheetPartTone(ranges, hostPart) : 'front',
    });
  }
  return out;
}

/**
 * 띠 글. 칸이 좁아도 전문을 두고, 화면에서만 뒤를 …으로 줄인다.
 * @param {string} full
 * @param {string} [short]
 */
export function editorialSheetFittedText(full, short) {
  return String(full || short || '').trim();
}

const SHEET_ELLIPSIS = '…';

/**
 * 칸에 들어가는 가장 긴 앞부분의 끝 위치 — 낱말 사이(공백)에서만 끊는다.
 * 첫 낱말조차 안 들어가면 0 — 낱말을 중간에서 자르지 않고 이 칸은 비워 다음 칸으로 넘긴다.
 */
function fitCut(text, width, measureText) {
  for (let i = text.length - 1; i > 0; i -= 1) {
    if (text[i] !== ' ') continue;
    const head = text.slice(0, i).trimEnd();
    if (head && measureText(head) <= width) return i;
  }
  return 0;
}

/** 마지막 칸에서 넘치는 글 — 들어가는 만큼만 두고 뒤를 …으로 줄인다 */
function fitWithEllipsis(text, width, measureText) {
  if (measureText(text) <= width) return text;
  const ellipsisWidth = measureText(SHEET_ELLIPSIS);
  if (ellipsisWidth > width) return SHEET_ELLIPSIS;
  let cut = 0;
  for (let k = 1; k <= text.length; k += 1) {
    if (measureText(text.slice(0, k).trimEnd()) + ellipsisWidth <= width) cut = k;
    else break;
  }
  if (cut > 0) {
    const spaceAt = text.lastIndexOf(' ', cut);
    if (spaceAt > 0) {
      const head = text.slice(0, spaceAt).trimEnd();
      if (head && measureText(head) + ellipsisWidth <= width) cut = spaceAt;
    }
  }
  return `${text.slice(0, cut).trimEnd()}${SHEET_ELLIPSIS}`;
}

/**
 * 띠 글을 이어진 띠 칸들(같은 구간의 시작 줄 → 다음 줄 띠…)에 차례로 담는다.
 * 앞 칸에 다 들어가지 않으면 다음 줄 같은 구간 띠로 이어 쓰고,
 * 마지막 칸에서도 넘치면 들어가는 만큼만 두고 …을 붙인다 (1칸 띠처럼 좁아도 …은 보이게).
 * @param {string} text
 * @param {number[]} widths 글 칸의 안쪽 너비(px) — 이어진 줄 차례
 * @param {(text: string) => number} measureText
 * @returns {string[]} widths와 같은 길이 — 칸마다 쓸 글
 */
export function editorialSheetFlowText(text, widths, measureText) {
  const full = String(text ?? '').trim();
  const out = widths.map(() => '');
  if (!full || !widths.length) return out;
  let rest = full;
  for (let i = 0; i < widths.length; i += 1) {
    if (!rest) break;
    const width = Math.max(0, widths[i]);
    const last = i === widths.length - 1;
    if (measureText(rest) <= width) {
      out[i] = rest;
      rest = '';
      break;
    }
    if (last) {
      out[i] = fitWithEllipsis(rest, width, measureText);
      rest = '';
      break;
    }
    const cut = fitCut(rest, width, measureText);
    if (cut <= 0) continue;
    out[i] = rest.slice(0, cut).trimEnd();
    rest = rest.slice(cut).replace(/^\s+/u, '');
  }
  if (rest) {
    const last = widths.length - 1;
    out[last] = fitWithEllipsis(out[last] ? `${out[last]} ${rest}` : rest, Math.max(0, widths[last]), measureText);
  }
  return out;
}

/**
 * 칸 안에 둘 글. 백면은 「백」, 아니면 4단위·마지막 쪽 숫자.
 * @param {number} page
 * @param {number | null | undefined} lastPage
 * @param {Set<number> | null | undefined} blankPages
 */
export function editorialSheetCellLabel(page, lastPage, blankPages) {
  if (blankPages?.has(page)) return editorialSheetBlankLabel();
  return editorialSheetShowsPageNumber(page, lastPage) ? String(page) : '';
}

/**
 * 구간이 시작하는 칸에만 이름을 둔다.
 * 부도비 이름은 부와 겹치므로 두지 않는다. 잘릴 너비면 두지 않는다.
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {number} rowStart
 * @param {number} rowEnd
 * @param {number} cols
 */
export function editorialSheetStartLabels(ranges, rowStart, rowEnd, cols) {
  /** @type {Map<number, { name: string, kind: string, col: number, title: string }>} */
  const byCol = new Map();
  for (const range of ranges) {
    if (range.kind === 'dovira') continue;
    if (range.start < rowStart || range.start > rowEnd) continue;
    const name = rangeName(range);
    if (!name) continue;
    const col = editorialSheetPageCol(range.start, rowStart);
    if (col < 1 || col > cols) continue;
    const prev = byCol.get(col);
    const rank = LABEL_RANK[range.kind] ?? 0;
    if (prev && (LABEL_RANK[prev.kind] ?? 0) >= rank) continue;
    byCol.set(col, {
      name,
      kind: range.kind,
      col,
      title: rangeTipName(range),
    });
  }
  const ordered = [...byCol.values()].sort((a, b) => a.col - b.col);
  /** @type {typeof ordered} */
  const visible = [];
  for (let i = 0; i < ordered.length; i += 1) {
    const item = ordered[i];
    const nextCol = ordered[i + 1]?.col ?? cols + 1;
    if (!editorialSheetLabelFits(item.name, nextCol - item.col)) continue;
    visible.push(item);
  }
  return visible;
}

/**
 * 검수 상태 한 가지. 불일치 > 누락 > 면주.
 * @param {import('./tocBodyCheck.js').TocBodyGroup[] | null | undefined} groups
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 * @returns {Map<number, 'mismatch' | 'missing' | 'hashira'>}
 */
export function editorialSheetIssueMarks(groups, index) {
  /** @type {Map<number, 'mismatch' | 'missing' | 'hashira'>} */
  const map = new Map();
  for (const group of groups ?? []) {
    /** @type {'mismatch' | 'missing' | 'hashira' | null} */
    let kind = null;
    // 찾은 면주 목록은 문제가 아니다
    if (group?.tocHashira && group.hashiraIssue === 'listed') continue;
    if (group?.tocHashira) kind = 'hashira';
    else if (group?.tocStatus === 'mismatch') kind = 'mismatch';
    else if (group?.tocStatus === 'missing') kind = 'missing';
    if (!kind) continue;
    /** @type {Set<number>} */
    const pages = new Set();
    const listed = Number(group.tocListedPage);
    if (Number.isFinite(listed) && listed > 0) pages.add(listed);
    for (const inst of group.instances ?? []) {
      const stamp = index?.get?.(inst.pageNum);
      if (!stamp) continue;
      for (let page = stamp.printStart; page <= stamp.printEnd; page += 1) {
        pages.add(page);
      }
    }
    for (const page of pages) {
      const prev = map.get(page);
      if (!prev || MARK_RANK[kind] > MARK_RANK[prev]) map.set(page, kind);
    }
  }
  return map;
}

/**
 * @param {import('./editorialSheet.js').EditorialRange} range
 */
function rangeName(range) {
  return String(range?.label || range?.title || '').trim();
}

function rangeTipName(range) {
  return String(range?.title || range?.label || '').trim();
}

/**
 * 한 장에 쪽이 둘 이상이면 그 구간 숫자. 없으면 빈 문자열.
 * @param {number} page
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 */
export function editorialSheetSpreadLabel(page, index) {
  if (!index) return '';
  for (const stamp of index.values()) {
    if (!(stamp.printEnd > stamp.printStart)) continue;
    if (page < stamp.printStart || page > stamp.printEnd) continue;
    return `${stamp.printStart}–${stamp.printEnd}`;
  }
  return '';
}

/**
 * 칸에 마우스를 올렸을 때 보이는 설명 글.
 * @param {number} page
 * @param {import('./editorialSheet.js').EditorialRange[]} ranges
 * @param {'mismatch' | 'missing' | 'hashira' | undefined} mark
 * @param {import('./printPageIndex.js').PrintPageIndex | null | undefined} index
 */
export function editorialSheetPageTip(page, ranges, mark, index) {
  /** @type {string[]} */
  const names = [];
  for (const range of ranges) {
    const end = range.end ?? range.start;
    if (page < range.start || page > end) continue;
    const name = rangeTipName(range);
    if (name && !names.includes(name)) names.push(name);
  }
  const spread = editorialSheetSpreadLabel(page, index);
  if (spread && !names.includes(spread)) names.push(spread);
  const markName = mark ? MARK_TIP[mark] : '';
  if (markName && !names.includes(markName)) names.push(markName);
  return names.length ? `${page} ${names.join(' ')}` : String(page);
}
