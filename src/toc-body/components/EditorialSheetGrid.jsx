import { useMemo } from 'react';
import {
  EDITORIAL_SHEET_COLS,
  editorialSheetPageCol,
} from '../lib/editorialSheet.js';
import { TOC_STATUS_LABELS } from '../lib/tocBodyCheck.js';

/** 16쪽과 17쪽 사이. 칸 번호는 1부터 */
const MID_RULE_COL = 17;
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

/**
 * 마지막 쪽 다음 칸을 한 덩어리로 묶는다. 32칸을 다 채우면 null.
 * @param {number} pageCount
 * @param {number} cols
 * @returns {{ colStart: number, colEnd: number } | null}
 */
export function editorialSheetTailSpan(pageCount, cols) {
  if (!Number.isFinite(pageCount) || pageCount < 0 || pageCount >= cols) return null;
  return { colStart: pageCount + 1, colEnd: cols };
}

export function editorialSheetTailLabel() {
  return '끝';
}

/**
 * 부도비이거나, 한 장에 인쇄 쪽이 둘 이상인 펼침면.
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
 * @param {import('../lib/printPageIndex.js').PrintPageIndex | null | undefined} index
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
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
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
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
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
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
 */
export function editorialSheetSubBandText(range) {
  const label = rangeName(range);
  const end = range.end ?? range.start;
  if (!label) return '';
  return `${label} (${range.start}~${end}P)`;
}

/**
 * 부도비·펼침면 마커. 제목과 쪽 구간만.
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
 */
export function editorialSheetDoviraText(range) {
  const title = rangeTipName(range);
  const end = range.end ?? range.start;
  if (!title) return '';
  return `${title} ${range.start}~${end}P`;
}

/**
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
 */
export function editorialSheetPartTone(ranges, range) {
  const bus = ranges
    .filter((item) => item.kind === 'bu')
    .sort((a, b) => a.start - b.start);
  const index = bus.findIndex(
    (item) => item.start === range.start && item.label === range.label,
  );
  return (index < 0 ? 0 : index) % 4;
}

/**
 * 한 줄의 부 밴드, 장·앞부분, 펼침면 마커.
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
 * @param {number} rowStart
 * @param {number} rowEnd
 */
export function editorialSheetChrome(ranges, rowStart, rowEnd) {
  /** @type {{ colStart: number, colEnd: number, text: string, short: string, title: string, tone: number | 'front' }[]} */
  const parts = [];
  /** @type {{ colStart: number, colEnd: number, text: string, short: string, title: string, tone: number | 'front', kind: string }[]} */
  const subs = [];
  /** @type {{ colStart: number, colEnd: number, page: number, text: string, title: string }[]} */
  const markers = [];
  for (const range of ranges) {
    const end = range.end ?? rowEnd;
    const from = Math.max(range.start, rowStart);
    const to = Math.min(end, rowEnd);
    if (from > to) continue;
    const colStart = editorialSheetPageCol(from, rowStart);
    const colEnd = editorialSheetPageCol(to, rowStart);
    const bu = ranges
      .filter(
        (item) =>
          item.kind === 'bu' &&
          item.start <= from &&
          (item.end == null || item.end >= from),
      )
      .sort((a, b) => b.start - a.start)[0];
    const tone = bu ? editorialSheetPartTone(ranges, bu) : 'front';
    if (range.kind === 'bu') {
      parts.push({
        colStart,
        colEnd,
        text: editorialSheetPartBandText(range),
        short: rangeName(range),
        title: rangeTipName(range),
        tone,
      });
    } else if (
      range.kind === 'jang' ||
      range.kind === 'named' ||
      (range.kind === 'gap' && rangeName(range) === '목차')
    ) {
      subs.push({
        colStart,
        colEnd,
        text: editorialSheetSubBandText(range),
        short: rangeName(range),
        title: rangeTipName(range),
        tone,
        kind: range.kind === 'gap' ? 'toc' : range.kind,
      });
    } else if (range.kind === 'dovira' && range.start >= rowStart && range.start <= rowEnd) {
      markers.push({
        colStart: editorialSheetPageCol(range.start, rowStart),
        colEnd,
        page: range.start,
        text: editorialSheetDoviraText(range),
        title: rangeTipName(range),
      });
    }
  }
  const byCol = (a, b) => a.colStart - b.colStart;
  parts.sort(byCol);
  subs.sort(byCol);
  markers.sort(byCol);
  return { parts, subs, markers };
}

