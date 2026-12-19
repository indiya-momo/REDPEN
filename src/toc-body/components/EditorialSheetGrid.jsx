import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EDITORIAL_SHEET_COLS } from '../lib/editorialSheet.js';
import {
  editorialSheetCellLabel,
  editorialSheetChrome,
  editorialSheetFlowText,
  editorialSheetIssueMarks,
  editorialSheetPageTip,
} from '../lib/editorialSheetLayout.js';

/** 시작 칸부터 8칸마다 오른쪽. 칸 번호는 1부터 */
const PAGE_RULE_EVERY = 8;
const EMPTY_BLANK_PAGES = new Set();
const EMPTY_ITEM_PAGES = new Set();
/** 띠 칸 좌우 안쪽 여백(px) — CSS `.editorial-sheet__part-band` padding: 0 2px */
const BAND_PADDING_X = 4;
/** 글자 너비 재기와 실제 그리기의 아주 작은 차이를 흡수하는 여유(px) */
const FIT_SLACK = 1;

/**
 * @param {{
 *   sheet: {
 *     cols?: number,
 *     ranges: import('../lib/editorialSheet.js').EditorialRange[],
 *     rows: { start: number, end: number, pages: number[] }[],
 *     index?: import('../lib/printPageIndex.js').PrintPageIndex,
 *     blankPages?: Set<number>,
 *     itemPages?: Set<number>,
 *   },
 *   issues?: import('../lib/tocBodyCheck.js').TocBodyGroup[] | null,
 *   activeFilePage?: number | null,
 *   facingFilePage?: number | null,
 *   onSelectPrintPage?: (printPage: number) => void,
 * }} props
 */
