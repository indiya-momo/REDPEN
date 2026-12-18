import { formatConsistencyListLabel } from './patternDisplayLabels.js';
import {
  isLoanNameVariantGroup,
  LOAN_NAME_VARIANT_GRADE,
} from './loanNameVariant/buildGroups.js';
import {
  getConsistencyUnifyPinnedTailWord,
  isConsistencyUnifyResultGroup,
  resolveConsistencyGroupTailWord,
} from './consistencyUnifyRegister.js';
import { AUXILIARY_VERB_BADGE_LABEL } from './bonBojoRules.js';
import {
  AUX_VERB_PAIR_UNIFY_GRADE,
  AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
} from './auxiliaryVerbPairUnify.js';
import {
  LITERAL_FIND_FEATURE_LABEL,
  UNIFY_FEATURE_LABEL,
} from './consistencyRuleLimit.js';

/** @param {import('./ruleEngine.js').GroupedResult} group */
function auxiliaryItemTitle(group) {
  return group.groupDisplayLabel?.trim() || (group.label || '').trim();
}

/**
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
function consistencyFindDisplayLabel(group) {
  const tail = resolveConsistencyGroupTailWord(group);
  if (tail) {
    return formatConsistencyListLabel(tail);
  }
  const label = (group.label || '').trim();
  if (label) {
    const arrow = label.indexOf(' → ');
    if (arrow >= 0) return label.slice(0, arrow).trim();
    if (!label.startsWith('(?') && !label.includes('$0')) return label;
  }
  return formatConsistencyListLabel(group.find);
}

/**
 * PDF 하이라이트·결과 카드 안내 — 일관성·통일형·공통 항목·본용언+보조용언 구분
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 */
export function getConsistencyHighlightTip(group, customRules = []) {
  const explicit = (group.tip || '').trim();
  if (explicit) return explicit;

  const { badge, label } = getConsistencyResultCardParts(group, customRules);
  if (!label) return badge || '';
  return `${badge} : ${label}`;
}

/**
 * 결과 카드 한 줄 — 배지(일관성·통일형·공통 항목 찾기·본용언 + 보조용언) + 등록 문자열
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 * @returns {{ badge: string, label: string }}
 */
export function getConsistencyResultCardParts(group, customRules = []) {
  if (group.patternKind === 'phrase-slot-find') {
    return {
      badge: '공통 항목 찾기',
      label: consistencyFindDisplayLabel(group),
    };
  }

  if (isLoanNameVariantGroup(group)) {
    return {
      badge: LOAN_NAME_VARIANT_GRADE,
      label: String(group.groupDisplayLabel ?? group.label ?? ''),
    };
  }

  if (group.patternKind === AUX_VERB_PAIR_UNIFY_PATTERN_KIND) {
    return {
      badge: AUX_VERB_PAIR_UNIFY_GRADE,
      label: auxiliaryItemTitle(group),
    };
  }

  if (group.patternKind === 'auxiliary-verb') {
    return {
      badge: AUXILIARY_VERB_BADGE_LABEL,
      label: auxiliaryItemTitle(group),
    };
  }

  const label = consistencyFindDisplayLabel(group);
  const tail = resolveConsistencyGroupTailWord(group);
  const isUnify = isConsistencyUnifyResultGroup(customRules, group);
  const pinnedTail = getConsistencyUnifyPinnedTailWord(customRules);

  if (isUnify && pinnedTail) {
    const pinnedLabel = formatConsistencyListLabel(pinnedTail);
    if (tail === pinnedTail) {
      return {
        badge: UNIFY_FEATURE_LABEL,
        label: `${label} 📌`,
      };
    }
    return {
      badge: UNIFY_FEATURE_LABEL,
      label: `${label} → ${pinnedLabel} 📌`,
    };
  }

  return {
    badge: isUnify ? UNIFY_FEATURE_LABEL : LITERAL_FIND_FEATURE_LABEL,
    label,
  };
}

/**
 * @deprecated 카드 UI는 getConsistencyResultCardParts + 배지 컴포넌트 사용
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {number} [_itemIndex]
 */
export function getConsistencyResultCardTitle(group, _itemIndex = 1) {
  const { badge, label } = getConsistencyResultCardParts(group);
  if (group.patternKind === 'auxiliary-verb') {
    return label ? `${badge} ${label}` : badge;
  }
  return label ? `${badge} ${label}` : badge;
}

/** @param {import('./ruleEngine.js').GroupedResult} group @param {string} source */
export function consistencyResultCardKey(group, source) {
  return `${source}-${group.label}-${group.find}`;
}

/**
 * @param {Array<{ group: import('./ruleEngine.js').GroupedResult, source: string }>} entries
 */
export function buildConsistencyItemIndexMap(entries) {
  const next = { literal: 0, commonString: 0, auxiliary: 0 };
  /** @type {Map<string, number>} */
  const map = new Map();
  for (const { group, source } of entries) {
    if (source !== 'consistency') continue;
    const bucket =
      group.patternKind === 'phrase-slot-find'
        ? 'commonString'
        : group.patternKind === 'auxiliary-verb'
          ? 'auxiliary'
          : 'literal';
    next[bucket] += 1;
    map.set(consistencyResultCardKey(group, source), next[bucket]);
  }
  return map;
}
