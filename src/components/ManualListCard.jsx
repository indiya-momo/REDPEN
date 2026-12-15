import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import DetailsChevron from './DetailsChevron.jsx';
import ResultPageSummary from './ResultPageSummary.jsx';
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
  groupManualListRows,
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

function ChipButton({ selected, label, count, onClick, onClear, canClear }) {
  return (
    <span className="manual-list-card__chip-wrap">
      <button
        type="button"
        className={`page-chip${selected ? ' page-chip--current' : ''}`}
        aria-pressed={selected}
        onClick={onClick}
      >
        <span className="page-chip__page">{label}</span>
        <span className="page-chip__bundle">{count}</span>
      </button>
      {onClear ? (
        <button
          type="button"
          className="manual-list-card__remove"
          onClick={onClear}
          disabled={!canClear}
          aria-label={`${label} 지우기`}
        >
          <X size={14} strokeWidth={2.25} aria-hidden />
        </button>
      ) : null}
    </span>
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
 *   currentPage?: number,
 *   selectedInstance?: object | null,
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
  currentPage = 0,
  selectedInstance = null,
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
  const pages = useMemo(() => groupManualListRows(visible), [visible]);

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

  function groupReviewed(group) {
    return (
      group.rows.length > 0 &&
      group.rows.every((row) => reviewedMap[row.key])
    );
  }

  function toggleGroupReviewed(group) {
    const allOn = groupReviewed(group);
    const next = { ...reviewedMap };
    for (const row of group.rows) {
      if (allOn) delete next[row.key];
      else next[row.key] = true;
    }
    persistReviewed(next);
  }

  function groupRemove(group) {
    for (const row of group.rows) rowRemove(row);
  }

  function removeKind(kindId) {
    /** @type {object[]} */
    const manuals = [];
    /** @type {string[]} */
    const layoutIds = [];
    for (const row of rows) {
      if (row.kindId !== kindId) continue;
      if (row.source === 'manual') manuals.push(row.payload);
      else if (row.source === 'layout' && row.payload?.id) {
        layoutIds.push(row.payload.id);
      }
    }
    if (manuals.length) onRemoveManualInstance?.(manuals);
    if (layoutIds.length) onRemoveLayoutMark?.(layoutIds);
  }

  function highlightRow(row) {
    if (row?.source === 'manual') {
      (onHighlightInstance ?? onSelectInstance)?.(row.payload);
      return;
    }
    onGoToPage?.(row?.pageNum);
  }

  function phraseAccordion(group, { initOpen = false, nested = false } = {}) {
    const reviewed = groupReviewed(group);
    const canRemoveGroup = group.rows.some(
      (row) =>
        (row.source === 'manual' && onRemoveManualInstance) ||
        (row.source === 'layout' && onRemoveLayoutMark),
    );
    return (
      <details
        className={nested ? 'manual-list-card__nested' : undefined}
        ref={(el) => {
          if (el && initOpen && !el.dataset.initOpen) {
            el.dataset.initOpen = '1';
            el.open = true;
          }
        }}
      >
        <summary className="manual-list-card__summary">
          <DetailsChevron />
          <PagePreview row={group.rows[0]} />
          <span className="manual-list-card__page-count">{group.count}건</span>
          {group.kind ? (
            <span className="manual-list-card__batch">{group.kind}</span>
          ) : null}
          <button
            type="button"
            className={`manual-list-card__confirm${
              reviewed ? ' manual-list-card__confirm--on' : ''
            }`}
            aria-pressed={reviewed}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleGroupReviewed(group);
            }}
          >
            {reviewed ? '확인함' : '확인'}
          </button>
          {canRemoveGroup ? (
            <button
              type="button"
              className="manual-list-card__remove"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                groupRemove(group);
              }}
              aria-label={`${group.kind ?? ''} 지우기`}
            >
              <X size={14} strokeWidth={2.25} aria-hidden />
            </button>
          ) : null}
        </summary>
        <div className="manual-list-card__page-pills">
          <ResultPageSummary
            instances={group.rows.map((row) => row.payload)}
            currentPage={currentPage}
            selectedInstance={selectedInstance}
            formatPageLabel={formatPageLabel}
            onSelectPage={(pageNum) => {
              const row = group.rows.find((item) => item.pageNum === pageNum);
              if (row) highlightRow(row);
              else onGoToPage?.(pageNum);
            }}
            onSelectInstance={(inst) => {
              (onHighlightInstance ?? onSelectInstance)?.(inst);
            }}
          />
        </div>
      </details>
    );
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
          {MANUAL_LIST_KIND_CHIPS.map((item) => {
            const count = kindCounts[item.id] ?? 0;
            const canClear =
              count > 0 &&
              ((item.id === 'manual-add' && !!onRemoveManualInstance) ||
                (item.id !== 'manual-add' && !!onRemoveLayoutMark));
            return (
              <ChipButton
                key={item.id}
                selected={kindIds.includes(item.id)}
                label={item.label}
                count={count}
                onClick={() => toggleKind(item.id)}
                onClear={() => removeKind(item.id)}
                canClear={canClear}
              />
            );
          })}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="hint consistency-hint-block">아직 수정이 없습니다.</p>
      ) : pages.length === 0 ? (
        <p className="hint consistency-hint-block">해당하는 줄이 없습니다.</p>
      ) : (
        <ul className="manual-list-card__pages">
          {pages.map((page, pageIndex) => {
            if (page.type === 'series') {
              const reviewed = groupReviewed(page);
              const canRemoveGroup = page.rows.some(
                (row) =>
                  (row.source === 'manual' && onRemoveManualInstance) ||
                  (row.source === 'layout' && onRemoveLayoutMark),
              );
              return (
                <li key={page.key} className="manual-list-card__page">
                  <details
                    ref={(el) => {
                      if (el && pageIndex === 0 && !el.dataset.initOpen) {
                        el.dataset.initOpen = '1';
                        el.open = true;
                      }
                    }}
                  >
                    <summary className="manual-list-card__summary">
                      <DetailsChevron />
                      <span className="manual-list-card__chapter">
                        {page.seriesLabel}
                      </span>
                      <span className="manual-list-card__page-count">
                        {page.count}건
                      </span>
                      {page.kind ? (
                        <span className="manual-list-card__batch">
                          {page.kind}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className={`manual-list-card__confirm${
                          reviewed ? ' manual-list-card__confirm--on' : ''
                        }`}
                        aria-pressed={reviewed}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleGroupReviewed(page);
                        }}
                      >
                        {reviewed ? '확인함' : '확인'}
                      </button>
                      {canRemoveGroup ? (
                        <button
                          type="button"
                          className="manual-list-card__remove"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            groupRemove(page);
                          }}
                          aria-label={`${page.kind ?? ''} 지우기`}
                        >
                          <X size={14} strokeWidth={2.25} aria-hidden />
                        </button>
                      ) : null}
                    </summary>
                    <ul className="manual-list-card__series-children">
                      {(page.children ?? []).map((child) => (
                        <li key={child.key}>{phraseAccordion(child)}</li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            }
            if (page.type === 'phrase') {
              return (
                <li key={page.key} className="manual-list-card__page">
                  {phraseAccordion(page, { initOpen: pageIndex === 0 })}
                </li>
              );
            }
            return (
            <li key={page.key} className="manual-list-card__page">
              <details
                ref={(el) => {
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
                      highlightRow(page.rows[0]);
                    }}
                  >
                    <span className="page-chip__page">{page.pageLabel}</span>
                  </button>
                  <PagePreview row={page.rows[0]} />
                  <span className="manual-list-card__page-count">
                    {page.count}건
                  </span>
                  {page.rows[0]?.kind ? (
                    <span className="manual-list-card__batch">
                      {page.rows[0].kind}
                    </span>
                  ) : null}
                </summary>
                <ul className="manual-list-card__rows">
                  {page.rows.map((row) => {
                    const rowReviewed = Boolean(reviewedMap[row.key]);
                    const canRemove =
                      (row.source === 'manual' && onRemoveManualInstance) ||
                      (row.source === 'layout' && onRemoveLayoutMark);
                    return (
                      <li
                        key={row.key}
                        className={`manual-list-card__row${
                          rowReviewed ? ' manual-list-card__row--reviewed' : ''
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
                            rowReviewed ? ' manual-list-card__confirm--on' : ''
                          }`}
                          aria-pressed={rowReviewed}
                          onClick={() => toggleReviewed(row.key)}
                        >
                          {rowReviewed ? '확인함' : '확인'}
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
            );
          })}
        </ul>
      )}
    </section>
  );
}
