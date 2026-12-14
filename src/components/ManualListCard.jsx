import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import DetailsChevron from './DetailsChevron.jsx';
import {
  SPACE_VISIBLE_CHAR,
  encodeSpacesVisible,
} from '../lib/spaceVisibleText.js';
import { MANUAL_LIST_LABEL } from '../lib/manuscriptWorkbench/types.js';
import {
  MANUAL_LIST_KIND_CHIPS,
  buildManualListRows,
  countManualListKinds,
  filterManualListRows,
  groupManualListRowsByPage,
  readReviewedMap,
  writeReviewedMap,
} from '../lib/manuscriptWorkbench/manualListCardModel.js';

function joinOffsetsBetween(compact, spaced) {
  const a = String(compact ?? '');
  const b = String(spaced ?? '');
  if (!a || !b || /\s/.test(a) || !/\s/.test(b)) return [];
  if (a !== b.replace(/\s+/g, '')) return [];
  /** @type {number[]} */
  const offsets = [];
  let pos = 0;
  for (const ch of b) {
    if (/\s/.test(ch)) {
      if (pos > 0 && pos < a.length && offsets[offsets.length - 1] !== pos) {
        offsets.push(pos);
      }
    } else {
      pos += 1;
    }
  }
  return offsets;
}

function SpaceMarks({ text, joinAgainst }) {
  const raw = String(text ?? '');
  if (!raw) return null;
  const joins = new Set(joinOffsetsBetween(raw, joinAgainst));
  if (joins.size > 0) {
    /** @type {import('react').ReactNode[]} */
    const out = [];
    Array.from(raw).forEach((ch, i) => {
      if (joins.has(i)) {
        out.push(
          <span
            key={`j-${i}`}
            className="manuscript-toolbox__join-mark"
            aria-hidden
          />,
        );
      }
      out.push(ch);
    });
    return out;
  }
  const encoded = encodeSpacesVisible(raw);
  return Array.from(encoded, (ch, i) =>
    ch === SPACE_VISIBLE_CHAR ? (
      <span
        key={i}
        className="manuscript-toolbox__space-mark manuscript-toolbox__space-mark--clear"
      >
        V
      </span>
    ) : (
      ch
    ),
  );
}

function PagePreview({ row }) {
  if (!row) return null;
  return (
    <span className="manual-list-card__chapter">
      {row.source === 'manual' ? (
        <>
          <SpaceMarks text={row.find} joinAgainst={row.replace} />
          {' → '}
          <SpaceMarks text={row.replace} joinAgainst={row.find} />
        </>
      ) : (
        <SpaceMarks text={row.content} />
      )}
    </span>
  );
}

