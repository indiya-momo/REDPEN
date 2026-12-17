/**
 * ⑤ 외래어 이름 표기 통일 — 후보 짝을 결과 묶음으로 만든다.
 * 위치는 규칙 엔진 결과(두 표기를 각각 찾은 묶음)에서 가져온다.
 */

export const LOAN_NAME_VARIANT_PATTERN_KIND = 'loan-name-variant-unify';
export const LOAN_NAME_VARIANT_GRADE = '통일 권고';

/** @param {{ patternKind?: string } | null | undefined} group */
export function isLoanNameVariantGroup(group) {
  return group?.patternKind === LOAN_NAME_VARIANT_PATTERN_KIND;
}

/**
 * @param {import('./pairs.js').LoanNameVariantPair[]} pairs
 * @param {Map<string, object[]>} instancesByWord 표기 → 찾은 위치들
 * @returns {import('../ruleEngine.js').GroupedResult[]}
 */
export function buildLoanNameVariantGroups(pairs, instancesByWord) {
  /** @type {import('../ruleEngine.js').GroupedResult[]} */
  const out = [];
  for (const pair of pairs) {
    const major = instancesByWord.get(pair.major) ?? [];
    const minor = instancesByWord.get(pair.minor) ?? [];
    if (!major.length || !minor.length) continue;
    const label = `${pair.major} ${major.length} : ${pair.minor} ${minor.length}`;
    out.push({
      id: `${LOAN_NAME_VARIANT_PATTERN_KIND}:${pair.major}|${pair.minor}`,
      patternKind: LOAN_NAME_VARIANT_PATTERN_KIND,
      label,
      find: pair.minor,
      replace: pair.major,
      groupDisplayLabel: label,
      tip: `${LOAN_NAME_VARIANT_GRADE} · 「${pair.major}」로 통일 (다른 사람 이름이면 그대로 둠)`,
      loanNameMajor: pair.major,
      loanNameMinor: pair.minor,
      instances: [
        ...minor.map((inst) => ({
          ...inst,
          suggestedText: String(inst.matchedText ?? '').replace(pair.minor, pair.major),
        })),
        ...major.map((inst) => ({
          ...inst,
          suggestedText: String(inst.matchedText ?? ''),
        })),
      ],
    });
  }
  return out;
}
