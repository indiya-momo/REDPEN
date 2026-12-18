import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatSearchHitPosition,
  nextSearchHitIndex,
  prevSearchHitIndex,
  searchManuscript,
} from '../lib/manuscriptWorkbench/searchManuscript.js';
import {
  addManualFinding,
  canAddManualFinding,
  manualAddRejectReason,
} from '../lib/manuscriptWorkbench/addManualFinding.js';
import {
  commitEditedManual,
  instanceToEditDraft,
  unifyEditMemo,
} from '../lib/manuscriptWorkbench/editManualFinding.js';
import {
  countManualInstances,
  manualGlyphShape,
  removeManualInstance,
  removeManualUnifyBundle,
} from '../lib/manuscriptWorkbench/findingsSink.js';
import { searchHitsToGroups } from '../lib/manuscriptWorkbench/searchFindings.js';
import {
  isLayoutMarkMode,
  layoutKindFromMode,
} from '../lib/manuscriptWorkbench/modes.js';
import { checkIdFromOrigin } from '../lib/manuscriptWorkbench/manualCheckOrigin.js';
import {
  MANUAL_LONG_RANGE_HINT_CHARS,
  MANUAL_SOURCE,
} from '../lib/manuscriptWorkbench/types.js';
import {
  hydrateManualGroups,
  mergeManualFindingsForManuscript,
  serializeManualGroups,
} from '../lib/manuscriptWorkbench/persistManualFindings.js';
import { addUnifyChosenManualFindings } from '../lib/unifyChosenToManualFindings.js';
import {
  appendLayoutMark,
  removeLayoutMarkById,
} from '../lib/layoutMark/addLayoutMark.js';
import { LAYOUT_MARK_LABELS } from '../lib/layoutMark/layoutMarkTypes.js';

/**
 * 원고 작업대 상태. 선택·검색은 setGroups/publish를 부르지 않는다.
 * 수정 리스트는 프로젝트(ruleSet.manualFindings)에 저장하되, 항목마다 만든 원고(PDF 파일명)를 붙여
 * 지금 열린 원고의 항목만 불러온다.
 * @param {{
 *   pageTexts: import('../lib/pdfService.js').PageData[],
 *   currentPage: number,
 *   resetKey?: unknown,
 *   projectId?: string,
 *   manuscriptKey?: string,
 *   savedManualFindings?: unknown,
 *   onManualFindingsChange?: (rows: import('../lib/manuscriptWorkbench/persistManualFindings.js').StoredManualFinding[]) => void,
 *   goToPdfPage: (pageNum: number) => void,
 * }} options
 */
