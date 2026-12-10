import { describe, expect, it } from 'vitest';
import {
  SPELLING_QUOTA_RULES_UI,
  builtInEnabledFromSheet,
  migrateBuiltInEnabled,
} from './builtInRules.js';
import { buildSpellingRuleBundles } from './spellingRuleBundles.js';
import { spellingRuleChecklistParts } from './spellingRuleEntry.js';
import {
  TYPO_SUSPECT_LABEL,
  TYPO_SUSPECT_RULE,
  TYPO_SUSPECT_RULE_ID,
  applyTypoSuspectEnabled,
  insertTypoSuspectRule,
  isTypoSuspectRule,
} from './typoSuspectRule.js';

describe('typoSuspectRule', () => {
  it('잘못된 표현(그 외) 묶음 끝에 붙고 표시 이름은 오탈자 의심이다', () => {
    const withTypo = insertTypoSuspectRule(
      SPELLING_QUOTA_RULES_UI.filter((r) => !isTypoSuspectRule(r)),
    );
    const b2 = buildSpellingRuleBundles(withTypo).find((b) => b.id === 'B2');
    expect(b2?.label).toBe('잘못된 표현(그 외)');
    expect(b2?.rules.at(-1)).toMatchObject({
      ruleId: TYPO_SUSPECT_RULE_ID,
      displayLabel: TYPO_SUSPECT_LABEL,
    });
    expect(spellingRuleChecklistParts(TYPO_SUSPECT_RULE)).toEqual({
      find: TYPO_SUSPECT_LABEL,
      replace: '',
    });
  });

  it('기본 켜짐 · 저장 false는 유지', () => {
    expect(builtInEnabledFromSheet()[TYPO_SUSPECT_RULE_ID]).toBe(true);
    expect(
      applyTypoSuspectEnabled({}, { [TYPO_SUSPECT_RULE_ID]: false })[
        TYPO_SUSPECT_RULE_ID
      ],
    ).toBe(false);
    expect(migrateBuiltInEnabled({})[TYPO_SUSPECT_RULE_ID]).toBe(true);
  });
});
