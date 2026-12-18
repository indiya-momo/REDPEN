import { useMemo } from 'react';
import { getBuiltInTip } from '../lib/builtInRules.js';
import { getConsistencyHighlightTip } from '../lib/consistencyHighlightTip.js';
import {
  findActiveGroup,
  instancesHighlightTogether,
  instancesMatch,
  isInstanceVisible,
} from '../lib/checkResultUtils.js';
import {
  getHighlightOverlayReplace,
  shouldStrikeReplaceOverlay,
} from '../lib/highlightOverlayReplace.js';
import {
  applyHighlightOverlayLayers,
  isDictLinkableHighlight,
} from '../lib/highlightOverlayLayers.js';
import {
  coveredByManualFinding,
  manualGlyphShape,
} from '../lib/manuscriptWorkbench/findingsSink.js';
import {
  MANUAL_CATEGORY,
  SEARCH_CATEGORY,
} from '../lib/manuscriptWorkbench/types.js';
import { manualUserMemo } from '../lib/manuscriptWorkbench/textPartDiff.js';
import { isConsistencyUnifyTailWord } from '../lib/consistencyUnifyRegister.js';
import {
  pdfHighlightHasOutline,
  pdfHighlightPillarClass,
  resultBadgeTone,
  resultPillarTone,
} from '../lib/resultPillarTone.js';
import {
  buildPageByNum,
  compareInstancesReadingOrder,
} from '../lib/matchReadingOrder.js';
import {
  highlightRangeForCaution,
  highlightRangeForSpelling,
} from '../lib/pdfService.js';
/**
 * 맞춤법·표기 일관성 PDF 하이라이트 (목차는 useTocBodyHighlights)
 * @param {{
 *   currentPage: number,
 *   currentPageData: import('../lib/pdfService.js').PageData | null,
 *   alsoPageNum?: number | null,
 *   alsoPageData?: import('../lib/pdfService.js').PageData | null,
 *   spellingResults: import('../lib/ruleEngine.js').GroupedResult[],
 *   consistencyResults: import('../lib/ruleEngine.js').GroupedResult[],
 *   resultVisibility: Record<string, boolean>,
 *   highlightTab: 'spelling' | 'consistency' | 'all',
 *   activeSource: 'spelling' | 'consistency',
 *   selectedInstance: import('../lib/ruleEngine.js').MatchInstance | null,
 *   customRules?: import('../lib/ruleTypes.js').Rule[],
 *   pageTexts?: import('../lib/pdfService.js').PageData[],
 *   manualGroups?: import('../lib/ruleEngine.js').GroupedResult[],
 * }} options
 */
/**
 * @param {'spelling' | 'consistency' | 'all'} highlightTab
 * @param {import('../lib/ruleEngine.js').GroupedResult[]} spellingResults
 * @param {import('../lib/ruleEngine.js').GroupedResult[]} consistencyResults
 * @returns {[import('../lib/checkResultUtils.js').ResultSource, import('../lib/ruleEngine.js').GroupedResult[]][]}
 */
function isWorkbenchSpellingGroup(group) {
  return (
    group?.category === MANUAL_CATEGORY || group?.category === SEARCH_CATEGORY
  );
}

/** 찾기 발견 — 선택 여부와 관계없이 동그란 하이라이트 */
export function highlightUsesRoundOval(group) {
  return group?.category === SEARCH_CATEGORY;
}

/** 목차 화면에서도 검색·수정 리스트 표시는 남긴다 */
export function highlightKeptOnTocPage(highlight) {
  const category = highlight?.category;
  return category === SEARCH_CATEGORY || category === MANUAL_CATEGORY;
}

export function highlightResultSources(
  highlightTab,
  spellingResults,
  consistencyResults,
) {
  if (highlightTab === 'all') {
    return [
      ['spelling', spellingResults],
      ['consistency', consistencyResults],
    ];
  }
  if (highlightTab === 'spelling') return [['spelling', spellingResults]];
  const workbench = (spellingResults ?? []).filter(isWorkbenchSpellingGroup);
  if (workbench.length) {
    return [
      ['spelling', workbench],
      ['consistency', consistencyResults],
    ];
  }
  return [['consistency', consistencyResults]];
}

