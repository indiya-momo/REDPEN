import spellingRulesJson from '../data/spelling-rules.json';
import { MAX_RULES } from './ruleTypes.js';
import { isLoanwordSpellingRule } from './loanwordCheckRules.js';
import {
  buildSpellingCheckRuleFromBuiltIn,
  builtInEnabledKey,
  hasSpellingFindVariants,
} from './spellingRuleEntry.js';
import {
  hasRowFindReplaces,
  normalizeFindReplaces,
} from './spellingFindReplaces.js';
import { computeSpellingRulesFingerprint } from './spellingRulesFingerprint.js';
import {
  DICT_AUTO_SEARCH_RULES,
  applyDictAutoSearchEnabled,
  insertDictAutoSearchRules,
} from './dictAutoSearch.js';
import {
  TYPO_SUSPECT_RULE,
  applyTypoSuspectEnabled,
  insertTypoSuspectRule,
} from './typoSuspectRule.js';

/** @param {typeof spellingRulesJson} rows */
export function spellingRulesFingerprint(rows = spellingRulesJson) {
  return computeSpellingRulesFingerprint(rows);
}

/** @param {import('./ruleTypes.js').Rule} rule */
export function countsTowardSpellingQuota(rule) {
  return rule.countsInQuota !== false;
}

/** @param {typeof spellingRulesJson[number]} row */
function builtInRuleFromRow(row) {
  const fromSheet = row.countsInQuota !== false;
  const finds =
    row.finds?.filter((f) => String(f ?? '').trim()).length >= 2
      ? row.finds.map((f) => String(f).trim())
      : undefined;
  const ruleId = String(row.ruleId ?? '').trim() || undefined;
  const displayLabel = String(row.displayLabel ?? '').trim() || undefined;
  const findReplaces = finds
    ? normalizeFindReplaces(row.findReplaces, finds)
    : undefined;

  return {
    find: row.find,
    replace: row.replace,
    enabled: row.enabled === true,
    builtIn: true,
    tip: String(row.tip ?? '').trim(),
    memo: String(row.memo ?? '').trim(),
    countsInQuota: fromSheet,
    visible: row.visible !== false,
    dividerGroup: String(row.dividerGroup ?? '').trim() || undefined,
    ...(row.dividerLabel
      ? { dividerLabel: String(row.dividerLabel).trim() }
      : {}),
    // findReplaces 행은 J(overlay_replace)를 쓰지 않는다 — 찾은 말마다 →고칠말
    ...(row.overlayReplace && !findReplaces
      ? { overlayReplace: String(row.overlayReplace).trim() }
      : {}),
    ...(ruleId ? { ruleId } : {}),
    ...(finds ? { finds } : {}),
    ...(findReplaces ? { findReplaces } : {}),
    ...(displayLabel ? { displayLabel } : {}),
    // 붙여 쓴 find·외래어: 어절 첫머리만. 고유명사+뒤 성분은 ruleEngine에서 예외.
    ...(isLoanwordSpellingRule(row) ||
    row.find === '쳐지' ||
    row.find === '해질녘' ||
    row.find === '해질무렵'
      ? { requireLeadingBoundary: true }
      : {}),
    ...(row.allowAttachedPrefix === true ? { allowAttachedPrefix: true } : {}),
    ...(Array.isArray(row.excludeWords) && row.excludeWords.length
      ? { excludeWords: row.excludeWords }
      : {}),
  };
}

/** @param {import('./ruleTypes.js').Rule} rule */
export function isBuiltInRuleVisible(rule) {
  return rule.visible !== false;
}

/** @type {import('./ruleTypes.js').Rule[]} */
export const BUILT_IN_RULES = spellingRulesJson.map(builtInRuleFromRow);

export const BUILT_IN_QUOTA_RULES = BUILT_IN_RULES.filter(countsTowardSpellingQuota);

export const BUILT_IN_GUIDE_RULES = BUILT_IN_RULES.filter(
  (r) => !countsTowardSpellingQuota(r),
);

export const BUILT_IN_QUOTA_RULES_UI = BUILT_IN_QUOTA_RULES.filter(
  isBuiltInRuleVisible,
);

export const BUILT_IN_GUIDE_RULES_UI = BUILT_IN_GUIDE_RULES.filter(
  isBuiltInRuleVisible,
);

/** 외래어 표기법 구분 — 묶음 이름이 "자주 틀리는 외래어 표기법(…)"(구: 외래어 표기법)인 내장 규칙 */
export const LOANWORD_QUOTA_RULES = BUILT_IN_QUOTA_RULES.filter(
  isLoanwordSpellingRule,
);

/** 맞춤법 규칙 구분 — 외래어 표기법 묶음을 뺀 나머지 내장 규칙 */
export const SPELLING_QUOTA_RULES = BUILT_IN_QUOTA_RULES.filter(
  (r) => !isLoanwordSpellingRule(r),
);

export const LOANWORD_QUOTA_RULES_UI = LOANWORD_QUOTA_RULES.filter(
  isBuiltInRuleVisible,
);

export const SPELLING_QUOTA_RULES_UI = insertTypoSuspectRule(
  insertDictAutoSearchRules(SPELLING_QUOTA_RULES.filter(isBuiltInRuleVisible)),
);

/**
 * 맞춤법 탭 기준 전부(시트 맞춤법 + 사전 자동 검색 + 오탈자 의심).
 * 활성 수·검수 확인창이 같이 쓴다. 검사 엔진 입력(spellingActiveRules)에는 넣지 않는다.
 */