/**
 * 칸 수에 들어가는 글자만. 잘린 조각은 빈 문자열.
 * @param {string} full
 * @param {string} short
 * @param {number} colSpan
 */
export function editorialSheetFittedText(full, short, colSpan) {
  if (editorialSheetLabelFits(full, colSpan)) return full;
  if (short && editorialSheetLabelFits(short, colSpan)) return short;
  return '';
}

/**
 * 구간이 시작하는 칸에만 이름을 둔다.
 * 부도비 이름은 부와 겹치므로 두지 않는다. 잘릴 너비면 두지 않는다.
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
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
 * @param {import('../lib/tocBodyCheck.js').TocBodyGroup[] | null | undefined} groups
 * @param {import('../lib/printPageIndex.js').PrintPageIndex | null | undefined} index
 * @returns {Map<number, 'mismatch' | 'missing' | 'hashira'>}
 */
export function editorialSheetIssueMarks(groups, index) {
  /** @type {Map<number, 'mismatch' | 'missing' | 'hashira'>} */
  const map = new Map();
  for (const group of groups ?? []) {
    /** @type {'mismatch' | 'missing' | 'hashira' | null} */
    let kind = null;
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
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
 */
function rangeName(range) {
  return String(range?.label || range?.title || '').trim();
}

function rangeTipName(range) {
  return String(range?.title || range?.label || '').trim();
}

/**
 * @param {number} page
 * @param {import('../lib/editorialSheet.js').EditorialRange[]} ranges
 * @param {'mismatch' | 'missing' | 'hashira' | undefined} mark
 */
/**
 * 한 장에 쪽이 둘 이상이면 그 구간 숫자. 없으면 빈 문자열.
 * @param {number} page
 * @param {import('../lib/printPageIndex.js').PrintPageIndex | null | undefined} index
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

function pageTip(page, ranges, mark, index) {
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

/**
 * @param {{
 *   sheet: {
 *     cols?: number,
 *     ranges: import('../lib/editorialSheet.js').EditorialRange[],
 *     rows: { start: number, end: number, pages: number[] }[],
 *     index?: import('../lib/printPageIndex.js').PrintPageIndex,
 *   },
 *   issues?: import('../lib/tocBodyCheck.js').TocBodyGroup[] | null,
 *   activeFilePage?: number | null,
 *   onSelectPrintPage?: (printPage: number) => void,
 * }} props
 */
export default function EditorialSheetGrid({
  sheet,
  issues = null,
  activeFilePage = null,
  onSelectPrintPage,
}) {
  const cols = sheet?.cols ?? EDITORIAL_SHEET_COLS;
  const rows = sheet?.rows ?? [];
  const ranges = sheet?.ranges ?? [];
  const index = sheet?.index;

  const marks = useMemo(
    () => editorialSheetIssueMarks(issues, index),
    [issues, index],
  );
  const activePrint = useMemo(() => {
    /** @type {Set<number>} */
    const set = new Set();
    if (activeFilePage == null || !index) return set;
    const stamp = index.get(activeFilePage);
    if (!stamp) return set;
    for (let page = stamp.printStart; page <= stamp.printEnd; page += 1) {
      set.add(page);
    }
    return set;
  }, [activeFilePage, index]);

  if (!rows.length) return null;

  const gridCols = `repeat(${cols}, minmax(0, 1fr))`;
  const sheetLastPage = rows[rows.length - 1]?.pages.at(-1);

  return (
    <div className="editorial-sheet" role="img" aria-label="편집배열표">
      {rows.map((row) => {
        const chrome = editorialSheetChrome(ranges, row.start, row.end);
        const tail =
          row.end >= 1 ? editorialSheetTailSpan(row.pages.length, cols) : null;
        const tailLabel = tail ? editorialSheetTailLabel() : '';
        const headSubs = chrome.subs.filter((item) => item.kind !== 'jang');
        const jangSubs = chrome.subs.filter((item) => item.kind === 'jang');

        return (
          <div key={row.start} className="editorial-sheet__band">
            <div className="editorial-sheet__head">
              <div
                className="editorial-sheet__band-row"
                style={{ gridTemplateColumns: gridCols }}
              >
                {headSubs.map((item) => (
                  <div
                    key={`s-${item.kind}-${item.colStart}-${item.short}`}
                    className={`editorial-sheet__sub-band editorial-sheet__sub-band--${item.tone}`}
                    style={{
                      gridColumn: `${item.colStart} / ${item.colEnd + 1}`,
                    }}
                    title={item.title}
                  >
                    <span className="editorial-sheet__band-text">
                      {editorialSheetFittedText(
                        item.text,
                        item.short,
                        item.colEnd - item.colStart + 1,
                      )}
                    </span>
                  </div>
                ))}
                {chrome.parts.map((item) => (
                  <div
                    key={`p-${item.colStart}-${item.short}`}
                    className={`editorial-sheet__part-band editorial-sheet__part-band--${item.tone}`}
                    style={{
                      gridColumn: `${item.colStart} / ${item.colEnd + 1}`,
                    }}
                    title={item.title}
                  >
                    <span className="editorial-sheet__band-text">
                      {editorialSheetFittedText(
                        item.text,
                        item.short,
                        item.colEnd - item.colStart + 1,
                      )}
                    </span>
                  </div>
                ))}
                {tail && tailLabel ? (
                  <div
                    className="editorial-sheet__part-band editorial-sheet__part-band--end"
                    style={{
                      gridColumn: `${tail.colStart} / ${tail.colEnd + 1}`,
                    }}
                    title={tailLabel}
                  >
                    <span className="editorial-sheet__band-text">{tailLabel}</span>
                  </div>
                ) : null}
              </div>
              {jangSubs.length > 0 ? (
                <div
                  className="editorial-sheet__sub-row"
                  style={{ gridTemplateColumns: gridCols }}
                >
                  {jangSubs.map((item) => (
                    <div
                      key={`s-${item.kind}-${item.colStart}-${item.short}`}
                      className={`editorial-sheet__sub-band editorial-sheet__sub-band--${item.tone}`}
                      style={{
                        gridColumn: `${item.colStart} / ${item.colEnd + 1}`,
                      }}
                      title={item.title}
                    >
                      <span className="editorial-sheet__band-text">
                        {editorialSheetFittedText(
                          item.text,
                          item.short,
                          item.colEnd - item.colStart + 1,
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div
              className="editorial-sheet__cells"
              style={{ gridTemplateColumns: gridCols }}
            >
              {row.pages.map((page, i) => {
                const col = i + 1;
                const mark = marks.get(page);
                const showNum = editorialSheetShowsPageNumber(page, sheetLastPage);
                const tip = pageTip(page, ranges, mark, index);
                return (
                  <button
                    key={page}
                    type="button"
                    className={[
                      'editorial-sheet__cell',
                      col === MID_RULE_COL ? 'editorial-sheet__cell--rule' : '',
                      showNum ? 'editorial-sheet__cell--num' : '',
                      activePrint.has(page) ? 'editorial-sheet__cell--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ gridColumn: col, gridRow: 1 }}
                    onClick={() => onSelectPrintPage?.(page)}
                    title={tip}
                    aria-label={tip}
                  >
                    {showNum ? (
                      <span className="editorial-sheet__num">{page}</span>
                    ) : null}
                  </button>
                );
              })}
              {tail ? (
                <span
                  className={[
                    'editorial-sheet__cell',
                    'editorial-sheet__cell--tail',
                    tail.colStart === MID_RULE_COL
                      ? 'editorial-sheet__cell--rule'
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    gridColumn: `${tail.colStart} / ${tail.colEnd + 1}`,
                    gridRow: 1,
                  }}
                  aria-hidden="true"
                />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
