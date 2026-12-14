import ResultPageSummary from './ResultPageSummary.jsx';
import {
  isAuxiliaryDictSolidInstance,
  isAuxiliaryGluedDictSolidInstance,
} from '../lib/auxiliaryDictSolid.js';
import {
  AUXILIARY_SPACING_BREAKDOWN_TIP,
  countAuxiliaryMatchedSpacingSurfaces,
  listAuxiliarySpacingLineParts,
  shouldShowAuxiliarySpacingBreakdown,
} from '../lib/auxiliaryVerbSpacingSummary.js';
import PhraseSlotResultSummary from './PhraseSlotResultSummary.jsx';
import GroupVisibilityCheckbox from './GroupVisibilityCheckbox.jsx';
import ResultsCategoryFolder, {
  ResultsCategoryMeta,
} from './ResultsCategoryFolder.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import OrthographyRefText from './OrthographyRefText.jsx';
import DetailsChevron, { detailsOpenOnceRef } from './DetailsChevron.jsx';
import { Fragment, useEffect, useMemo, useRef } from 'react';
import { getBuiltInTip } from '../lib/builtInRules.js';
import { formatSystemPageLabel } from '../lib/printedPageDisplay.js';
import { cautionResultChipLabel, meaningSplitChipParts } from '../lib/cautionRules.js';
import { getConsistencyResultCardParts } from '../lib/consistencyHighlightTip.js';
import {
  AUXILIARY_VERB_BADGE_LABEL,
  BON_BOJO_DIRECTION,
  BON_BOJO_DIRECTION_TIP,
  BON_BOJO_GLUE_REQUIRED_BADGE,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  BON_BOJO_SPACE_REQUIRED_BADGE,
  bonBojoRequiredBadgeLabel,
} from '../lib/bonBojoRules.js';
import { isAuxiliaryResultGroup } from '../lib/auxiliaryVerbPairUnify.js';
import {
  auxVerbPairStemDictDisplayLemma,
  auxVerbPairStemLabelLinkParts,
  buildAuxVerbPairUnifyStemRows,
  isAuxVerbPairUnifyGroup,
} from '../lib/auxiliaryVerbPairUnifyStemRows.js';

/**
 * @param {readonly { mark: string, instances?: readonly unknown[] }[] | null | undefined} rows
 * @returns {{ spaced: number, glued: number, solid: number }}
 */
function metricCountsFromStemRows(rows) {
  let spaced = 0;
  let glued = 0;
  let solid = 0;
  for (const row of rows ?? []) {
    const n = row.instances?.length ?? 0;
    if (row.mark === '띄움') spaced = n;
    else if (row.mark === '붙임') glued = n;
    else if (row.mark === '합성') solid = n;
  }
  return { spaced, glued, solid };
}

/**
 * 어간 안 matchedText별 표기 줄 — ⑤ 변형 줄과 같은 단위.
 * @param {{ rows?: readonly { mark: string, fix?: boolean, instances?: readonly object[] }[] } | null | undefined} stem
 * @returns {{ text: string, mark: '띄움' | '붙임' | '합성', fix: boolean, instances: object[] }[]}
 */
function surfaceVariantsFromStem(stem) {
  /** @type {Map<string, { text: string, mark: '띄움' | '붙임' | '합성', fix: boolean, instances: object[] }>} */
  const byText = new Map();
  for (const row of stem?.rows ?? []) {
    const mark =
      row.mark === '합성' || row.mark === '붙임' || row.mark === '띄움'
        ? row.mark
        : '띄움';
    for (const inst of row.instances ?? []) {
      const text = String(inst?.matchedText ?? '').trim();
      if (!text) continue;
      const existing = byText.get(text);
      if (existing) {
        existing.instances.push(inst);
        continue;
      }
      byText.set(text, {
        text,
        mark,
        fix: Boolean(row.fix),
        instances: [inst],
      });
    }
  }
  const markOrder = { 띄움: 0, 붙임: 1, 합성: 2 };
  return [...byText.values()].sort((a, b) => {
    const byMark = (markOrder[a.mark] ?? 9) - (markOrder[b.mark] ?? 9);
    if (byMark !== 0) return byMark;
    return a.text.localeCompare(b.text, 'ko');
  });
}

/**
 * @param {{
 *   spaced?: number,
 *   glued?: number,
 *   spacedSolid?: number,
 *   gluedSolid?: number,
 * } | null | undefined} match
 * @returns {{ spaced: number, glued: number, solid: number }}
 */
function metricCountsFromAuxMatch(match) {
  if (!match) return { spaced: 0, glued: 0, solid: 0 };
  return {
    spaced: match.spaced ?? 0,
    glued: match.glued ?? 0,
    solid: (match.spacedSolid ?? 0) + (match.gluedSolid ?? 0),
  };
}

/**
 * [이름(체크·펼침 포함)] [띄움] [붙임] [합성어] [건수]
 * 체크를 이름 칸에 넣어, 머리줄·어간 메트릭 열이 같은 오른쪽 모서리에서 시작하게 한다.
 */
/**
 * 띄움·붙임·합성어·건수 칸. display:contents 로 부모 5열 grid의 직접 자식이 된다.
 * @param {{
 *   spaced?: number,
 *   glued?: number,
 *   solid?: number,
 *   showCounts?: boolean,
 *   countSlot?: import('react').ReactNode,
 * }} props
 */
function AuxMetricRail({
  spaced = 0,
  glued = 0,
  solid = 0,
  showCounts = true,
  countSlot = null,
}) {
  const cells = [
    { key: 'space', label: '띄움', count: spaced },
    { key: 'glue', label: '붙임', count: glued },
    { key: 'solid', label: '합성어', count: solid },
  ];
  return (
    <div className="aux-metric-rail" aria-hidden={showCounts ? undefined : true}>
      {cells.map((cell) => {
        const has = cell.count > 0;
        return (
          <span
            key={cell.key}
            className={`aux-metric-cell aux-metric-cell--${cell.key}${
              has ? '' : ' aux-metric-cell--empty'
            }`}
            aria-hidden={has ? undefined : true}
          >
            {has ? (
              <span className="aux-spacing-solid">
                {cell.label}
                <span
                  className="result-findings-count-plain"
                  aria-label={
                    showCounts ? `${cell.label} ${cell.count}` : cell.label
                  }
                >
                  {showCounts ? cell.count : null}
                </span>
              </span>
            ) : (
              '\u00a0'
            )}
          </span>
        );
      })}
      <span className="aux-metric-rail__count">
        {countSlot ?? '\u00a0'}
      </span>
    </div>
  );
}

const AUXILIARY_DIRECTION_TIPS = new Set(Object.values(BON_BOJO_DIRECTION_TIP));
const AUXILIARY_ALLOW_TIP =
  BON_BOJO_DIRECTION_TIP[BON_BOJO_DIRECTION.ALLOW];
