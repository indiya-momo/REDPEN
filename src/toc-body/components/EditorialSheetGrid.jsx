import { useMemo } from 'react';
import { EDITORIAL_SHEET_COLS } from '../lib/editorialSheet.js';
import {
  editorialSheetCellLabel,
  editorialSheetChrome,
  editorialSheetIssueMarks,
  editorialSheetPageTip,
  editorialSheetShowsTailLabel,
  editorialSheetTailLabel,
  editorialSheetTailSpan,
} from '../lib/editorialSheetLayout.js';

/** 시작 칸부터 8칸마다 오른쪽. 칸 번호는 1부터 */
const PAGE_RULE_EVERY = 8;
const EMPTY_BLANK_PAGES = new Set();

/**
 * @param {{
 *   sheet: {
 *     cols?: number,
 *     ranges: import('../lib/editorialSheet.js').EditorialRange[],
 *     rows: { start: number, end: number, pages: number[] }[],
 *     index?: import('../lib/printPageIndex.js').PrintPageIndex,
 *     blankPages?: Set<number>,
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
  const blankPages = sheet?.blankPages ?? EMPTY_BLANK_PAGES;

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
        const chrome = editorialSheetChrome(ranges, row.start, row.end, rows);
        const tail =
          row.end >= 1 ? editorialSheetTailSpan(row.pages.length, cols) : null;
        const tailLabel =
          tail && editorialSheetShowsTailLabel(sheetLastPage, blankPages)
            ? editorialSheetTailLabel()
            : '';
        const headItems = chrome.subs.filter((item) => item.kind !== 'jang');

        return (
          <div key={row.start} className="editorial-sheet__band">
            <div className="editorial-sheet__head">
              <div
                className="editorial-sheet__band-row"
                style={{ gridTemplateColumns: gridCols }}
              >
                {headItems.map((item) => (
                  <div
                    key={`s-${item.kind}-${item.colStart}-${item.short}`}
                    className={`editorial-sheet__sub-band editorial-sheet__sub-band--${item.tone}`}
                    style={{
                      gridColumn: `${item.colStart} / ${item.colEnd + 1}`,
                    }}
                    title={item.title}
                  >
                    <span className="editorial-sheet__band-text">
                      {item.short}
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
                    {item.text ? (
                      <span
                        className={[
                          'editorial-sheet__band-text',
                          item.ellipsis ? '' : 'editorial-sheet__band-text--clip',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={
                          item.priorCols > 0 && item.colSpan > 0
                            ? {
                                textIndent: `calc(-${item.priorCols} / ${item.colSpan} * 100%)`,
                              }
                            : undefined
                        }
                      >
                        {item.text}
                      </span>
                    ) : null}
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