export function buildRulePageHighlights({
  pageNum,
  pageData,
  highlightTab,
  spellingResults,
  consistencyResults,
  resultVisibility,
  selectedInstance,
  customRules,
  compareOnPage,
  manualGroups,
}) {
  if (!pageData || !Number.isFinite(pageNum)) return [];
  const onPage = [];
  const sources = highlightResultSources(
    highlightTab,
    spellingResults,
    consistencyResults,
  );
  for (const [source, results] of sources) {
    for (const group of results) {
      const groupTip =
        group.category === 'manual'
          ? manualUserMemo(group.tip)
          : (group.tip || '').trim() ||
            (source === 'spelling' &&
            group.category !== 'caution' &&
            group.category !== 'manuscript-search'
              ? getBuiltInTip(group.find, group.replace, group.spellingRuleId)
              : source === 'consistency'
                ? getConsistencyHighlightTip(group, customRules)
                : '');
      for (const inst of group.instances) {
        if (inst.pageNum !== pageNum) continue;
        if (
          group.category !== MANUAL_CATEGORY &&
          !inst.manual &&
          coveredByManualFinding(inst, manualGroups)
        ) {
          continue;
        }
        if (!isInstanceVisible(resultVisibility, source, group, inst)) continue;
        const tipText = String(inst.tip ?? '').trim() || groupTip;
        onPage.push({
          inst,
          tip: tipText,
          isCaution: group.category === 'caution',
          source,
          group,
        });
      }
    }
  }
  onPage.sort((a, b) => compareOnPage(a.inst, b.inst));
  const mapped = onPage
    .map(({ inst, tip, isCaution, source, group }) => {
      const hasItemIndexes =
        Array.isArray(inst.itemIndexes) && inst.itemIndexes.length > 0;
      const range = hasItemIndexes
        ? {
            start: inst.index,
            end:
              inst.index +
              Math.max(String(inst.matchedText ?? '').length, 1),
          }
        : isCaution
          ? highlightRangeForCaution(pageData, inst)
          : highlightRangeForSpelling(pageData, inst);
      if (!range) return null;
      const primary = Boolean(
        selectedInstance != null && instancesMatch(inst, selectedInstance),
      );
      const keepRound = inst.highlightRound === true;
      const round = highlightUsesRoundOval(group) || keepRound;
      const overlayReplace =
        group.category === 'manuscript-search'
          ? null
          : getHighlightOverlayReplace(inst, {
              customRules,
              group,
            });
      const highlightedText = String(
        pageData.text ?? pageData.visualText ?? '',
      ).slice(range.start, range.end);
      const pillarTone = resultPillarTone(source, group);
      const badgeTone = resultBadgeTone(source, {
        category: group.category,
        patternKind: group.patternKind,
        isUnify:
          source === 'consistency' &&
          (isConsistencyUnifyTailWord(customRules, group.tailWord) ||
            Boolean(group.overlayReplace)),
      });
      const boxText =
        highlightedText ||
        String(inst.highlightText ?? '').trim() ||
        String(inst.matchedText ?? inst.find ?? '');
      return {
        ...range,
        primary,
        id: `${inst.pageNum}-${inst.index}-${inst.find}`,
        tip,
        matchedText: boxText,
        ...(hasItemIndexes ? { itemIndexes: inst.itemIndexes } : {}),
        ...(keepRound ? { highlightRound: true } : {}),
        pillarTone,
        pillarClass: [
          pdfHighlightPillarClass(pillarTone),
          pdfHighlightHasOutline(badgeTone) ? 'pdf-highlight--outline' : '',
          round ? 'pdf-highlight--round' : '',
        ]
          .filter(Boolean)
          .join(' '),
        round,
        category: group.category,
        ...(overlayReplace ? { overlayReplace } : {}),
        ...(shouldStrikeReplaceOverlay(
          group.category,
          overlayReplace,
          boxText,
        )
          ? { strikeReplace: true }
          : {}),
        dictLinkable: isDictLinkableHighlight(source, group.category),
        ...(group.category === 'caution' &&
        String(group.label ?? '').includes(',')
          ? { overlayChoiceSource: String(group.label).trim() }
          : {}),
        editPayload: {
          pageNum: inst.pageNum,
          index: inst.index,
          start: range.start,
          end: range.end,
          matchedText: boxText,
          find: String(inst.find ?? inst.matchedText ?? ''),
          suggestedText: String(
            inst.suggestedText ?? inst.replace ?? group.replace ?? '',
          ),
          replace: String(
            inst.suggestedText ?? inst.replace ?? group.replace ?? '',
          ),
          tip,
          category: group.category,
          patternKind: group.patternKind,
          isUnify:
            source === 'consistency' &&
            (isConsistencyUnifyTailWord(customRules, group.tailWord) ||
              Boolean(group.overlayReplace)),
          ...(inst.fromUnify === true || group.fromUnify === true
            ? { fromUnify: true }
            : {}),
          ...manualGlyphShape(inst),
        },
      };
    })
    .filter(Boolean);
  return applyHighlightOverlayLayers(mapped);
}