function ChipButton({ selected, label, count, onClick }) {
  return (
    <button
      type="button"
      className={`page-chip${selected ? ' page-chip--current' : ''}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span className="page-chip__page">{label}</span>
      <span className="page-chip__bundle">{count}</span>
    </button>
  );
}

/**
 * 직접 작업 탭 — 수정 리스트 카드 (쪽별 아코디언).
 * @param {{
 *   manualGroups?: import('../lib/ruleEngine.js').GroupedResult[],
 *   layoutMarks?: import('../lib/layoutMark/layoutMarkTypes.js').LayoutMark[],
 *   tocGroups?: object[],
 *   originGroups?: import('../lib/ruleEngine.js').GroupedResult[],
 *   formatPageLabel?: (pageNum: number) => string,
 *   reviewScope?: string,
 *   onSelectInstance?: (inst: object) => void,
 *   onHighlightInstance?: (inst: object) => void,
 *   onSelectToc?: (inst: object) => void,
 *   onGoToPage?: (pageNum: number) => void,
 *   onRemoveManualInstance?: (inst: object) => void,
 *   onRemoveLayoutMark?: (id: string) => void,
 * }} props
 */
export default function ManualListCard({
  manualGroups = [],
  layoutMarks = [],
  tocGroups = [],
  originGroups = [],
  formatPageLabel,
  reviewScope = '',
  onSelectInstance,
  onHighlightInstance,
  onSelectToc,
  onGoToPage,
  onRemoveManualInstance,
  onRemoveLayoutMark,
}) {
  const [query, setQuery] = useState('');
  const [kindIds, setKindIds] = useState(/** @type {string[]} */ ([]));
  const [reviewedMap, setReviewedMap] = useState(() =>
    readReviewedMap(reviewScope),
  );

  useEffect(() => {
    setReviewedMap(readReviewedMap(reviewScope));
  }, [reviewScope]);

  const rows = useMemo(
    () =>
      buildManualListRows({
        manualGroups,
        layoutMarks,
        originGroups,
        formatPageLabel,
      }),
    [manualGroups, layoutMarks, originGroups, formatPageLabel],
  );
  const kindCounts = useMemo(
    () => countManualListKinds(rows, query, 'all', reviewedMap),
    [rows, query, reviewedMap],
  );
  const visible = useMemo(
    () =>
      filterManualListRows({
        rows,
        query,
        tab: 'all',
        kindIds,
        reviewedMap,
      }),
    [rows, query, kindIds, reviewedMap],
  );
  const pages = useMemo(() => groupManualListRowsByPage(visible), [visible]);

  function persistReviewed(next) {
    setReviewedMap(next);
    writeReviewedMap(reviewScope, next);
  }

  function toggleReviewed(key) {
    persistReviewed(
      reviewedMap[key]
        ? Object.fromEntries(
            Object.entries(reviewedMap).filter(([id]) => id !== key),
          )
        : { ...reviewedMap, [key]: true },
    );
  }

  function toggleKind(id) {
    setKindIds((prev) =>
      prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id],
    );
  }

  function goToRow(row) {
    if (row.source === 'manual') {
      onSelectInstance?.(row.payload);
      return;
    }
    if (row.source === 'toc' || row.source === 'body-match') {
      onSelectToc?.(row.payload);
      return;
    }
    onGoToPage?.(row.pageNum);
  }

  function rowRemove(row) {
    if (row.source === 'manual') {
      onRemoveManualInstance?.(row.payload);
      return;
    }
    if (row.source === 'layout') {
      onRemoveLayoutMark?.(row.payload.id);
    }
  }

  return (
    <section
      className="consistency-unified-box consistency-unified-box--manual"
      aria-label={MANUAL_LIST_LABEL}
    >
      <p className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading">
        {MANUAL_LIST_LABEL}
        <span
          className="result-findings-count-circle results-category__findings"
          aria-label={`${rows.length}건`}
        >
          {rows.length}
        </span>
      </p>
      <div className="manual-list-card__toolbar">
        <input
          className="manual-list-card__search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="낱말 또는 쪽수"
          aria-label="낱말 또는 쪽수"
        />
        <div className="manual-list-card__chips" aria-label="유형">
          {MANUAL_LIST_KIND_CHIPS.map((item) => (
            <ChipButton
              key={item.id}
              selected={kindIds.includes(item.id)}
              label={item.label}
              count={kindCounts[item.id] ?? 0}
              onClick={() => toggleKind(item.id)}
            />
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="hint consistency-hint-block">아직 수정이 없습니다.</p>
      ) : pages.length === 0 ? (
        <p className="hint consistency-hint-block">해당하는 줄이 없습니다.</p>
      ) : (
        <ul className="manual-list-card__pages">
          {pages.map((page, pageIndex) => (
            <li key={page.pageNum} className="manual-list-card__page">
              <details
                ref={(el) => {
                  // 첫 쪽은 처음 그릴 때 한 번만 연다. open을 매 렌더 넣으면 칩·확인을 누를 때마다 접힘이 풀린다.
                  if (el && pageIndex === 0 && !el.dataset.initOpen) {
                    el.dataset.initOpen = '1';
                    el.open = true;
                  }
                }}
              >
                <summary className="manual-list-card__summary">
                  <DetailsChevron />
                  <button
                    type="button"
                    className="page-chip"
                    aria-label={`${page.pageLabel}로 이동`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const row = page.rows.find((item) => item.source === 'manual')
                        ?? page.rows[0];
                      if (row?.source === 'manual') {
                        (onHighlightInstance ?? onSelectInstance)?.(row.payload);
                        return;
                      }
                      onGoToPage?.(page.pageNum);
                    }}
                  >
                    <span className="page-chip__page">{page.pageLabel}</span>
                  </button>
                  <span className="manual-list-card__page-count">
                    {page.count}건
                  </span>
                  <PagePreview
                    row={
                      page.rows.find((item) => item.source === 'manual') ??
                      page.rows[0]
                    }
                  />
                  {page.rows[0]?.kind ? (
                    <span className="manual-list-card__batch">
                      {page.rows[0].kind}
                    </span>
                  ) : null}
                </summary>
                <ul className="manual-list-card__rows">
                  {page.rows.map((row) => {
                    const reviewed = Boolean(reviewedMap[row.key]);
                    const canRemove =
                      (row.source === 'manual' && onRemoveManualInstance) ||
                      (row.source === 'layout' && onRemoveLayoutMark);
                    return (
                      <li
                        key={row.key}
                        className={`manual-list-card__row${
                          reviewed ? ' manual-list-card__row--reviewed' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="manual-list-card__main"
                          onClick={() => goToRow(row)}
                        >
                          <span className="manual-list-card__kind">
                            {row.kind}
                          </span>
                          <span className="manual-list-card__body">
                            {row.source === 'manual' ? (
                              <>
                                <SpaceMarks
                                  text={row.find}
                                  joinAgainst={row.replace}
                                />
                                {' → '}
                                <SpaceMarks
                                  text={row.replace}
                                  joinAgainst={row.find}
                                />
                              </>
                            ) : (
                              <SpaceMarks text={row.content} />
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`manual-list-card__confirm${
                            reviewed ? ' manual-list-card__confirm--on' : ''
                          }`}
                          aria-pressed={reviewed}
                          onClick={() => toggleReviewed(row.key)}
                        >
                          {reviewed ? '확인함' : '확인'}
                        </button>
                        {canRemove ? (
                          <button
                            type="button"
                            className="manual-list-card__remove"
                            onClick={() => rowRemove(row)}
                            aria-label={`${row.kind} 지우기`}
                          >
                            <X size={14} strokeWidth={2.25} aria-hidden />
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