export const SPELLING_CRITERIA_RULES = [
  ...SPELLING_QUOTA_RULES,
  ...DICT_AUTO_SEARCH_RULES,
  TYPO_SUSPECT_RULE,
];

/** 내장 기준 전부(맞춤법 + 외래어 + 사전 자동 검색 + 오탈자 의심). 활성 수·프로젝트 표시·마이페이지 목록이 같이 쓴다. */
export const BUILT_IN_CRITERIA_RULES = [
  ...BUILT_IN_QUOTA_RULES,
  ...DICT_AUTO_SEARCH_RULES,
  TYPO_SUSPECT_RULE,
];

export const SPELLING_RULES_FP = spellingRulesFingerprint();

export { builtInEnabledKey, buildSpellingCheckRuleFromBuiltIn, hasSpellingFindVariants };

export function builtInEnabledFromSheet() {
  return applyTypoSuspectEnabled(
    applyDictAutoSearchEnabled(
      Object.fromEntries(
        BUILT_IN_RULES.map((r) => [builtInEnabledKey(r), r.enabled === true]),
      ),
      null,
    ),
    null,
  );
}

/**
 * @param {Record<string, boolean>} [saved]
 * @param {string | null | undefined} [savedFingerprint]
 */
export function migrateBuiltInEnabled(saved = {}, savedFingerprint = null) {
  const defaults = builtInEnabledFromSheet();
  if (savedFingerprint !== SPELLING_RULES_FP) {
    return applyTypoSuspectEnabled(
      applyDictAutoSearchEnabled(defaults, saved),
      saved,
    );
  }
  const merged = { ...defaults };
  for (const r of BUILT_IN_RULES) {
    const key = builtInEnabledKey(r);
    if (Object.prototype.hasOwnProperty.call(saved, key)) {
      merged[key] = saved[key] === true;
      continue;
    }
    if (hasSpellingFindVariants(r)) {
      const finds = r.finds ?? [];
      const hasLegacyKey = finds.some((f) =>
        Object.prototype.hasOwnProperty.call(saved, f),
      );
      if (hasLegacyKey) {
        // 예전 이형태별 키만 있을 때: 하나라도 켜져 있으면 on
        merged[key] = finds.some((f) => saved[f] === true);
      }
      // 새 규칙(키·레거시 모두 없음)은 defaults[key] 유지
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(saved, r.find)) {
      merged[r.find] = saved[r.find] === true;
    }
  }
  return applyTypoSuspectEnabled(
    applyDictAutoSearchEnabled(merged, saved),
    saved,
  );
}

/**
 * @param {Record<string, boolean>} builtInEnabled
 * @param {import('./ruleTypes.js').Rule | string} ruleOrKey
 */
export function isBuiltInRuleEnabled(builtInEnabled, ruleOrKey) {
  const key =
    typeof ruleOrKey === 'string'
      ? ruleOrKey
      : builtInEnabledKey(/** @type {import('./ruleTypes.js').Rule} */ (ruleOrKey));
  return builtInEnabled[key] === true;
}

const tipLookup = new Map(
  spellingRulesJson.map((row) => [
    `${row.find}\0${row.replace}`,
    String(row.tip ?? '').trim(),
  ]),
);

const tipByRuleId = new Map(
  spellingRulesJson.flatMap((row) => {
    const id = String(row.ruleId ?? '').trim();
    const tip = String(row.tip ?? '').trim();
    if (!id || !tip) return [];
    return [[id, tip]];
  }),
);

/** @param {string} find @param {string} replace @param {string} [spellingRuleId] */
export function getBuiltInTip(find, replace, spellingRuleId) {
  const id = String(spellingRuleId ?? '').trim();
  if (id && tipByRuleId.has(id)) return tipByRuleId.get(id) ?? '';
  return tipLookup.get(`${find}\0${replace}`) ?? '';
}

const overlayReplaceLookup = new Map(
  spellingRulesJson.flatMap((row) => {
    const text = String(row.overlayReplace ?? '').trim();
    if (!text || hasRowFindReplaces(row)) return [];
    return [[`${row.find}\0${row.replace}`, text]];
  }),
);

const overlayByRuleId = new Map(
  spellingRulesJson.flatMap((row) => {
    const id = String(row.ruleId ?? '').trim();
    const text = String(row.overlayReplace ?? '').trim();
    if (!id || !text || hasRowFindReplaces(row)) return [];
    return [[id, text]];
  }),
);

/** @param {string} find @param {string} replace @param {string} [spellingRuleId] */
export function getBuiltInOverlayReplace(find, replace, spellingRuleId) {
  const id = String(spellingRuleId ?? '').trim();
  if (id && overlayByRuleId.has(id)) return overlayByRuleId.get(id) ?? null;
  // finds 이형태 묶음: spellingRuleId가 시트 대표 find(설레이)인 경우가 많음.
  // inst.find는 정규식 alternation이라 find\0replace 키가 안 맞는다.
  const repl = String(replace ?? '').trim();
  if (id && repl) {
    const byPrimaryFind = overlayReplaceLookup.get(`${id}\0${repl}`);
    if (byPrimaryFind) return byPrimaryFind;
  }
  return overlayReplaceLookup.get(`${find}\0${replace}`) ?? null;
}

export { MAX_RULES };