const AUXILIARY_GLUE_TIP =
  BON_BOJO_DIRECTION_TIP[BON_BOJO_DIRECTION.GLUE];
import {
  LITERAL_FIND_FEATURE_LABEL,
  UNIFY_FEATURE_LABEL,
} from '../lib/consistencyRuleLimit.js';
import {
  EDITOR_REVIEW_BADGE_LABEL,
  SPELLING_RULE_BADGE_LABEL,
  LOANWORD_BADGE_LABEL,
} from '../lib/checkResultSummaryFormat.js';
import {
  MANUAL_BADGE_LABEL,
  SEARCH_BADGE_LABEL,
} from '../lib/manuscriptWorkbench/types.js';
import { manualResultCardTip } from '../lib/manuscriptWorkbench/textPartDiff.js';
import CautionDictTip from './CautionDictTip.jsx';
import StdictCorrectionLink from './StdictCorrectionLink.jsx';
import { useStdictLinkIndex } from '../hooks/useStdictLinkIndex.js';
import {
  SPELLING_SECTION_RAN_KEY,
  builtinFolderEntries,
  filterSpellingResultSections,
  partitionConsistencyResultEntries,
  partitionSpellingResultEntries,
  resultsCategoryHeaderChecked,
  sumVisibleFindings,
  countGroupsWithVisibleFindings,
} from '../lib/checkResultsAccordion.js';
import {
  formatPhraseSlotStemStyleSignalText,
  interleavePhraseSlotStemStyleSignals,
} from '../lib/phraseSlotStyleSignal.js';
import {
  RESULT_BUNDLE_CHIP_LABEL,
  formatResultBundleChipText,
} from '../lib/resultBundleChips.js';

/**
 * @param {{
 *   count: number,
 *   shownCount?: number,
 *   className?: string,
 *   ariaLabel?: string,
 * }} props
 */
function ResultFindingsCountCircle({
  count,
  shownCount = count,
  className = '',
  ariaLabel,
  showCounts = true,
}) {
  if (!showCounts) return null;
  const partial = shownCount < count;
  const partialTip = partial ? `표시 ${shownCount}/${count}` : undefined;
  return (
    <CriteriaHoverTip tip={partialTip} variant="wrap">
      <span
        className={`result-findings-count-circle ${className}`.trim()}
        aria-label={
          ariaLabel ??
          (partial ? `표시 ${shownCount}건 / 전체 ${count}건` : `${count}건`)
        }
      >
        {shownCount}
      </span>
    </CriteriaHoverTip>
  );
}

/** 라벨 속 「붙임 필수」「띄움 필수」를 뱃지로 보여 준다. 본조 칸 배지가 있으면 쓰지 않는다. @param {string} text */
function renderLabelWithRequiredBadge(text) {
  const tokens = [
    BON_BOJO_GLUE_REQUIRED_BADGE,
    BON_BOJO_SPACE_REQUIRED_BADGE,
  ];
  /** @type {(string | { badge: string })[]} */
  let chunks = [String(text ?? '')];
  for (const token of tokens) {
    /** @type {(string | { badge: string })[]} */
    const next = [];
    for (const chunk of chunks) {
      if (typeof chunk !== 'string') {
        next.push(chunk);
        continue;
      }
      const parts = chunk.split(token);
      parts.forEach((part, i) => {
        if (part) next.push(part);
        if (i < parts.length - 1) next.push({ badge: token });
      });
    }
    chunks = next;
  }
  return chunks.map((chunk, i) =>
    typeof chunk === 'string' ? (
      <Fragment key={i}>{chunk}</Fragment>
    ) : (
      <span key={i} className="bon-bojo-required-badge">
        {chunk.badge}
      </span>
    ),
  );
}

/**
 * 카테고리 헤더 — 맞춤법 검수 체크리스트와 같은 > · 체크박스.
 * @param {{
 *   label: string,
 *   entries: ResultEntry[],
 *   isGroupVisible: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => boolean,
 *   onToggleVisibility: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => void,
 * }} props
 */
function ResultsCategorySelectAll({
  label,
  entries,
  isGroupVisible,
  onToggleVisibility,
  includedInRun = false,
}) {
  const ref = useRef(/** @type {HTMLInputElement | null} */ (null));
  const visibles = entries.map((e) => isGroupVisible(e.source, e.group));
  const allChecked = resultsCategoryHeaderChecked(
    entries,
    isGroupVisible,
    includedInRun,
  );
  const noneChecked = visibles.length === 0 || visibles.every((v) => !v);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate =
        visibles.length > 0 && !allChecked && !noneChecked;
    }
  }, [allChecked, noneChecked, visibles.length]);

  return (
    <label
      className="results-category__select-all"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <input
        ref={ref}
        type="checkbox"
        checked={allChecked}
        disabled={entries.length === 0}
        onChange={() => {
          const next = !allChecked;
          for (const { group, source } of entries) {
            if (isGroupVisible(source, group) !== next) {
              onToggleVisibility(source, group);
            }
          }
        }}
        aria-label={`${label} PDF 표시`}
      />
    </label>
  );
}

/**
 * @typedef {import('../utils/main-screen-helpers.js').TabEntry} ResultEntry
 */

/**
 * @param {{
 *   viewSource: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 *   ruleCount: number,
 *   totalFindings: number,
 *   visibleTotalFindings?: number,
 * }} props
 */
/**
 * ①~③ 요약 칩. 누르면 그 칸을 펼친다.
 * @param {{
 *   sections: Array<{ id: string, number?: number, findingsCount: number }>,
 *   onOpen: (id: string) => void,
 * }} props
 */
function ResultBundleChips({ sections, onOpen, showCounts = true }) {
  const chips = sections.filter((section) => section.number);
  if (chips.length === 0) return null;
  return (
    <div className="results-bundle-chips" role="toolbar" aria-label="결과 묶음">
      {chips.map((section) => (
        <button
          key={section.id}
          type="button"
          className={`results-bundle-chip results-bundle-chip--${section.id}`}
          onClick={() => onOpen(section.id)}
        >
          {showCounts
            ? formatResultBundleChipText(section.id, section.findingsCount)
            : (RESULT_BUNDLE_CHIP_LABEL[section.id] ?? section.id)}
        </button>
      ))}
    </div>
  );
}

