/**
 * 맞춤법 「잘못된 표현(그 외)」 폴더 끝 — 시트 밖 「오탈자 의심」 칸.
 * 정규식 검사 엔진에는 넣지 않고, 기준 목록·활성 수만 본다.
 */

export const TYPO_SUSPECT_RULE_ID = 'typo-suspect';
export const TYPO_SUSPECT_LABEL = '오탈자 의심';
export const TYPO_SUSPECT_DIVIDER_GROUP = 'B2';
export const TYPO_SUSPECT_DIVIDER_LABEL = '잘못된 표현(그 외)';

/** @type {import('./ruleTypes.js').Rule} */
export const TYPO_SUSPECT_RULE = {
  ruleId: TYPO_SUSPECT_RULE_ID,
  find: TYPO_SUSPECT_RULE_ID,
  replace: '',
  displayLabel: TYPO_SUSPECT_LABEL,
  dividerGroup: TYPO_SUSPECT_DIVIDER_GROUP,
  dividerLabel: TYPO_SUSPECT_DIVIDER_LABEL,
  enabled: true,
  builtIn: true,
  visible: true,
  countsInQuota: true,
  tip: '',
};

/** @param {import('./ruleTypes.js').Rule | null | undefined} rule */
export function isTypoSuspectRule(rule) {
  return String(rule?.ruleId ?? '').trim() === TYPO_SUSPECT_RULE_ID;
}

/**
 * B2(잘못된 표현(그 외)) 묶음 끝에 한 칸을 붙인다.
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
export function insertTypoSuspectRule(rules) {
  if ((rules ?? []).some((r) => isTypoSuspectRule(r))) return [...(rules ?? [])];
  /** @type {import('./ruleTypes.js').Rule[]} */
  const out = [];
  let inserted = false;
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i];
    out.push(rule);
    const group = String(rule.dividerGroup ?? '').trim();
    const next = String(rules[i + 1]?.dividerGroup ?? '').trim();
    if (
      group === TYPO_SUSPECT_DIVIDER_GROUP &&
      next !== TYPO_SUSPECT_DIVIDER_GROUP
    ) {
      out.push(TYPO_SUSPECT_RULE);
      inserted = true;
    }
  }
  if (!inserted) out.push(TYPO_SUSPECT_RULE);
  return out;
}

/**
 * 키가 없으면 기본 켬. 저장된 false는 유지한다.
 * @param {Record<string, boolean>} map
 * @param {Record<string, boolean> | null | undefined} saved
 */
export function applyTypoSuspectEnabled(map, saved) {
  const next = { ...map };
  const src =
    saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : next;
  if (Object.prototype.hasOwnProperty.call(src, TYPO_SUSPECT_RULE_ID)) {
    next[TYPO_SUSPECT_RULE_ID] = src[TYPO_SUSPECT_RULE_ID] === true;
  } else {
    next[TYPO_SUSPECT_RULE_ID] = true;
  }
  return next;
}
