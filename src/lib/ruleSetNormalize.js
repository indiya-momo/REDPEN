import {
  CAUTION_RULES_FP,
  CAUTION_ENABLED_POLICY_VERSION,
  migrateCautionEnabled,
} from './cautionRules.js';
import {
  SPELLING_RULES_FP,
  migrateBuiltInEnabled,
} from './builtInRules.js';
import { applyCompoundRuleMigrations } from './migrateCompoundRules.js';
import {
  compactCustomRulesForStorage,
  ensureDefaultAuxiliaryVerbs,
} from './defaultAuxiliaryVerbs.js';
import {
  BON_BOJO_RULES_FP,
  BON_BOJO_ENABLED_POLICY_VERSION,
} from './bonBojoRules.js';
import {
  normalizeProjectContext,
  normalizeProjectMemo,
  normalizeProjectPillarMemos,
  normalizeProjectTags,
} from './projectMeta.js';
import { normalizeWorkHistory } from './projectWorkHistory.js';
import { normalizeConsistencyDecisions } from './consistencyDecisions.js';
import {
  migrateSpacingFolderEnabled,
  SPACING_FOLDER_ENABLED_POLICY_VERSION,
} from './spacingFolderBundles.js';
import { normalizeManualFindings } from './manuscriptWorkbench/persistManualFindings.js';

/**
 * @param {unknown} value
 * @returns {string}
 */
function normalizeTocBodyStartPage(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value !== 0) {
    return String(Math.trunc(value));
  }
  if (typeof value === 'string') return value;
  return '';
}

export function normalizeRuleSet(set) {
  const { rules: customRules, version: compoundMigrateVersion } =
    applyCompoundRuleMigrations(
      set.customRules ?? [],
      set.compoundMigrateVersion,
    );
  const builtInEnabled = migrateBuiltInEnabled(
    set.builtInEnabled,
    set.spellingRulesFingerprint,
  );
  const cautionEnabled = migrateCautionEnabled(
    set.cautionEnabled,
    set.cautionRulesFingerprint,
    set.cautionEnabledPolicyVersion,
  );
  const spacingFolderEnabled = migrateSpacingFolderEnabled(
    set.spacingFolderEnabled,
    set.spacingFolderEnabledPolicyVersion,
  );
  const normalizedCustomRules = ensureDefaultAuxiliaryVerbs(customRules, {
    resetEnabledToDefault:
      set.bonBojoEnabledPolicyVersion !== BON_BOJO_ENABLED_POLICY_VERSION,
  });
  const globalExcludePhrases = set.globalExcludePhrases ?? [];
  const projectContext = normalizeProjectContext(set.projectContext);
  const savedAt =
    typeof set.savedAt === 'string' && set.savedAt ? set.savedAt : undefined;
  const consistencyDecisions = normalizeConsistencyDecisions(
    set.consistencyDecisions,
  );
  const criteriaCheckpoint = migrateStoredCriteriaCheckpoint(
    set.criteriaCheckpoint,
  );
  const workHistory = normalizeWorkHistory(set.workHistory);

  const normalized = {
    ...set,
    builtInEnabled,
    spacingFolderEnabled,
    spacingFolderEnabledPolicyVersion: SPACING_FOLDER_ENABLED_POLICY_VERSION,
    spellingRulesFingerprint: SPELLING_RULES_FP,
    customRules: normalizedCustomRules,
    compoundMigrateVersion,
    globalExcludePhrases,
    cautionEnabled,
    cautionRulesFingerprint: CAUTION_RULES_FP,
    cautionEnabledPolicyVersion: CAUTION_ENABLED_POLICY_VERSION,
    bonBojoRulesFingerprint:
      typeof set.bonBojoRulesFingerprint === 'string'
        ? set.bonBojoRulesFingerprint
        : BON_BOJO_RULES_FP,
    bonBojoEnabledPolicyVersion: BON_BOJO_ENABLED_POLICY_VERSION,
    tocBodyText: typeof set.tocBodyText === 'string' ? set.tocBodyText : '',
    tocBodyStartPage: normalizeTocBodyStartPage(set.tocBodyStartPage),
    tocBodyExcludePages:
      typeof set.tocBodyExcludePages === 'string' ? set.tocBodyExcludePages : '',
    tocBodyTotalPages:
      typeof set.tocBodyTotalPages === 'string' ? set.tocBodyTotalPages : '',
    tags: normalizeProjectTags(set.tags),
    memo: normalizeProjectMemo(set.memo),
    pillarMemos: normalizeProjectPillarMemos(set.pillarMemos),
    projectContext,
    ...(workHistory ? { workHistory } : {}),
    manualFindings: normalizeManualFindings(set.manualFindings),
    consistencyDecisions,
    criteriaCheckpoint,
    savedAt,
    metaUpdatedAt:
      typeof set.metaUpdatedAt === 'string' &&
      !Number.isNaN(Date.parse(set.metaUpdatedAt))
        ? set.metaUpdatedAt
        : undefined,
  };
  if (!workHistory) delete normalized.workHistory;
  for (const key of Object.keys(normalized)) {
    if (normalized[key] === undefined) delete normalized[key];
  }
  return normalized;
}

/**
 * 옛 checkpoint JSON의 customRules만 저장형으로 바꿔 비교 형식을 이전한다.
 * 저장된 스냅샷은 유지한다(현재 규칙으로 다시 만들지 않음).
 * @param {unknown} checkpoint
 * @returns {string | undefined}
 */
function migrateStoredCriteriaCheckpoint(checkpoint) {
  if (typeof checkpoint !== 'string' || !checkpoint) return undefined;
  try {
    const parsed = JSON.parse(checkpoint);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return checkpoint;
    }
    return JSON.stringify({
      ...parsed,
      customRules: compactCustomRulesForStorage(parsed.customRules ?? []),
    });
  } catch {
    return checkpoint;
  }
}

/**
 * 저장용 — ④ 기본 본·보조처럼 앱 기본값과 같은 customRules를 뺀다.
 * @param {Record<string, unknown>} set
 */
export function compactRuleSetForStorage(set) {
  if (!set || typeof set !== 'object') return set;
  const customRules = compactCustomRulesForStorage(set.customRules ?? []);
  return { ...set, customRules };
}