function ResultHeaderSummary({
  viewSource,
  spellingCheckDone,
  ruleCount,
  totalFindings,
  visibleTotalFindings,
  showCounts = true,
}) {
  const totalShown =
    visibleTotalFindings === undefined ? totalFindings : visibleTotalFindings;
  const totalFindingsNode = (
    <span className="results-header__total-findings results-findings-meta">
      <span className="results-findings-meta__label">전체 발견</span>
      <ResultFindingsCountCircle
        count={totalFindings}
        shownCount={totalShown}
        className="results-header__total-count"
        showCounts={showCounts}
      />
    </span>
  );

  if (
    (viewSource === 'spelling' || viewSource === 'consistency') &&
    spellingCheckDone
  ) {
    return (
      <div className="results-header results-header--total-only">
        {totalFindingsNode}
      </div>
    );
  }

  return (
    <div className="results-header">
      <div className="results-header__stats">
        기준 <span className="results-header__rule-chip">{ruleCount}</span> 적용
      </div>
      <span className="results-header__total-findings results-findings-meta">
        <span className="results-findings-meta__label">전체 발견 기준</span>
        <ResultFindingsCountCircle
          count={totalFindings}
          className="results-header__total-count"
          showCounts={showCounts}
        />
      </span>
    </div>
  );
}

/**
 * 본조 페이지 뱃지 — 띄움 표면, 붙임 표면 순. 각 묶음은 페이지 순.
 * @param {import('../lib/ruleEngine.js').MatchInstance[]} instances
 */
function auxiliarySpacingBadgeRows(instances) {
  /** @type {import('../lib/ruleEngine.js').MatchInstance[]} */
  const spaced = [];
  /** @type {import('../lib/ruleEngine.js').MatchInstance[]} */
  const glued = [];
  for (const inst of instances ?? []) {
    const text = String(inst?.matchedText ?? '').trim();
    if (/\s/.test(text)) spaced.push(inst);
    else glued.push(inst);
  }
  return [
    ['띄움', spaced],
    ['붙임', glued],
  ].filter(([, list]) => list.length > 0);
}

/**
 * @param {Record<string, unknown> & {
 *   instances: import('../lib/ruleEngine.js').MatchInstance[],
 *   isInstanceVisible?: (inst: import('../lib/ruleEngine.js').MatchInstance) => boolean,
 *   onSetInstancesVisibility?: (
 *     instances: import('../lib/ruleEngine.js').MatchInstance[],
 *     visible: boolean,
 *   ) => void,
 * }} props
 */
