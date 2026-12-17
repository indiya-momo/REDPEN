import { useMemo } from 'react';
import {
  EDITORIAL_SHEET_COLS,
  rowRangeSegments,
} from '../lib/editorialSheet.js';

const WASH_ORDER = ['gap', 'named', 'bu', 'dovira', 'jang'];
/** 한 줄에서 이 칸 번호 왼쪽에 2배 굵은 세로선 (8·16) */
const RULE_AT_COLS = new Set([8, 16]);
/** 이 칸 수 이하면 짧은 표기 + title 툴팁 */
const NARROW_COLS = 3;

/**
 * @param {import('../lib/editorialSheet.js').EditorialRange} range
 * @param {number} colSpan
 */
function labelText(range, colSpan) {
  const full =
    range.kind === 'dovira'
      ? range.title
      : range.kind === 'gap'
        ? range.title
        : range.label || range.title;
  if (!full) return { short: '', full: '' };
  if (range.kind === 'dovira' && colSpan <= NARROW_COLS) {
    return { short: range.label || full, full };
  }
  if (colSpan <= 2 && full.length > 4) {
    return { short: range.label || full.slice(0, 2), full };
  }
  return { short: full, full };
}

/**
 * @param {{
 *   sheet: {
 *     cols?: number,
 *     ranges: import('../lib/editorialSheet.js').EditorialRange[],
 *     rows: { start: number, end: number, pages: number[] }[],
 *     index?: import('../lib/printPageIndex.js').PrintPageIndex,
 *   },
 *   pdf?: import('pdfjs-dist').PDFDocumentProxy | null,
 *   onSelectPrintPage?: (printPage: number) => void,
 * }} props
 */
export default function EditorialSheetGrid({ sheet, onSelectPrintPage }) {
  const cols = sheet?.cols ?? EDITORIAL_SHEET_COLS;
  const rows = sheet?.rows ?? [];
  const ranges = sheet?.ranges ?? [];

  const doviraPages = useMemo(() => {
    /** @type {Set<number>} */
    const set = new Set();
    for (const r of ranges) {
      if (r.kind !== 'dovira') continue;
      const end = r.end ?? r.start;
      for (let p = r.start; p <= end; p += 1) set.add(p);
    }
    return set;
  }, [ranges]);

  if (!rows.length) return null;

  return (
    <div className="editorial-sheet" role="img" aria-label="편집배열표">
      {rows.map((row) => {
        const colCount = Math.min(cols, row.pages.length);
        const gridCols = `repeat(${colCount}, minmax(0, 1fr))`;
        const segments = rowRangeSegments(ranges, row.start, row.end, {
          onceKinds: new Set(['bu']),
        });
        const washes = [...segments].sort(
          (a, b) =>
            WASH_ORDER.indexOf(a.range.kind) - WASH_ORDER.indexOf(b.range.kind),
        );
        const labels = segments.filter(
          (seg) => seg.showLabel && (seg.range.title || seg.range.label),
        );

        return (
          <div key={row.start} className="editorial-sheet__band">
            <div
              className="editorial-sheet__labels"
              style={{ gridTemplateColumns: gridCols }}
            >
              {labels.map((seg) => {
                const span = seg.colEnd - seg.colStart + 1;
                const { short, full } = labelText(seg.range, span);
                if (!short) return null;
                const kind = seg.range.kind;
                const dashed = kind === 'jang' || kind === 'named' || kind === 'gap';
                return (
                  <div
                    key={`l-${kind}-${seg.range.start}-${seg.colStart}`}
                    className={`editorial-sheet__label editorial-sheet__label--${kind}`}
                    style={{
                      gridColumn: `${seg.colStart} / ${seg.colEnd + 1}`,
                    }}
                    title={full !== short ? full : undefined}
                  >
                    <span className="editorial-sheet__chip">
                      {dashed ? (
                        <>
                          <span className="editorial-sheet__dash" />
                          <span className="editorial-sheet__word">{short}</span>
                          <span className="editorial-sheet__dash" />
                        </>
                      ) : (
                        short
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <div
              className="editorial-sheet__cells"
              style={{ gridTemplateColumns: gridCols }}
            >
              {row.pages.map((page, i) => {
                const col = i + 1;
                const half = i >= 16 ? 'editorial-sheet__cell--half-b' : 'editorial-sheet__cell--half-a';
                const isDovira = doviraPages.has(page);
                const rule = RULE_AT_COLS.has(col);
                return (
                  <button
                    key={page}
                    type="button"
                    className={[
                      'editorial-sheet__cell',
                      half,
                      isDovira ? 'editorial-sheet__cell--dovira' : '',
                      rule ? 'editorial-sheet__cell--rule' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => onSelectPrintPage?.(page)}
                    aria-label={`${page}`}
                  >
                    <span className="editorial-sheet__num">{page}</span>
                  </button>
                );
              })}
              <div
                className="editorial-sheet__wash-layer"
                style={{ gridTemplateColumns: gridCols }}
                aria-hidden="true"
              >
                {washes
                  .filter((seg) => seg.range.kind !== 'gap')
                  .map((seg) => (
                    <div
                      key={`w-${seg.range.kind}-${seg.range.start}-${seg.colStart}`}
                      className={`editorial-sheet__wash editorial-sheet__wash--${seg.range.kind}`}
                      style={{
                        gridColumn: `${seg.colStart} / ${seg.colEnd + 1}`,
                      }}
                    />
                  ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
