/**
 * 명시적 「프로젝트 저장」시점의 기준 스냅샷.
 * autosave로 규칙이 바뀌면 checkpoint와 달라져 dirty=true.
 * customRules는 ④ 기본 본·보조를 뺀 저장형으로 비교한다.
 */
import { compactCustomRulesForStorage } from './defaultAuxiliaryVerbs.js';

/**
 * @param {Pick<
 *   import('./ruleSetsStorage.js').RuleSet,
 *   | 'builtInEnabled'
 *   | 'cautionEnabled'
 *   | 'spacingFolderEnabled'
 *   | 'customRules'
 *   | 'globalExcludePhrases'
 *   | 'consistencyDecisions'
 * > | null | undefined} set
 */
export function buildCriteriaCheckpoint(set) {
  return JSON.stringify({
    builtInEnabled: set?.builtInEnabled ?? {},
    cautionEnabled: set?.cautionEnabled ?? {},
    spacingFolderEnabled: set?.spacingFolderEnabled ?? {},
    customRules: compactCustomRulesForStorage(set?.customRules ?? []),
    globalExcludePhrases: set?.globalExcludePhrases ?? [],
    consistencyDecisions: set?.consistencyDecisions ?? [],
  });
}

/**
 * @param {import('./ruleSetsStorage.js').RuleSet | null | undefined} set
 */
export function isRuleSetCriteriaDirty(set) {
  if (!set?.savedAt) return false;
  const checkpoint = set.criteriaCheckpoint;
  if (typeof checkpoint !== 'string' || !checkpoint) return false;
  return buildCriteriaCheckpoint(set) !== checkpoint;
}
