import { guestEntrySkipsAnonymousRulePersist } from './guestEntrySession.js';
import { MAX_WORK_HISTORY_ENTRIES } from './projectWorkHistory.js';
import { compactRuleSetForStorage } from './ruleSetNormalize.js';

export const RULE_SETS_STORAGE_KEY = 'pdf-proofread-rule-sets';
export const RULE_SETS_ACTIVE_KEY = 'pdf-proofread-active-set-id';
/** 삭제한 프로젝트 id 기록(툼스톤) — 로그인 병합 때 되살아나지 않게 한다 */
export const RULE_SETS_DELETED_KEY = 'pdf-proofread-deleted-set-ids';
/** 같은 탭 내 메인·마이페이지 동기화용 (storage 이벤트는 다른 탭만 발생) */
export const RULE_SETS_LOCAL_SYNC_EVENT = 'pdf-proofread-rule-sets-local-updated';

/**
 * @param {string | undefined} uid
 */
export function notifyRuleSetsLocalUpdated(uid) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(RULE_SETS_LOCAL_SYNC_EVENT, {
      detail: { uid: String(uid ?? '').trim() },
    }),
  );
}

const LEGACY_RULE_SETS_KEY = RULE_SETS_STORAGE_KEY;
const LEGACY_ACTIVE_KEY = RULE_SETS_ACTIVE_KEY;

/**
 * @param {string | undefined} uid
 */
export function ruleSetsStorageKey(uid) {
  const id = String(uid ?? '').trim();
  if (!id) return LEGACY_RULE_SETS_KEY;
  return `${RULE_SETS_STORAGE_KEY}:${id}`;
}

/**
 * @param {string | undefined} uid
 */
export function ruleSetsActiveStorageKey(uid) {
  const id = String(uid ?? '').trim();
  if (!id) return LEGACY_ACTIVE_KEY;
  return `${RULE_SETS_ACTIVE_KEY}:${id}`;
}

/**
 * @param {string | undefined} uid
 */
export function ruleSetsDeletedStorageKey(uid) {
  const id = String(uid ?? '').trim();
  if (!id) return RULE_SETS_DELETED_KEY;
  return `${RULE_SETS_DELETED_KEY}:${id}`;
}

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   builtInEnabled: Record<string, boolean>,
 *   cautionEnabled: Record<string, boolean>,
 *   customRules: import('./ruleTypes.js').Rule[],
 *   globalExcludePhrases?: string[],
 *   spellingRulesFingerprint?: string,
 *   cautionRulesFingerprint?: string,
 *   cautionEnabledPolicyVersion?: number,
 *   spacingFolderEnabledPolicyVersion?: number,
 *   compoundMigrateVersion?: number,
 *   savedAt?: string,
 *   tags?: string[],
 *   memo?: string,
 *   pillarMemos?: import('./projectMeta.js').ProjectPillarMemos,
 *   metaUpdatedAt?: string,
 *   projectContext?: import('./projectMeta.js').ProjectContext,
 *   workHistory?: import('./projectWorkHistory.js').WorkHistoryEntry[],
 *   manualFindings?: import('./manuscriptWorkbench/persistManualFindings.js').StoredManualFinding[],
 *   consistencyDecisions?: import('./consistencyDecisions.js').ConsistencyDecision[],
 *   criteriaCheckpoint?: string,
 * }} RuleSet
 */

/**
 * @param {string | undefined} iso
 */
