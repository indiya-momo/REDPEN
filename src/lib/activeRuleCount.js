import { buildCautionCheckRules, defaultCautionEnabled } from './cautionRules.js';
import {
  BUILT_IN_CRITERIA_RULES,
  BUILT_IN_GUIDE_RULES,
  LOANWORD_QUOTA_RULES,
  SPELLING_CRITERIA_RULES,
  builtInEnabledFromSheet,
  isBuiltInRuleEnabled,
} from './builtInRules.js';
import { MAX_RULES } from './ruleTypes.js';

/** 내장 규칙 전체(맞춤법+외래어+사전 자동 검색) 활성 수 — 한도 계산용 @param {{ builtInEnabled?: Record<string, boolean> }} [input] */
export function countBuiltInActiveRules(input = {}) {
  const builtInEnabled = input.builtInEnabled ?? builtInEnabledFromSheet();
  return BUILT_IN_CRITERIA_RULES.filter((r) =>
    isBuiltInRuleEnabled(builtInEnabled, r),
  ).length;
}

/** 맞춤법 규칙 구분(외래어 제외, 사전 자동 검색 포함) 활성 수 @param {{ builtInEnabled?: Record<string, boolean> }} [input] */
export function countSpellingRuleActiveRules(input = {}) {
  const builtInEnabled = input.builtInEnabled ?? builtInEnabledFromSheet();
  return SPELLING_CRITERIA_RULES.filter((r) =>
    isBuiltInRuleEnabled(builtInEnabled, r),
  ).length;
}

/** 외래어 표기법 구분 활성 수 @param {{ builtInEnabled?: Record<string, boolean> }} [input] */
export function countLoanwordActiveRules(input = {}) {
  const builtInEnabled = input.builtInEnabled ?? builtInEnabledFromSheet();
  return LOANWORD_QUOTA_RULES.filter((r) =>
    isBuiltInRuleEnabled(builtInEnabled, r),
  ).length;
}

/** @param {{ builtInEnabled?: Record<string, boolean> }} [input] */
export function countBuiltInGuideActiveRules(input = {}) {
  const builtInEnabled = input.builtInEnabled ?? builtInEnabledFromSheet();
  return BUILT_IN_GUIDE_RULES.filter((r) =>
    isBuiltInRuleEnabled(builtInEnabled, r),
  ).length;
}

/** @param {{ cautionEnabled?: Record<string, boolean> }} [input] */
export function countSpacingReviewActiveRules(input = {}) {
  const cautionEnabled = input.cautionEnabled ?? defaultCautionEnabled();
  return buildCautionCheckRules(cautionEnabled).length;
}

/**
 * 맞춤법 탭 검사에 쓰이는 활성 규칙 수 (맞춤법 확인 + 편집자 검토)
 * @param {{
 *   builtInEnabled?: Record<string, boolean>,
 *   cautionEnabled?: Record<string, boolean>,
 * }} input
 */
export function countSpellingActiveRules(input = {}) {
  return (
    countBuiltInActiveRules(input) + countSpacingReviewActiveRules(input)
  );
}

/** @param {import('./ruleTypes.js').Rule} rule */
export function countsTowardConsistencyQuota(rule) {
  return rule.patternKind !== 'auxiliary-verb';
}

/**
 * 일관성 탭 활성 규칙 수 (본용언+보조용언 붙이기 제외)
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 */
export function countConsistencyActiveRules(customRules = []) {
  return customRules.filter((r) => r.enabled && countsTowardConsistencyQuota(r))
    .length;
}

/**
 * 활성 규칙 합계 — 맞춤법 확인 + 편집자 검토 + 일관성(사용자)
 * @param {{
 *   builtInEnabled?: Record<string, boolean>,
 *   cautionEnabled?: Record<string, boolean>,
 *   customRules?: import('./ruleTypes.js').Rule[],
 * }} input
 */
export function countActiveRules(input = {}) {
  const customRules = input.customRules ?? [];
  return (
    countSpellingActiveRules(input) + countConsistencyActiveRules(customRules)
  );
}

/** @param {number} count */
export function isOverMaxRules(count) {
  return count > MAX_RULES;
}

/** @param {number} [count] */
export function maxRulesExceededMessage(count) {
  const n = count ?? MAX_RULES + 1;
  return `활성 규칙이 ${n}개입니다. 최대 ${MAX_RULES}개까지 줄인 뒤 다시 시도하세요.`;
}
