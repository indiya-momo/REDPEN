/**
 * 결과창 묶음 칩(맞춤법 N · 표기 통일 N) — 팝업과 같은 표시.
 */
import {
  builtinFolderEntries,
  keepSpellingResultSection,
  partitionConsistencyResultEntries,
  partitionSpellingResultEntries,
  sumVisibleFindings,
} from './checkResultsAccordion.js';
import { omitCautionGroupsOverlappingUnify } from './omitUnlistedCautionUnifyOverlap.js';
import { coveredByManualFinding } from './manuscriptWorkbench/findingsSink.js';
import { isAuxVerbPairUnifyGroup } from './auxiliaryVerbPairUnifyStemRows.js';

export const RESULT_BUNDLE_CHIP_LABEL = {
  builtin: '맞춤법',
  loanword: '외래어',
  caution: '검토',
  auxiliary: '본·보',
  unifyFind: '표기 통일',
};

/**
 * @param {string} id
 * @param {number} findingsCount
 */
export function formatResultBundleChipText(id, findingsCount) {
  const label = RESULT_BUNDLE_CHIP_LABEL[id] ?? id;
  return `${label} ${findingsCount}`;
}

/**
 * 자동 검수 결과창(맞춤법 탭)과 같은 전체 발견·묶음 칩.
 * 표기 통일 칩은 기준(세트) 수이며, 그 수를 전체 발견에 더한다.
 * ⑤를 돌렸으면 ③ 편집자 검토는 결과창과 같이 미등재 복합명사·겹치는 말을 뺀 뒤 센다.
 * @param {{
 *   spellingGroups?: import('./ruleEngine.js').RuleResultGroup[],
 *   consistencyGroups?: import('./ruleEngine.js').RuleResultGroup[],
 *   customRules?: import('./ruleTypes.js').Rule[],
 *   unifyFindings?: number,
 *   includeUnifyChip?: boolean,
 *   unifyClusters?: Array<{ variants?: string[] }> | null,
 *   unifyRan?: boolean,
 *   ran?: Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null,
 * }} input
 * @returns {{
 *   totalFindings: number,
 *   chips: Array<{ id: string, findingsCount: number }>,
 * }}
 */
export function buildAllCheckResultSummary({
  spellingGroups = [],
  consistencyGroups = [],
  customRules = [],
  manualGroups = [],
  unifyFindings = 0,
  includeUnifyChip = true,
  unifyClusters = [],
  unifyRan = false,
  ran = null,
} = {}) {
  const hasManuals = Array.isArray(manualGroups) && manualGroups.length > 0;
  const visibleInstanceCount = hasManuals
    ? (_source, group) => {
        if (group?.category === 'manual') {
          return group.instances?.length ?? 0;
        }
        return (group?.instances ?? []).filter(
          (inst) =>
            Boolean(inst?.manual) || !coveredByManualFinding(inst, manualGroups),
        ).length;
      }
    : undefined;
  const spellingForUi = omitCautionGroupsOverlappingUnify(
    spellingGroups,
    unifyClusters,
    { unifyRan },
  );
  const spellingEntries = (spellingForUi ?? []).map((group) => ({
    group,
    source: 'spelling',
  }));
  const consistencyEntries = (consistencyGroups ?? []).map((group) => ({
    group,
    source: 'consistency',
  }));
  const spellingParts = partitionSpellingResultEntries(spellingEntries);
  const consistencyParts = partitionConsistencyResultEntries(
    consistencyEntries,
    customRules,
  );
  const builtinFolderAll = builtinFolderEntries(spellingParts);
  // 결과창 ④와 같이 통일 권고(pair-unify) 복사 묶음은 본보조 건수에 넣지 않는다.
  const auxiliaryEntries = (consistencyParts.auxiliary ?? []).filter(
    (entry) => !isAuxVerbPairUnifyGroup(entry.group),
  );
  const numbered = [
    { id: 'builtin', entries: builtinFolderAll },
    { id: 'loanword', entries: spellingParts.loanword },
    { id: 'caution', entries: spellingParts.caution },
    { id: 'auxiliary', entries: auxiliaryEntries },
  ];
  /** @type {Array<{ id: string, findingsCount: number }>} */
  const chips = numbered
    .filter((section) => keepSpellingResultSection(section, ran))
    .map((section) => ({
      id: section.id,
      findingsCount: sumVisibleFindings(section.entries, visibleInstanceCount),
    }));
  if (includeUnifyChip) {
    chips.push({ id: 'unifyFind', findingsCount: unifyFindings });
  }
  const totalEntries = [
    ...spellingParts.search,
    ...builtinFolderAll,
    ...spellingParts.loanword,
    ...spellingParts.caution,
    ...auxiliaryEntries,
  ];
  const unifyCount = includeUnifyChip ? unifyFindings : 0;
  return {
    totalFindings:
      sumVisibleFindings(totalEntries, visibleInstanceCount) + unifyCount,
    chips,
  };
}

/**
 * window.alert 폴백 본문.
 * @param {{ totalFindings: number, chips: Array<{ id: string, findingsCount: number }> }} summary
 */
export function formatAllCheckCompleteMessage({ totalFindings, chips }) {
  const chipLine = (chips ?? [])
    .map((chip) => formatResultBundleChipText(chip.id, chip.findingsCount))
    .join(', ');
  return chipLine
    ? `전체 발견 ${totalFindings}\n${chipLine}`
    : `전체 발견 ${totalFindings}`;
}