function AuxiliarySpacingPageRows(props) {
  const { isInstanceVisible, onSetInstancesVisibility, ...summaryProps } =
    props;
  /** @type {import('../lib/ruleEngine.js').MatchInstance[]} */
  const primary = [];
  /** @type {import('../lib/ruleEngine.js').MatchInstance[]} */
  const gluedSolid = [];
  for (const inst of props.instances ?? []) {
    if (isAuxiliaryGluedDictSolidInstance(inst)) gluedSolid.push(inst);
    else primary.push(inst);
  }
  /** @type {[string, import('../lib/ruleEngine.js').MatchInstance[]][]} */
  const rows = [
    ...auxiliarySpacingBadgeRows(primary),
    ...(gluedSolid.length > 0 ? [['합성', gluedSolid]] : []),
  ];
  if (!rows.length) return null;
  return (
    <div className="aux-spacing-pages">
      {rows.map(([mark, list]) => {
        const visibleCount = list.filter((inst) =>
          isInstanceVisible ? isInstanceVisible(inst) : true,
        ).length;
        const mode =
          visibleCount === 0
            ? 'hidden'
            : visibleCount < list.length
              ? 'partial'
              : 'visible';
        return (
          <div className="aux-spacing-pages__row" key={mark}>
            {onSetInstancesVisibility ? (
              <label
                className="result-visibility-toggle aux-spacing-pages__toggle"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <GroupVisibilityCheckbox
                  mode={mode}
                  label={mark}
                  onToggle={() =>
                    onSetInstancesVisibility(list, mode !== 'visible')
                  }
                />
              </label>
            ) : null}
            <span className="aux-spacing-pages__mark">{mark}</span>
            <ResultPageSummary
              {...summaryProps}
              instances={list}
              isInstanceVisible={isInstanceVisible}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * 통일 묶음 인스턴스 → 세트 카드 인스턴스(표시·숨김·하이라이트 키 맞춤).
 * @param {import('../lib/ruleEngine.js').GroupedResult} setGroup
 * @param {import('../lib/ruleEngine.js').MatchInstance} unifyInst
 */
function resolveSetInstance(setGroup, unifyInst) {
  const page = unifyInst?.pageNum;
  const index = unifyInst?.index;
  const text = String(unifyInst?.matchedText ?? '');
  const hit = (setGroup.instances ?? []).find(
    (inst) =>
      inst.pageNum === page &&
      inst.index === index &&
      String(inst.matchedText ?? '') === text,
  );
  if (!hit) return unifyInst;
  // 대치는 통일 묶음 방향 유지(세트 카드 대치로 덮지 않음)
  const suggested = String(unifyInst?.suggestedText ?? '').trim();
  if (!suggested || suggested === String(hit.suggestedText ?? '').trim()) {
    return hit;
  }
  return { ...hit, suggestedText: suggested };
}

/**
 * @param {{
 *   tree: import('../lib/auxiliaryVerbPairUnifyStemRows.js').AuxVerbPairUnifyStemTree,
 *   setGroup: import('../lib/ruleEngine.js').GroupedResult,
 *   source: 'spelling' | 'consistency',
 *   currentPage: number,
 *   selectedInstance?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   formatPageLabel: (systemPage: number) => string,
 *   isInstanceVisible?: (source: string, group: object, inst: object) => boolean,
 *   onToggleInstanceVisibility?: (source: string, group: object, inst: object) => void,
 *   onSetInstancesVisibility?: (source: string, group: object, instances: object[], visible: boolean) => void,
 *   onSelectInstance?: (inst: object, source: string) => void,
 *   onSelectPageInGroup: (pageNum: number, instances: object[], source: string) => void,
 *   showCounts?: boolean,
 *   stdictLinkIndex?: Record<string, number[]> | null,
 * }} props
 */
function AuxVerbPairUnifyStemTree({
  tree,
  setGroup,
  source,
  currentPage,
  selectedInstance,
  formatPageLabel,
  isInstanceVisible,
  onToggleInstanceVisibility,
  onSetInstancesVisibility,
  onSelectInstance,
  onSelectPageInGroup,
  showCounts = true,
  stdictLinkIndex = null,
}) {
  if (!tree.stems.length) return null;

  return (
    <div className="aux-pair-unify-tree">
      {tree.stems.map((stem) => {
        const stemList = stem.rows.flatMap((row) =>
          row.instances.map((inst) => resolveSetInstance(setGroup, inst)),
        );
        const stemShown = stemList.filter((inst) =>
          isInstanceVisible
            ? isInstanceVisible(source, setGroup, inst)
            : true,
        ).length;
        const stemMode =
          stemShown === 0
            ? 'hidden'
            : stemShown < stemList.length
              ? 'partial'
              : 'visible';
        const mixed = Boolean(stem.badge);
        const metrics = metricCountsFromStemRows(stem.rows);
        const surfaces = surfaceVariantsFromStem(stem);
        const dictDisplay = auxVerbPairStemDictDisplayLemma(stem);
        const longCompound = Boolean(
          setGroup?.auxSplitLongCompound ||
            String(setGroup?.bonBojoItemId ?? '').trim() ===
              BON_BOJO_LONG_COMPOUND_SPLIT_ID,
        );
        const labelParts = auxVerbPairStemLabelLinkParts(stem, {
          longCompound,
        });
        return (
          <details
            className={[
              'aux-pair-unify-tree__stem',
              mixed ? 'aux-pair-unify-tree__stem--mixed' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            key={stem.label}
            ref={detailsOpenOnceRef(mixed)}
            onClick={(e) => e.stopPropagation()}
          >
            <summary className="aux-metric-row aux-pair-unify-tree__stem-summary">
              <div className="aux-pair-unify-tree__stem-name">
                {onSetInstancesVisibility ? (
                  <label
                    className="result-visibility-toggle aux-pair-unify-tree__stem-toggle"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <GroupVisibilityCheckbox
                      mode={stemMode}
                      label={dictDisplay || stem.label}
                      onToggle={() =>
                        onSetInstancesVisibility(
                          source,
                          setGroup,
                          stemList,
                          stemMode !== 'visible',
                        )
                      }
                    />
                  </label>
                ) : (
                  <span
                    className="aux-pair-unify-tree__stem-toggle-spacer"
                    aria-hidden
                  />
                )}
                <DetailsChevron />
                <span className="aux-pair-unify-tree__stem-label">
                  {labelParts.plain != null ? (
                    labelParts.plain
                  ) : (
                    <>
                      <StdictCorrectionLink
                        word={labelParts.word}
                        index={stdictLinkIndex}
                        fallback="search"
                      >
                        {labelParts.word}
                      </StdictCorrectionLink>
                      {labelParts.rest}
                    </>
                  )}
                </span>
              </div>
              <AuxMetricRail
                spaced={metrics.spaced}
                glued={metrics.glued}
                solid={metrics.solid}
                showCounts={showCounts}
              />
            </summary>
            <ul className="aux-pair-unify-tree__surfaces">
              {surfaces.map((surface) => {
                const list = surface.instances.map((inst) =>
                  resolveSetInstance(setGroup, inst),
                );
                const markLabel =
                  surface.mark === '합성'
                    ? '합성'
                    : surface.mark === '붙임'
                      ? '붙임'
                      : '띄움';
                return (
                  <li
                    className="aux-pair-unify-tree__surface"
                    key={`${stem.label}:${surface.text}:${markLabel}`}
                  >
                    <div className="aux-pair-unify-tree__surface-row">
                      <span
                        className="aux-pair-unify-tree__surface-spacer"
                        aria-hidden
                      />
                      <span className="aux-pair-unify-tree__surface-text">
                        {surface.text}
                      </span>
                      <span className="aux-pair-unify-tree__surface-count">
                        ({markLabel}) {list.length}회
                      </span>
                    </div>
                    <ResultPageSummary
                      pillClass={() => {
                        if (surface.fix) return 'page-chip--aux-unify-fix';
                        if (surface.mark === '합성')
                          return 'page-chip--aux-solid';
                        return '';
                      }}
                      instances={list}
                      currentPage={currentPage}
                      selectedInstance={selectedInstance}
                      formatPageLabel={formatPageLabel}
                      onSelectPage={(pageNum) =>
                        onSelectPageInGroup(pageNum, list, source)
                      }
                      onSelectInstance={
                        onSelectInstance
                          ? (inst) => onSelectInstance(inst, source)
                          : undefined
                      }
                      isInstanceVisible={
                        isInstanceVisible
                          ? (inst) =>
                              isInstanceVisible(source, setGroup, inst)
                          : undefined
                      }
                      onToggleInstanceVisibility={
                        onToggleInstanceVisibility
                          ? (inst) =>
                              onToggleInstanceVisibility(
                                source,
                                setGroup,
                                inst,
                              )
                          : undefined
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

/**
 * @param {{
 *   entries: ResultEntry[],
 *   currentPage: number,
 *   activeGroup: import('../lib/ruleEngine.js').GroupedResult | null,
 *   totalFindings: number,
 *   ruleCount: number,
 *   viewSource: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 *   isGroupVisible: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => boolean,
 *   groupVisibilityMode?: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => 'visible' | 'partial' | 'hidden',
 *   visibleInstanceCount?: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => number,
 *   isInstanceVisible?: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult, inst: import('../lib/ruleEngine.js').MatchInstance) => boolean,
 *   onToggleVisibility: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult) => void,
 *   onToggleInstanceVisibility?: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult, inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   onSetInstancesVisibility?: (source: 'spelling' | 'consistency', group: import('../lib/ruleEngine.js').GroupedResult, instances: import('../lib/ruleEngine.js').MatchInstance[], visible: boolean) => void,
 *   onSelectInstance?: (inst: import('../lib/ruleEngine.js').MatchInstance, source: 'spelling' | 'consistency') => void,
 *   isSameGroupAsSelected: (group: import('../lib/ruleEngine.js').GroupedResult, source: 'spelling' | 'consistency') => boolean,
 *   onSelectGroup: (group: import('../lib/ruleEngine.js').GroupedResult, source: 'spelling' | 'consistency') => void,
 *   onSelectPageInGroup: (pageNum: number, instances: import('../lib/ruleEngine.js').MatchInstance[], source: 'spelling' | 'consistency') => void,
 *   selectedInstance?: import('../lib/ruleEngine.js').MatchInstance | null,
 *   formatPageLabel?: (systemPage: number) => string,
 *   customRules?: import('../lib/ruleTypes.js').Rule[],
 *   pageTexts?: { text?: string }[],
 *   onRemoveManualInstance?: (inst: import('../lib/ruleEngine.js').MatchInstance) => void,
 *   unifySlot?: import('react').ReactNode,
 *   unifyFindingCount?: number,
 *   hasUnifyBundle?: boolean,
 *   ran?: Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null,
 *   embedded?: boolean,
 * }} props
 */
/**
 * 맞춤법 카드. 고칠 말은 색인 후보 1개면 직결, 아니면 검색 화면.
 * 동사·형용사 카드는 색인(사전형 표제어)에 없으면 검색 링크로 대신하지 않고 링크를 달지 않는다.
 * @param {{ label?: string, index?: Record<string, number[]> | null, predicate?: boolean }} props
 */
/**
 * 뜻 갈림 카드 제목. 붙여 쓴 표제어만 사전으로 연다.
 * @param {{ group: import('../lib/ruleEngine.js').GroupedResult, index?: Record<string, number[]> | null }} props
 */
function CautionMeaningSplitChip({ group, index }) {
  const label = cautionResultChipLabel(group);
  const split = String(group?.cautionId ?? '').startsWith('dict-auto-split:');
  const parts = split ? meaningSplitChipParts(label) : null;
  if (!parts) return label;
  return (
    <>
      {parts.head}
      {', '}
      <StdictCorrectionLink word={parts.joined} index={index} fallback="search">
        {parts.joined}
      </StdictCorrectionLink>
    </>
  );
}

function SpellingCorrectionChipLabel({ label, index, predicate = false }) {
  const parts = String(label ?? '').split(', ');
  if (!parts.length || (parts.length === 1 && !parts[0])) return null;
  return parts.map((part, i) => {
    const sep = ' → ';
    const at = part.indexOf(sep);
    const comma = i > 0 ? ', ' : null;
    if (at < 0) {
      return (
        <span key={`${part}-${i}`}>
          {comma}
          {part}
        </span>
      );
    }
    const find = part.slice(0, at);
    const replace = part.slice(at + sep.length);
    return (
      <span key={`${find}-${replace}-${i}`}>
        {comma}
        {find}
        {sep}
        <StdictCorrectionLink
          word={replace}
          index={index}
          fallback={predicate ? undefined : 'search'}
        />
      </span>
    );
  });
}

export default function CheckResultsPanel({
  entries,
  currentPage,
  activeGroup,
  totalFindings,
  ruleCount,
  viewSource,
  spellingCheckDone,
  isGroupVisible,
  groupVisibilityMode,
  visibleInstanceCount,
  isInstanceVisible,
  onToggleVisibility,
  onToggleInstanceVisibility,
  onSetInstancesVisibility,
  onSelectInstance,
  isSameGroupAsSelected,
  onSelectGroup,
  onSelectPageInGroup,
  selectedInstance = null,
  formatPageLabel: formatPageLabelProp,
  customRules = [],
  pageTexts: _pageTexts = [],
  onRemoveManualInstance,
  unifySlot = null,
  unifyFindingCount = 0,
  hasUnifyBundle = false,
  ran = null,
  embedded = false,
  showCounts = true,
}) {
  const showUnifyChip = Boolean(unifySlot) || hasUnifyBundle;
  const pageLabel = formatPageLabelProp ?? formatSystemPageLabel;
  /** 표준국어대사전 색인(없거나 읽기 실패면 null → 링크 없이 글자만) */
  const stdictLinkIndex = useStdictLinkIndex();

  /** 검사에 잡힌 항목만 — 직접 추가는 하단 수정 리스트에서만 */
  const displayEntries = (entries ?? []).filter(
    (entry) => entry?.group?.category !== 'manual',
  );

  const spellingTone =
    viewSource === 'consistency'
      ? 'consistency'
      : activeGroup?.category === 'caution'
        ? 'caution'
        : 'builtin';

  const spellingParts = useMemo(
    () => partitionSpellingResultEntries(displayEntries),
    [displayEntries],
  );
  const accordionRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const openSpellingBundle = (id) => {
    if (id === 'unifyFind') {
      const el = document.getElementById('all-check-unify-find');
      if (el instanceof HTMLDetailsElement) el.open = true;
      el?.scrollIntoView({ block: 'nearest' });
      return;
    }
    const el = accordionRef.current?.querySelector(
      `details.results-category--${id}`,
    );
    if (!(el instanceof HTMLDetailsElement)) return;
    el.open = true;
    el.scrollIntoView({ block: 'nearest' });
  };

  const consistencyParts = useMemo(
    () => partitionConsistencyResultEntries(displayEntries, customRules),
    [displayEntries, customRules],
  );

  const auxiliarySetEntries = useMemo(
    () =>
      consistencyParts.auxiliary.filter(
        (entry) => entry.group?.patternKind === 'auxiliary-verb',
      ),
    [consistencyParts.auxiliary],
  );
  const auxiliaryUnifyGroups = useMemo(
    () =>
      consistencyParts.auxiliary
        .filter((entry) => isAuxVerbPairUnifyGroup(entry.group))
        .map((entry) => entry.group),
    [consistencyParts.auxiliary],
  );
  const auxiliaryHasUnifyTree = useMemo(
    () =>
      auxiliarySetEntries.some((entry) => {
        const tree = buildAuxVerbPairUnifyStemRows({
          setGroup: entry.group,
          unifyGroups: auxiliaryUnifyGroups,
        });
        return tree.stems.length > 0;
      }),
    [auxiliarySetEntries, auxiliaryUnifyGroups],
  );

  /** @param {ResultEntry} entry */
  const renderResultEntry = ({ group, source }) => {
    if (isAuxVerbPairUnifyGroup(group)) return null;
    const first = group.instances[0];
    const count = group.instances.length;
    const hasOnCurrentPage = group.instances.some(
      (i) => i.pageNum === currentPage,
    );
    const isCaution = group.category === 'caution';
    const isLoanword = group.category === 'loanword';
    const isConsistency = source === 'consistency';
    const visible = isGroupVisible(source, group);
    const visMode = groupVisibilityMode
      ? groupVisibilityMode(source, group)
      : visible
        ? 'visible'
        : 'hidden';
    const shownCount = visibleInstanceCount
      ? visibleInstanceCount(source, group)
      : count;
    const consistencyPartsForCard = isConsistency
      ? getConsistencyResultCardParts(group, customRules)
      : null;
    const isSearch = group.category === 'manuscript-search';
    const tipText =
      group.category === 'manual'
        ? manualResultCardTip(group)
        : (group.tip || '').trim() ||
          (source === 'spelling' && !isCaution && !isSearch
            ? getBuiltInTip(group.find, group.replace, group.spellingRuleId)
            : '');
    // 방향 안내는 카드 본문 tip으로 올리지 않는다. 붙임 필수 tip은 결과 칸에서 뺀다.
    const isAuxDirectionTip = AUXILIARY_DIRECTION_TIPS.has(tipText);
    const isAuxSet = group.patternKind === 'auxiliary-verb';
    const isAuxResult = isAuxiliaryResultGroup(group) && !isAuxVerbPairUnifyGroup(group);
    const stemTree = isAuxSet
      ? buildAuxVerbPairUnifyStemRows({
          setGroup: group,
          unifyGroups: auxiliaryUnifyGroups,
        })
      : null;
    const showStemTree = Boolean(stemTree && stemTree.stems.length > 0);
    const auxiliaryAllowTip =
      isAuxSet && tipText === AUXILIARY_ALLOW_TIP ? tipText : '';
    const auxiliarySpaceDirectionTip =
      isAuxSet &&
      isAuxDirectionTip &&
      tipText !== AUXILIARY_ALLOW_TIP &&
      tipText !== AUXILIARY_GLUE_TIP
        ? tipText
        : '';
    const showCardTip =
      Boolean(tipText) &&
      !isAuxDirectionTip &&
      (!isConsistency || count === 0 || isAuxResult);
    const selected = isSameGroupAsSelected(group, source);
    const auxiliarySpacing = isAuxSet
      ? countAuxiliaryMatchedSpacingSurfaces(
          group.instances,
          isAuxiliaryDictSolidInstance,
        )
      : null;
    const useAuxMetricGrid = Boolean(
      isAuxSet &&
        (showStemTree ||
          (auxiliarySpacing &&
            shouldShowAuxiliarySpacingBreakdown(auxiliarySpacing))),
    );
    const auxiliarySpacingParts =
      isAuxSet && !useAuxMetricGrid
        ? listAuxiliarySpacingLineParts(
            auxiliarySpacing &&
              shouldShowAuxiliarySpacingBreakdown(auxiliarySpacing)
              ? auxiliarySpacing
              : null,
          )
        : [];
    const auxMetricCounts = useAuxMetricGrid
      ? metricCountsFromAuxMatch(auxiliarySpacing)
      : null;
    const requiredBadge = isAuxSet
      ? bonBojoRequiredBadgeLabel(group.bonBojoItemId)
      : '';
    const cardLabel =
      consistencyPartsForCard?.label || group.label || '';

    return (
      <li key={`${source}-${group.label}-${group.find}`}>
        <div
          className={`result-card ${
            selected ? 'result-card--active' : ''
          } ${hasOnCurrentPage ? 'result-card--on-page' : ''} ${
            !visible ? 'result-card--hidden' : ''
          } ${
            isConsistency
              ? 'result-card--consistency'
              : isCaution
                ? 'result-card--caution'
                : isLoanword
                  ? 'result-card--loanword'
                  : 'result-card--builtin'
          }${useAuxMetricGrid ? ' result-card--aux-metric-grid' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => onSelectGroup(group, source)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectGroup(group, source);
            }
          }}
        >
          <div
            className={`result-card-head${
              useAuxMetricGrid ? ' result-card-head--aux-metric-grid' : ''
            }`}
          >
            {useAuxMetricGrid ? null : (
              <CriteriaHoverTip tip="PDF에 표시">
                <label
                  className="result-visibility-toggle"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <GroupVisibilityCheckbox
                    mode={visMode}
                    label={group.label}
                    onToggle={() => onToggleVisibility(source, group)}
                  />
                </label>
              </CriteriaHoverTip>
            )}
            <div
              className={`result-card-head-main${
                useAuxMetricGrid ? ' aux-set-head-name' : ''
              }`}
            >
              {useAuxMetricGrid ? (
                <CriteriaHoverTip tip="PDF에 표시">
                  <label
                    className="result-visibility-toggle aux-set-head-toggle"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <GroupVisibilityCheckbox
                      mode={visMode}
                      label={group.label}
                      onToggle={() => onToggleVisibility(source, group)}
                    />
                  </label>
                </CriteriaHoverTip>
              ) : null}
              <span className="result-rule">
                {isConsistency ? (
                  <>
                    <span className="consistency-result-chip">
                      {requiredBadge
                        ? cardLabel
                        : renderLabelWithRequiredBadge(cardLabel)}
                    </span>
                    {requiredBadge ? (
                      <span className="bon-bojo-required-badge">
                        {requiredBadge}
                      </span>
                    ) : null}
                    {auxiliaryAllowTip ? (
                      <span className="aux-direction-tip-inline aux-direction-tip-inline--allow-head">
                        <OrthographyRefText
                          text={auxiliaryAllowTip.replace(/\(제47항\)/g, '')}
                        />
                      </span>
                    ) : null}
                    {auxiliarySpacingParts.length > 0 ? (
                      <CriteriaHoverTip tip={AUXILIARY_SPACING_BREAKDOWN_TIP}>
                        <span className="aux-spacing-breakdown">
                          {auxiliarySpacingParts.map((part, index) => (
                            <span key={part.key}>
                              {index > 0 ? part.sep : null}
                              <span className="aux-spacing-solid">
                                {part.label}
                                <span
                                  className="result-findings-count-plain"
                                  aria-label={
                                    showCounts
                                      ? `${part.label} ${part.count}`
                                      : part.label
                                  }
                                >
                                  {showCounts ? part.count : null}
                                </span>
                              </span>
                            </span>
                          ))}
                        </span>
                      </CriteriaHoverTip>
                    ) : null}
                    {auxiliarySpaceDirectionTip ? (
                      <span className="aux-pair-unify-tree__surface-count">
                        <OrthographyRefText
                          text={
                            auxiliarySpaceDirectionTip.startsWith(
                              BON_BOJO_SPACE_REQUIRED_BADGE,
                            )
                              ? auxiliarySpaceDirectionTip.slice(
                                  BON_BOJO_SPACE_REQUIRED_BADGE.length,
                                )
                              : auxiliarySpaceDirectionTip
                          }
                        />
                      </span>
                    ) : null}
                  </>
                ) : isCaution ? (
                  <span className="caution-result-chip">
                    <CautionMeaningSplitChip
                      group={group}
                      index={stdictLinkIndex}
                    />
                  </span>
                ) : isLoanword ? (
                  <span className="spelling-result-chip">
                    {group.label ||
                      (first
                        ? `${first.matchedText} → ${first.suggestedText}`
                        : '')}
                  </span>
                ) : (
                  <span className="spelling-result-chip">
                    <SpellingCorrectionChipLabel
                      label={
                        group.label ||
                        (first
                          ? `${first.matchedText} → ${first.suggestedText}`
                          : '')
                      }
                      index={stdictLinkIndex}
                      predicate={String(group.dividerLabel ?? '').includes('동사')}
                    />
                  </span>
                )}
              </span>
            </div>
            {useAuxMetricGrid && auxMetricCounts ? (
              <AuxMetricRail
                spaced={auxMetricCounts.spaced}
                glued={auxMetricCounts.glued}
                solid={auxMetricCounts.solid}
                showCounts={showCounts}
                countSlot={(() => {
                  const spacingTotal =
                    (auxMetricCounts.spaced ?? 0) +
                    (auxMetricCounts.glued ?? 0);
                  return (
                    <ResultFindingsCountCircle
                      count={spacingTotal}
                      shownCount={spacingTotal}
                      className="result-card-head__findings-count"
                      ariaLabel={`띄움·붙임 ${spacingTotal}`}
                      showCounts={showCounts}
                    />
                  );
                })()}
              />
            ) : (
              <ResultFindingsCountCircle
                count={count}
                shownCount={shownCount}
                className="result-card-head__findings-count"
                showCounts={showCounts}
              />
            )}
            {group.category === 'manual' && onRemoveManualInstance ? (
              <button
                type="button"
                className="result-card-remove-manual"
                onClick={(event) => {
                  event.stopPropagation();
                  for (const inst of group.instances ?? []) {
                    onRemoveManualInstance(inst);
                  }
                }}
              >
                지우기
              </button>
            ) : null}
          </div>
          {showCardTip || group.instances.length > 0 ? (
            <div
              className={`result-card-detail${
                isAuxSet && showStemTree && stemTree
                  ? ' result-card-detail--aux-stem-tree'
                  : ''
              }`}
            >
              {showCardTip ? (
                <span className="result-card-tip-inline">
                  {isCaution ? (
                    <CautionDictTip
                      text={tipText}
                      chipLabel={cautionResultChipLabel(group)}
                      itemId={group.cautionId}
                      index={stdictLinkIndex}
                    />
                  ) : (
                    <OrthographyRefText text={tipText} />
                  )}
                </span>
              ) : null}
              {group.patternKind === 'phrase-slot-find' ? (
                <PhraseSlotResultSummary
                  instances={group.instances}
                  currentPage={currentPage}
                  selectedInstance={selectedInstance}
                  formatPageLabel={pageLabel}
                  onSelectPage={(pageNum, fillInstances) =>
                    onSelectPageInGroup(pageNum, fillInstances, source)
                  }
                  onSelectInstance={
                    onSelectInstance
                      ? (inst) => onSelectInstance(inst, source)
                      : undefined
                  }
                  isInstanceVisible={
                    isInstanceVisible
                      ? (inst) => isInstanceVisible(source, group, inst)
                      : undefined
                  }
                  onToggleInstanceVisibility={
                    onToggleInstanceVisibility
                      ? (inst) =>
                          onToggleInstanceVisibility(source, group, inst)
                      : undefined
                  }
                />
              ) : isAuxSet && showStemTree && stemTree ? (
                <AuxVerbPairUnifyStemTree
                  tree={stemTree}
                  setGroup={group}
                  source={source}
                  currentPage={currentPage}
                  selectedInstance={selectedInstance}
                  formatPageLabel={pageLabel}
                  isInstanceVisible={isInstanceVisible}
                  onToggleInstanceVisibility={onToggleInstanceVisibility}
                  onSetInstancesVisibility={onSetInstancesVisibility}
                  onSelectInstance={onSelectInstance}
                  onSelectPageInGroup={onSelectPageInGroup}
                  showCounts={showCounts}
                  stdictLinkIndex={stdictLinkIndex}
                />
              ) : isAuxSet ? (
                <AuxiliarySpacingPageRows
                  pillClass={(inst) =>
                    isAuxiliaryDictSolidInstance(inst)
                      ? 'page-chip--aux-solid'
                      : ''
                  }
                  instances={group.instances}
                  currentPage={currentPage}
                  selectedInstance={selectedInstance}
                  formatPageLabel={pageLabel}
                  onSelectPage={(pageNum) =>
                    onSelectPageInGroup(pageNum, group.instances, source)
                  }
                  onSelectInstance={
                    onSelectInstance
                      ? (inst) => onSelectInstance(inst, source)
                      : undefined
                  }
                  isInstanceVisible={
                    isInstanceVisible
                      ? (inst) => isInstanceVisible(source, group, inst)
                      : undefined
                  }
                  onToggleInstanceVisibility={
                    onToggleInstanceVisibility
                      ? (inst) =>
                          onToggleInstanceVisibility(source, group, inst)
                      : undefined
                  }
                  onSetInstancesVisibility={
                    onSetInstancesVisibility
                      ? (instances, visible) =>
                          onSetInstancesVisibility(
                            source,
                            group,
                            instances,
                            visible,
                          )
                      : undefined
                  }
                />
              ) : (
                <ResultPageSummary
                  instances={group.instances}
                  currentPage={currentPage}
                  selectedInstance={selectedInstance}
                  formatPageLabel={pageLabel}
                  onSelectPage={(pageNum) =>
                    onSelectPageInGroup(pageNum, group.instances, source)
                  }
                  onSelectInstance={
                    onSelectInstance
                      ? (inst) => onSelectInstance(inst, source)
                      : undefined
                  }
                  isInstanceVisible={
                    isInstanceVisible
                      ? (inst) => isInstanceVisible(source, group, inst)
                      : undefined
                  }
                  onToggleInstanceVisibility={
                    onToggleInstanceVisibility
                      ? (inst) =>
                          onToggleInstanceVisibility(source, group, inst)
                      : undefined
                  }
                />
              )}
            </div>
          ) : null}
        </div>
      </li>
    );
  };

  if (embedded) {
    if (displayEntries.length === 0) return null;
    return (
      <div
        className={`results-panel results-panel--embedded results-panel--${viewSource} results-panel--tone-${spellingTone}`}
      >
        <ul className="results-list">
          {displayEntries.map(renderResultEntry)}
        </ul>
      </div>
    );
  }

  const builtinFolderAll = builtinFolderEntries(spellingParts);

  /** @type {{ id: string, label: string, criteriaCount: number, findingsCount: number, findingsTotal: number, entries: ResultEntry[] }[]} */
  const spellingSections = filterSpellingResultSections([
    {
      id: 'search',
      label: SEARCH_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        spellingParts.search,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        spellingParts.search,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(spellingParts.search),
      entries: spellingParts.search,
    },
    {
      id: 'manual',
      label: MANUAL_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        spellingParts.manual,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        spellingParts.manual,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(spellingParts.manual),
      entries: spellingParts.manual,
    },
    {
      id: 'builtin',
      number: 1,
      label: SPELLING_RULE_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        builtinFolderAll,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(builtinFolderAll, visibleInstanceCount),
      findingsTotal: sumVisibleFindings(builtinFolderAll),
      entries: builtinFolderAll,
    },
    {
      id: 'loanword',
      number: 2,
      label: LOANWORD_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        spellingParts.loanword,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        spellingParts.loanword,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(spellingParts.loanword),
      entries: spellingParts.loanword,
    },
    {
      id: 'caution',
      number: 3,
      label: EDITOR_REVIEW_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        spellingParts.caution,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        spellingParts.caution,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(spellingParts.caution),
      entries: spellingParts.caution,
    },
    {
      id: 'auxiliary',
      number: 4,
      label: AUXILIARY_VERB_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        auxiliarySetEntries,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        auxiliarySetEntries,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(auxiliarySetEntries),
      entries: auxiliarySetEntries,
    },
  ], ran);

  /** @type {{ id: string, label: string, criteriaCount: number, findingsCount: number, findingsTotal: number, entries: ResultEntry[] }[]} */
  const consistencySections = [
    {
      id: 'unify',
      label: UNIFY_FEATURE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        consistencyParts.unify,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        consistencyParts.unify,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(consistencyParts.unify),
      entries: consistencyParts.unify,
    },
    {
      id: 'literal',
      label: LITERAL_FIND_FEATURE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        consistencyParts.literal,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        consistencyParts.literal,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(consistencyParts.literal),
      entries: consistencyParts.literal,
    },
    {
      id: 'common',
      label: '공통 항목 찾기',
      criteriaCount: countGroupsWithVisibleFindings(
        consistencyParts.common,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        consistencyParts.common,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(consistencyParts.common),
      entries: consistencyParts.common,
    },
    {
      id: 'auxiliary',
      label: AUXILIARY_VERB_BADGE_LABEL,
      criteriaCount: countGroupsWithVisibleFindings(
        auxiliarySetEntries,
        visibleInstanceCount,
      ),
      findingsCount: sumVisibleFindings(
        auxiliarySetEntries,
        visibleInstanceCount,
      ),
      findingsTotal: sumVisibleFindings(auxiliarySetEntries),
      entries: auxiliarySetEntries,
    },
  ].filter((section) => section.entries.length > 0);

  const spellingEntriesAll = [
    ...spellingParts.search,
    ...spellingParts.manual,
    ...builtinFolderAll,
    ...spellingParts.loanword,
    ...spellingParts.caution,
    ...auxiliarySetEntries,
  ];
  const consistencyEntriesAll = [
    ...consistencyParts.unify,
    ...consistencyParts.literal,
    ...consistencyParts.common,
    ...auxiliarySetEntries,
  ];
  const accordionSections =
    viewSource === 'spelling' ? spellingSections : consistencySections;
  const findingsEntriesAll =
    viewSource === 'spelling' ? spellingEntriesAll : consistencyEntriesAll;
  const unifyChipCount =
    viewSource === 'spelling' && showUnifyChip ? unifyFindingCount : 0;
  const visibleTotalFindings =
    sumVisibleFindings(findingsEntriesAll, visibleInstanceCount) +
    unifyChipCount;
  const totalFindingsFromEntries =
    sumVisibleFindings(findingsEntriesAll) + unifyChipCount;

  return (
    <section
      className={`results-panel results-panel--combined results-panel--${viewSource} results-panel--tone-${spellingTone}`}
    >
      {displayEntries.length > 0 ||
      (viewSource === 'spelling' && spellingSections.length > 0) ? (
        <>
          <ResultHeaderSummary
            viewSource={viewSource}
            spellingCheckDone={spellingCheckDone}
            ruleCount={ruleCount}
            totalFindings={totalFindingsFromEntries}
            visibleTotalFindings={visibleTotalFindings}
            showCounts={showCounts}
          />
          {viewSource === 'spelling' ? (
            <ResultBundleChips
              showCounts={showCounts}
              sections={[
                ...spellingSections,
                ...(showUnifyChip
                  ? [
                      {
                        id: 'unifyFind',
                        number: 5,
                        findingsCount: unifyFindingCount,
                      },
                    ]
                  : []),
              ]}
              onOpen={openSpellingBundle}
            />
          ) : null}
          <div
            className="results-accordion"
            key={`${viewSource}-acc-${totalFindingsFromEntries}`}
            ref={accordionRef}
          >
            {accordionSections.map((section) => (
              <ResultsCategoryFolder
                key={section.id}
                id={section.id}
                number={section.number}
                label={section.label}
                selectAll={
                  <ResultsCategorySelectAll
                    label={section.label}
                    entries={section.entries}
                    isGroupVisible={isGroupVisible}
                    onToggleVisibility={onToggleVisibility}
                    includedInRun={Boolean(
                      ran?.[SPELLING_SECTION_RAN_KEY[section.id]],
                    )}
                  />
                }
                meta={
                  <ResultsCategoryMeta
                    label={
                      section.id === 'auxiliary'
                        ? (() => {
                            const solidTotal = section.entries.reduce(
                              (n, entry) =>
                                n +
                                (entry.group.instances ?? []).filter(
                                  isAuxiliaryDictSolidInstance,
                                ).length,
                              0,
                            );
                            if (solidTotal <= 0) return null;
                            return (
                              <span className="aux-solid-count">
                                <span className="results-category__criteria-unit">
                                  합성어
                                </span>
                                <ResultFindingsCountCircle
                                  count={solidTotal}
                                  ariaLabel={`합성어 ${solidTotal}`}
                                  className="results-category__findings"
                                  showCounts={showCounts}
                                />
                              </span>
                            );
                          })()
                        : null
                    }
                    findings={
                      <ResultFindingsCountCircle
                        count={section.findingsTotal}
                        shownCount={section.findingsCount}
                        className="results-category__findings"
                        showCounts={showCounts}
                      />
                    }
                  />
                }
                defaultOpen={false}
              >
                {section.id === 'auxiliary' && auxiliaryHasUnifyTree ? (
                  <p className="aux-pair-unify-tree__guide">
                    노란색 칩은 띄움(본용언+본용언), 붙임(합성어)을 권장합니다
                  </p>
                ) : null}
                <ul className="results-list results-list--nested">
                  {section.id === 'common'
                    ? interleavePhraseSlotStemStyleSignals(section.entries).map(
                        (row) => {
                          if (row.kind === 'stem-signal') {
                            const { signal } = row;
                            return (
                              <li
                                key={`stem-signal-${signal.stem}`}
                                className="phrase-slot-stem-signal"
                                data-stem={signal.stem}
                                data-mixed={signal.mixed ? '1' : '0'}
                              >
                                <span className="phrase-slot-stem-signal__stem">
                                  {signal.stem}
                                </span>
                                <span className="phrase-slot-stem-signal__counts">
                                  {formatPhraseSlotStemStyleSignalText(signal)}
                                </span>
                              </li>
                            );
                          }
                          return renderResultEntry(row.entry);
                        },
                      )
                    : section.entries.map(renderResultEntry)}
                </ul>
              </ResultsCategoryFolder>
            ))}
          </div>
        </>
      ) : showUnifyChip ? (
        <ResultBundleChips
          showCounts={showCounts}
          sections={[
            {
              id: 'unifyFind',
              number: 5,
              findingsCount: unifyFindingCount,
            },
          ]}
          onOpen={openSpellingBundle}
        />
      ) : (
        <p className="hint results-empty-hint">발견된 항목이 없습니다.</p>
      )}
      {unifySlot}
    </section>
  );
}