export function useHighlights({
  currentPage,
  currentPageData,
  alsoPageNum = null,
  alsoPageData = null,
  spellingResults,
  consistencyResults,
  resultVisibility,
  highlightTab,
  activeSource,
  selectedInstance,
  customRules = [],
  pageTexts = [],
  manualGroups = [],
}) {
  const pageByNum = useMemo(() => buildPageByNum(pageTexts), [pageTexts]);
  const compareOnPage = useMemo(
    () => (a, b) => compareInstancesReadingOrder(a, b, pageByNum),
    [pageByNum],
  );
  const activeResults =
    activeSource === 'spelling' ? spellingResults : consistencyResults;
  const activeGroup = findActiveGroup(activeResults, selectedInstance);

  const highlightArgs = {
    highlightTab,
    spellingResults,
    consistencyResults,
    resultVisibility,
    selectedInstance,
    customRules,
    compareOnPage,
    manualGroups,
  };

  const pageHighlights = useMemo(
    () =>
      buildRulePageHighlights({
        pageNum: currentPage,
        pageData: currentPageData,
        ...highlightArgs,
      }),
    [
      highlightTab,
      spellingResults,
      consistencyResults,
      resultVisibility,
      currentPage,
      currentPageData,
      selectedInstance,
      customRules,
      compareOnPage,
      manualGroups,
    ],
  );

  const alsoPageHighlights = useMemo(
    () =>
      alsoPageNum != null && alsoPageData
        ? buildRulePageHighlights({
            pageNum: alsoPageNum,
            pageData: alsoPageData,
            ...highlightArgs,
          })
        : [],
    [
      alsoPageNum,
      alsoPageData,
      highlightTab,
      spellingResults,
      consistencyResults,
      resultVisibility,
      selectedInstance,
      customRules,
      compareOnPage,
      manualGroups,
    ],
  );

  const sortedFindings = useMemo(() => {
    const all = [];
    const sources = highlightResultSources(
      highlightTab,
      spellingResults,
      consistencyResults,
    );
    for (const [source, results] of sources) {
      for (const group of results) {
        for (const inst of group.instances) {
          if (
            group.category !== MANUAL_CATEGORY &&
            !inst.manual &&
            coveredByManualFinding(inst, manualGroups)
          ) {
            continue;
          }
          if (!isInstanceVisible(resultVisibility, source, group, inst)) continue;
          all.push(inst);
        }
      }
    }
    return all.sort((a, b) => {
      if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
      return compareOnPage(a, b);
    });
  }, [
    highlightTab,
    spellingResults,
    consistencyResults,
    resultVisibility,
    compareOnPage,
    manualGroups,
  ]);

  const currentFindingIndex = useMemo(() => {
    if (!selectedInstance || !sortedFindings.length) return -1;
    return sortedFindings.findIndex((i) =>
      instancesHighlightTogether(i, selectedInstance),
    );
  }, [selectedInstance, sortedFindings]);

  return {
    activeGroup,
    pageHighlights,
    alsoPageHighlights,
    sortedFindings,
    currentFindingIndex,
  };
}