export function useManuscriptWorkbench({
  pageTexts,
  currentPage,
  resetKey,
  projectId,
  manuscriptKey = '',
  savedManualFindings,
  onManualFindingsChange,
  goToPdfPage,
}) {
  const manuscript = String(manuscriptKey ?? '').trim();
  const [mode, setMode] = useState(/** @type {string | null} */ (null));
  const [query, setQuery] = useState('');
  const [searchAttempted, setSearchAttempted] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [hits, setHits] = useState(/** @type {import('../lib/manuscriptWorkbench/types.js').TextHit[]} */ ([]));
  const [activeHit, setActiveHit] = useState(
    /** @type {import('../lib/manuscriptWorkbench/types.js').TextHit | null} */ (null),
  );
  const [manualGroups, setManualGroups] = useState(
    /** @type {import('../lib/ruleEngine.js').GroupedResult[]} */ ([]),
  );
  const [draft, setDraft] = useState(
    /** @type {import('../lib/manuscriptWorkbench/types.js').TextHit | null} */ (null),
  );
  const [replace, setReplace] = useState('');
  const [tip, setTip] = useState('');
  const [editingTarget, setEditingTarget] = useState(
    /** @type {{ pageNum: number, index: number } | null} */ (null),
  );
  const [layoutMarks, setLayoutMarks] = useState(
    /** @type {import('../lib/layoutMark/layoutMarkTypes.js').LayoutMark[]} */ ([]),
  );

  const persistRef = useRef(onManualFindingsChange);
  persistRef.current = onManualFindingsChange;
  const skipPersistRef = useRef(true);
  const lastSerializedRef = useRef('');
  const hydratedProjectRef = useRef(/** @type {string | null} */ (null));
  const groupsCountRef = useRef(0);
  groupsCountRef.current = countManualInstances(manualGroups);

  useEffect(() => {
    setLayoutMarks([]);
  }, [resetKey]);

  const savedRef = useRef(savedManualFindings);
  savedRef.current = savedManualFindings;
  const manuscriptRef = useRef(manuscript);
  manuscriptRef.current = manuscript;

  // 프로젝트나 원고가 바뀌면 그 원고에서 만든 항목만 올린다.
  useEffect(() => {
    const id = String(projectId ?? '');
    skipPersistRef.current = true;
    hydratedProjectRef.current = id;
    const next = hydrateManualGroups(savedManualFindings, manuscript);
    lastSerializedRef.current = JSON.stringify(
      serializeManualGroups(next, manuscript),
    );
    setManualGroups(next);
  }, [projectId, manuscript]);

  useEffect(() => {
    const stored = serializeManualGroups(manualGroups, manuscriptRef.current);
    const key = JSON.stringify(stored);
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      lastSerializedRef.current = key;
      return;
    }
    if (key === lastSerializedRef.current) return;
    lastSerializedRef.current = key;
    if (!manuscriptRef.current) return;
    persistRef.current?.(
      mergeManualFindingsForManuscript(
        savedRef.current,
        manuscriptRef.current,
        stored,
      ),
    );
  }, [manualGroups]);

  useEffect(() => {
    const id = String(projectId ?? '');
    if (hydratedProjectRef.current !== id) return;
    if (groupsCountRef.current > 0) return;
    const next = hydrateManualGroups(savedManualFindings, manuscript);
    if (countManualInstances(next) === 0) return;
    skipPersistRef.current = true;
    lastSerializedRef.current = JSON.stringify(
      serializeManualGroups(next, manuscript),
    );
    setManualGroups(next);
  }, [projectId, manuscript, savedManualFindings]);

  useEffect(() => {
    setHits([]);
    setActiveHit(null);
    setDraft(null);
    setQuery('');
    setReplace('');
    setTip('');
    setEditingTarget(null);
    setMode(null);
    setSearchAttempted(false);
    setSearchedQuery('');
  }, [resetKey]);

  const updateQuery = useCallback((next) => {
    setQuery(next);
    setSearchAttempted(false);
  }, []);

  const runSearch = useCallback(() => {
    const q = String(query ?? '').trim();
    if (
      q &&
      q === searchedQuery &&
      searchAttempted &&
      hits.length > 0
    ) {
      const nextAt = nextSearchHitIndex(hits, activeHit);
      const nextHit = hits[nextAt] ?? hits[0] ?? null;
      setActiveHit(nextHit);
      if (nextHit) goToPdfPage(nextHit.pageNum);
      return;
    }
    const next = searchManuscript(pageTexts, q);
    setHits(next);
    setSearchedQuery(q);
    setSearchAttempted(true);
    const first = next[0] ?? null;
    setActiveHit(first);
    if (first) goToPdfPage(first.pageNum);
  }, [
    pageTexts,
    query,
    searchedQuery,
    searchAttempted,
    hits,
    activeHit,
    goToPdfPage,
  ]);

  const stepSearchHit = useCallback(
    (direction) => {
      if (!hits.length) return;
      const at =
        direction < 0
          ? prevSearchHitIndex(hits, activeHit)
          : nextSearchHitIndex(hits, activeHit);
      const nextHit = hits[at] ?? hits[0] ?? null;
      setActiveHit(nextHit);
      if (nextHit) goToPdfPage(nextHit.pageNum);
    },
    [hits, activeHit, goToPdfPage],
  );
  const goPrevHit = useCallback(() => stepSearchHit(-1), [stepSearchHit]);
  const goNextHit = useCallback(() => stepSearchHit(1), [stepSearchHit]);

  const pickHit = useCallback(
    (hit) => {
      if (!hit) return;
      setActiveHit(hit);
      goToPdfPage(hit.pageNum);
      if (mode === 'manual-add') setDraft(hit);
    },
    [goToPdfPage, mode],
  );

  const onTextSelected = useCallback(
    (hit) => {
      if (!hit) return;
      const kind = layoutKindFromMode(mode);
      if (kind) {
        const page = (pageTexts ?? []).find((p) => p.pageNum === hit.pageNum);
        setLayoutMarks((prev) => {
          const next = appendLayoutMark(
            prev,
            { pageNum: hit.pageNum, index: hit.start, kind },
            page,
          );
          return next ?? prev;
        });
        setActiveHit(hit);
        return;
      }
      setDraft(hit);
      setActiveHit(hit);
      setMode((prev) => prev ?? 'manual-add');
    },
    [mode, pageTexts],
  );

  const cancelTextSelection = useCallback(() => {
    setDraft((prev) => (prev?.fromHighlight ? prev : null));
    setActiveHit((prev) => (prev?.fromHighlight ? prev : null));
  }, []);

  const draftPage = useMemo(() => {
    if (!draft) return null;
    return (pageTexts ?? []).find((p) => p.pageNum === draft.pageNum) ?? null;
  }, [draft, pageTexts]);

  const commitBlockedReason = useMemo(() => {
    if (!draft) return '';
    return manualAddRejectReason(
      { ...draft, replace, tip, source: MANUAL_SOURCE },
      draftPage,
    );
  }, [draft, replace, tip, draftPage]);

  const canCommit = Boolean(draft) && !commitBlockedReason;

  const longRangeHint = Boolean(
    draft && draft.end - draft.start >= MANUAL_LONG_RANGE_HINT_CHARS,
  );

  const changeMode = useCallback((next) => {
    setMode(next);
    if (next === 'manual-add') {
      setEditingTarget(null);
      setDraft(null);
      setActiveHit(null);
      setReplace('');
      setTip('');
      return;
    }
    setEditingTarget(null);
  }, []);

  const beginEditManual = useCallback(
    (inst) => {
      const edit = instanceToEditDraft(inst, manualGroups);
      if (!edit) return;
      setDraft(edit.draft);
      setActiveHit(edit.draft);
      setReplace(edit.replace);
      setTip(edit.tip);
      setEditingTarget(edit.editingTarget);
      setMode('manual-add');
      goToPdfPage(edit.draft.pageNum);
    },
    [goToPdfPage, manualGroups],
  );

  const openManualFromOverlay = useCallback(
    (inst) => {
      let edit = instanceToEditDraft(inst, manualGroups);
      if (!edit) {
        const matchedText = String(inst?.matchedText ?? inst?.find ?? '').trim();
        const pageNum = Number(inst?.pageNum);
        if (!matchedText || !Number.isFinite(pageNum)) return;
        const startRaw = Number(inst?.start ?? inst?.index);
        const start = Number.isFinite(startRaw) ? startRaw : 0;
        const endRaw = Number(inst?.end);
        const end =
          Number.isFinite(endRaw) && endRaw > start
            ? endRaw
            : start + matchedText.length;
        const checkId = checkIdFromOrigin(inst);
        edit = {
          draft: {
            pageNum,
            start,
            end,
            matchedText,
            fromHighlight: true,
            ...(inst?.fromUnify === true ? { fromUnify: true } : {}),
            ...(checkId ? { checkId } : {}),
            ...manualGlyphShape(inst),
          },
          replace: String(inst?.suggestedText ?? inst?.replace ?? ''),
          tip: unifyEditMemo(inst, manualGroups),
          editingTarget: {
            pageNum,
            index: Number.isFinite(Number(inst?.index))
              ? Number(inst.index)
              : start,
          },
        };
      }
      const already = (manualGroups ?? []).some((group) =>
        (group.instances ?? []).some(
          (row) =>
            Number(row.pageNum) === edit.editingTarget.pageNum &&
            Number(row.index) === edit.editingTarget.index,
        ),
      );
      setDraft(edit.draft);
      setActiveHit(edit.draft);
      setReplace(edit.replace);
      setTip(edit.tip);
      setEditingTarget(already ? edit.editingTarget : null);
      setMode('manual-add');
      goToPdfPage(edit.draft.pageNum);
    },
    [goToPdfPage, manualGroups],
  );

  const addUnifyChosenToManualList = useCallback(
    (manuals) => {
      if (!manuals?.length) return;
      const { skipped } = addUnifyChosenManualFindings([], manuals, pageTexts);
      setManualGroups(
        (groups) =>
          addUnifyChosenManualFindings(groups, manuals, pageTexts).groups,
      );
      if (skipped > 0 && typeof alert === 'function') {
        alert(`${skipped}건은 원고 위치를 찾지 못해 리스트에 넣지 못했습니다`);
      }
      setMode(null);
    },
    [pageTexts],
  );

  const commitManual = useCallback(() => {
    if (!draft) return;
    const page = (pageTexts ?? []).find((p) => p.pageNum === draft.pageNum);
    const manual = {
      ...draft,
      replace,
      tip,
      source: MANUAL_SOURCE,
    };
    if (!canAddManualFinding(manual, page)) return;
    const target = editingTarget;
    setManualGroups((groups) =>
      target
        ? commitEditedManual(groups, target, manual, page)
        : addManualFinding(groups, manual, page),
    );
    setReplace('');
    setTip('');
    setDraft(null);
    setActiveHit(null);
    setEditingTarget(null);
    setMode(null);
  }, [draft, replace, tip, pageTexts, editingTarget]);

  const removeManual = useCallback((inst) => {
    const list = Array.isArray(inst) ? inst : inst ? [inst] : [];
    if (!list.length) return;
    setManualGroups((groups) => {
      let next = groups;
      for (const row of list) {
        next = row?.unifyBundle
          ? removeManualUnifyBundle(next, row)
          : removeManualInstance(next, row);
      }
      return next;
    });
  }, []);

  const searchGroups = useMemo(
    () => searchHitsToGroups(hits, searchedQuery),
    [hits, searchedQuery],
  );

  const hitPosition = useMemo(() => {
    if (!searchAttempted || hits.length === 0) return '';
    const i = hits.findIndex(
      (hit) =>
        Number(hit.pageNum) === Number(activeHit?.pageNum) &&
        Number(hit.start) === Number(activeHit?.start),
    );
    return formatSearchHitPosition(i < 0 ? 0 : i, hits.length);
  }, [searchAttempted, hits, activeHit]);

  const previewPageHighlights = useMemo(() => {
    /** @type {object[]} */
    const rows = [];
    const hit = draft;
    if (hit && hit.pageNum === currentPage) {
      rows.push({
        start: hit.start,
        end: hit.end,
        primary: true,
        id: 'manuscript-preview',
        tip: '',
        matchedText: hit.matchedText,
        pillarClass:
          'pdf-highlight--pillar-spelling pdf-highlight--search-preview',
      });
    }
    for (const m of layoutMarks) {
      if (Number(m.pageNum) !== currentPage) continue;
      const w = String(m.after ?? '');
      if (!w) continue;
      rows.push({
        start: m.index,
        end: m.index + w.length,
        primary: false,
        id: `layout-${m.id}`,
        tip: LAYOUT_MARK_LABELS[m.kind] ?? m.kind,
        matchedText: w,
        layoutKind: m.kind,
        pillarClass:
          `pdf-highlight--layout-mark pdf-highlight--layout-${m.kind} pdf-highlight--search-preview`,
      });
    }
    return rows;
  }, [draft, currentPage, layoutMarks]);

  const removeLayoutMark = useCallback((id) => {
    const ids = Array.isArray(id) ? id : id ? [id] : [];
    if (!ids.length) return;
    setLayoutMarks((prev) => {
      let next = prev;
      for (const one of ids) next = removeLayoutMarkById(next, one);
      return next;
    });
  }, []);

  const currentPageHasText = useMemo(() => {
    const page = (pageTexts ?? []).find((p) => p.pageNum === currentPage);
    const refs = page?.itemRefs ?? [];
    const text = String(page?.text ?? page?.visualText ?? '');
    return refs.length > 0 && text.length > 0;
  }, [pageTexts, currentPage]);

  return {
    mode,
    setMode: changeMode,
    beginEditManual,
    openManualFromOverlay,
    editing: Boolean(editingTarget),
    query,
    setQuery: updateQuery,
    searchAttempted,
    hits,
    hitPosition,
    activeHit,
    runSearch,
    goPrevHit,
    goNextHit,
    pickHit,
    draft,
    replace,
    setReplace,
    tip,
    setTip,
    commitManual,
    addUnifyChosenToManualList,
    canCommit,
    commitBlockedReason,
    longRangeHint,
    onTextSelected,
    cancelTextSelection,
    manualGroups,
    searchGroups,
    removeManual,
    layoutMarks,
    removeLayoutMark,
    previewPageHighlights,
    currentPageHasText,
    persistNotice: false,
    textLayerEnabled: mode === 'manual-add' || isLayoutMarkMode(mode),
    textHitMode: isLayoutMarkMode(mode) ? 'layout-point' : 'range',
  };
}