export function formatRuleSetSavedDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear() % 100;
  return `${y}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/**
 * @param {{
 *   savedAt?: string,
 *   builtInRuleCount: number,
 *   builtInGuideRuleCount?: number,
 *   spacingRuleCount: number,
 *   consistencyRuleCount: number,
 * }} input
 */
export function formatRuleSetSummary({
  savedAt,
  builtInRuleCount,
  builtInGuideRuleCount = 0,
  spacingRuleCount,
  consistencyRuleCount,
}) {
  const date = formatRuleSetSavedDate(savedAt);
  const counts = `맞춤법 확인 ${builtInRuleCount} · 규칙 제외 ${builtInGuideRuleCount} · 편집자 검토 ${spacingRuleCount} · 일관성 ${consistencyRuleCount}`;
  return date ? `${date} ${counts}` : counts;
}

/** @param {string} key */
function readRuleSetsFromKey(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((set) => ({ ...(set ?? {}) }));
  } catch {
    return [];
  }
}

/**
 * @param {string | undefined} [uid]
 * @returns {RuleSet[]}
 */
export function loadRuleSets(uid) {
  const id = String(uid ?? '').trim();
  // 로그인 계정은 uid 키만 본다. 공용(legacy) 잔여 프로젝트를
  // 새 가입·다른 계정에 붙이지 않는다.
  if (id) {
    return readRuleSetsFromKey(ruleSetsStorageKey(id));
  }
  return readRuleSetsFromKey(LEGACY_RULE_SETS_KEY);
}

/**
 * @param {unknown} list
 * @param {number} max
 */
function capStoredList(list, max) {
  if (!Array.isArray(list)) return list;
  if (list.length <= max) return list;
  return list.slice(-max);
}

/**
 * 검수 이력만 기존 상한으로 자른다. 수정 리스트는 프로젝트 저장분이라 자르지 않는다.
 * @param {RuleSet} set
 * @returns {RuleSet}
 */
export function capRuleSetForStorage(set) {
  if (!set || typeof set !== 'object') return set;
  const workHistory = capStoredList(set.workHistory, MAX_WORK_HISTORY_ENTRIES);
  const next = compactRuleSetForStorage({ ...set });
  if (Array.isArray(workHistory)) next.workHistory = workHistory;
  else delete next.workHistory;
  return next;
}

/**
 * @param {RuleSet[]} sets
 * @param {string | undefined} [uid]
 */
export function saveRuleSets(sets, uid) {
  if (guestEntrySkipsAnonymousRulePersist(uid)) return;
  const list = (Array.isArray(sets) ? sets : []).map(capRuleSetForStorage);
  const key = ruleSetsStorageKey(uid);
  try {
    localStorage.setItem(key, JSON.stringify(list));
    notifyRuleSetsLocalUpdated(uid);
  } catch (err) {
    console.warn('규칙 세트 저장 실패', err);
  }
}

/**
 * @param {string | undefined} [uid]
 * @returns {string | null}
 */
export function loadActiveSetId(uid) {
  return localStorage.getItem(ruleSetsActiveStorageKey(uid));
}

/**
 * @param {string} id
 * @param {string | undefined} [uid]
 */
export function saveActiveSetId(id, uid) {
  if (guestEntrySkipsAnonymousRulePersist(uid)) return;
  localStorage.setItem(ruleSetsActiveStorageKey(uid), id);
  notifyRuleSetsLocalUpdated(uid);
}

/**
 * 삭제 기록(툼스톤) 읽기.
 * @param {string | undefined} [uid]
 * @returns {{ id: string, deletedAt: string }[]}
 */
export function loadDeletedRuleSetIds(uid) {
  try {
    const raw = localStorage.getItem(ruleSetsDeletedStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row) => row && typeof row.id === 'string' && row.id.trim())
      .map((row) => ({
        id: row.id.trim(),
        deletedAt:
          typeof row.deletedAt === 'string' ? row.deletedAt : '',
      }));
  } catch {
    return [];
  }
}

/**
 * 삭제 기록(툼스톤) 저장.
 * @param {{ id: string, deletedAt: string }[]} tombstones
 * @param {string | undefined} [uid]
 */
export function saveDeletedRuleSetIds(tombstones, uid) {
  if (guestEntrySkipsAnonymousRulePersist(uid)) return;
  localStorage.setItem(
    ruleSetsDeletedStorageKey(uid),
    JSON.stringify(tombstones ?? []),
  );
  notifyRuleSetsLocalUpdated(uid);
}

/** @returns {string} */
export function newId() {
  return `set_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * @param {RuleSet} source
 * @returns {Omit<RuleSet, 'id'> & { id: string }}
 */
export function duplicateRuleSet(source) {
  const baseName = (source.name || '규칙 세트').trim() || '규칙 세트';
  return {
    id: newId(),
    name: `${baseName} (복사)`,
    builtInEnabled: structuredClone(source.builtInEnabled ?? {}),
    cautionEnabled: structuredClone(source.cautionEnabled ?? {}),
    spacingFolderEnabled: structuredClone(source.spacingFolderEnabled ?? {}),
    customRules: structuredClone(source.customRules ?? []),
    globalExcludePhrases: [...(source.globalExcludePhrases ?? [])],
    cautionRulesFingerprint: source.cautionRulesFingerprint,
    cautionEnabledPolicyVersion: source.cautionEnabledPolicyVersion,
    spacingFolderEnabledPolicyVersion: source.spacingFolderEnabledPolicyVersion,
    compoundMigrateVersion: source.compoundMigrateVersion,
    spellingRulesFingerprint: source.spellingRulesFingerprint,
    savedAt: source.savedAt,
    tags: structuredClone(source.tags ?? []),
    memo: source.memo,
    pillarMemos: source.pillarMemos
      ? structuredClone(source.pillarMemos)
      : undefined,
    projectContext: source.projectContext
      ? structuredClone(source.projectContext)
      : undefined,
    workHistory: source.workHistory
      ? structuredClone(source.workHistory)
      : undefined,
    manualFindings: source.manualFindings
      ? structuredClone(source.manualFindings)
      : undefined,
    consistencyDecisions: source.consistencyDecisions
      ? structuredClone(source.consistencyDecisions)
      : undefined,
    criteriaCheckpoint: source.criteriaCheckpoint,
  };
}