export default function EditorialSheetGrid({
  sheet,
  issues = null,
  activeFilePage = null,
  facingFilePage = null,
  onSelectPrintPage,
}) {
  const cols = sheet?.cols ?? EDITORIAL_SHEET_COLS;
  const rows = sheet?.rows ?? [];
  const ranges = sheet?.ranges ?? [];
  const index = sheet?.index;
  const blankPages = sheet?.blankPages ?? EMPTY_BLANK_PAGES;
  const itemPages = sheet?.itemPages ?? EMPTY_ITEM_PAGES;

  const marks = useMemo(
    () => editorialSheetIssueMarks(issues, index),
    [issues, index],
  );
  const activePrint = useMemo(() => {
    /** @type {Set<number>} */
    const set = new Set();
    if (!index) return set;
    // 두 쪽 보기면 마주 보는 쪽도 함께 칠한다
    for (const filePage of [activeFilePage, facingFilePage]) {
      if (filePage == null) continue;
      const stamp = index.get(filePage);
      if (!stamp) continue;
      for (let page = stamp.printStart; page <= stamp.printEnd; page += 1) {
        set.add(page);
      }
    }
    return set;
  }, [activeFilePage, facingFilePage, index]);

  const sheetRef = useRef(null);
  const [sheetWidth, setSheetWidth] = useState(0);
  const rowCount = rows.length;

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return undefined;
    const update = () => setSheetWidth(el.getBoundingClientRect().width);
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rowCount]);

  const rowModels = useMemo(
    () =>
      rows.map((row) => {
        const chrome = editorialSheetChrome(ranges, row.start, row.end);
        const headItems = chrome.subs.filter((item) => item.kind !== 'jang');
        // 이름표 띠와 맨 위 띠를 칸 순서대로 놓아야 한 줄에 나란히 선다
        // (앞 칸 띠를 뒤에 놓으면 격자가 다음 단으로 내려 띠가 반쪽으로 깨진다)
        const bands = [
          ...headItems.map((item) => ({ type: 'sub', item })),
          ...chrome.parts.map((item) => ({ type: 'part', item })),
        ].sort((a, b) => a.item.colStart - b.item.colStart);
        return { row, chrome, bands };
      }),
    [rows, ranges],
  );

  /** 띠 글 너비 재기 — 화면에 그려진 띠 글과 같은 글씨로 잰다 */
  const measureText = useMemo(() => {
    if (typeof document === 'undefined' || !(sheetWidth > 0)) return null;
    const sample = sheetRef.current?.querySelector('.editorial-sheet__band-text');
    const cs = sample ? getComputedStyle(sample) : null;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    ctx.font = cs
      ? `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      : '600 10px sans-serif';
    return (text) => ctx.measureText(text).width;
  }, [sheetWidth, rowCount]);

  /**
   * 띠 글 배분 — 시작 줄 띠에 다 들어가지 않으면 같은 구간의 다음 줄 띠로 이어 쓴다.
   * 마지막 줄 띠에서도 남으면 그 칸은 CSS가 …으로 줄인다.
   * @type {Map<string, string>}
   */
  const bandTexts = useMemo(() => {
    /** @type {Map<string, string>} */
    const out = new Map();
    if (!measureText) return out;
    const gap = 1;
    const colWidth = (sheetWidth - (cols - 1) * gap) / cols;
    /** @param {{ colStart: number, colEnd: number }} item */
    const innerWidth = (item) => {
      const span = item.colEnd - item.colStart + 1;
      return span * colWidth + (span - 1) * gap - BAND_PADDING_X - FIT_SLACK;
    };
    /** @param {{ type: string, item: any }} band */
    const fullTextOf = (band) =>
      band.type === 'part'
        ? band.item.text
        : band.item.text
          ? band.item.short
          : '';
    /** @type {Map<string, { rowIdx: number, bandIdx: number, band: any }[]>} */
    const chains = new Map();
    rowModels.forEach((model, rowIdx) => {
      model.bands.forEach((band, bandIdx) => {
        const item = band.item;
        const key =
          band.type === 'part'
            ? `part|${item.title}|${item.short}|${item.tone}`
            : `sub|${item.kind}|${item.title}|${item.short}`;
        if (!chains.has(key)) chains.set(key, []);
        chains.get(key).push({ rowIdx, bandIdx, band });
      });
    });
    for (const chain of chains.values()) {
      const startAt = chain.findIndex((seg) => fullTextOf(seg.band) !== '');
      if (startAt < 0) continue;
      const segs = chain.slice(startAt);
      const widths = segs.map((seg) => Math.max(0, innerWidth(seg.band.item)));
      const pieces = editorialSheetFlowText(
        fullTextOf(segs[0].band),
        widths,
        measureText,
      );
      segs.forEach((seg, i) => {
        out.set(`${seg.rowIdx}:${seg.bandIdx}`, pieces[i] ?? '');
      });
    }
    return out;
  }, [rowModels, measureText, sheetWidth, cols]);

  if (!rows.length) return null;

  const gridCols = `repeat(${cols}, minmax(0, 1fr))`;
  const sheetLastPage = rows[rows.length - 1]?.pages.at(-1);

  return (
    <div ref={sheetRef} className="editorial-sheet" role="img" aria-label="편집배열표">
      {rowModels.map(({ row, bands }, rowIdx) => {
        return (
          <div key={row.start} className="editorial-sheet__band">
            <div className="editorial-sheet__head">
              <div
                className="editorial-sheet__band-row"
                style={{ gridTemplateColumns: gridCols }}
              >
                {bands.map((band, bandIdx) => {
                  const flowed = bandTexts.get(`${rowIdx}:${bandIdx}`);
                  const text =
                    flowed !== undefined
                      ? flowed
                      : band.type === 'part'
                        ? band.item.text
                        : band.item.text
                          ? band.item.short
                          : '';
                  return (
                    <div
                      key={
                        band.type === 'sub'
                          ? `s-${band.item.kind}-${band.item.colStart}-${band.item.short}`
                          : `p-${band.item.colStart}-${band.item.short}`
                      }
                      className={
                        band.type === 'sub'
                          ? `editorial-sheet__sub-band editorial-sheet__sub-band--${band.item.tone}`
                          : `editorial-sheet__part-band editorial-sheet__part-band--${band.item.tone}`
                      }
                      style={{
                        gridColumn: `${band.item.colStart} / ${band.item.colEnd + 1}`,
                      }}
                      title={band.item.title}
                    >
                      {text ? (
                        <span className="editorial-sheet__band-text">{text}</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className={[
                'editorial-sheet__cells',
                row.pages.length < cols ? 'editorial-sheet__cells--open' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                gridTemplateColumns: `repeat(${row.pages.length}, minmax(0, 1fr))`,
                ...(row.pages.length < cols
                  ? {
                      width: `calc(var(--es-cell-inset) + ${row.pages.length - 1} * var(--es-gap) + ${row.pages.length} * (100% - var(--es-cell-inset) - ${cols - 1} * var(--es-gap)) / ${cols})`,
                    }
                  : null),
              }}
            >
              {row.pages.map((page, i) => {
                const col = i + 1;
                const mark = marks.get(page);
                const cellLabel = editorialSheetCellLabel(
                  page,
                  sheetLastPage,
                  blankPages,
                );
                const tip = editorialSheetPageTip(page, ranges, mark, index);
                return (
                  <button
                    key={page}
                    type="button"
                    className={[
                      'editorial-sheet__cell',
                      col % PAGE_RULE_EVERY === 0 ? 'editorial-sheet__cell--rule' : '',
                      cellLabel ? 'editorial-sheet__cell--num' : '',
                      activePrint.has(page) ? 'editorial-sheet__cell--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ gridColumn: col, gridRow: 1 }}
                    onClick={() => onSelectPrintPage?.(page)}
                    title={tip}
                    aria-label={tip}
                  >
                    {cellLabel ? (
                      <span className="editorial-sheet__num">{cellLabel}</span>
                    ) : null}
                    {itemPages.has(page) ? (
                      <span className="editorial-sheet__item" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
