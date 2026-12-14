import { ALL_CHECK_TIMELINE_STEPS } from '../allCheckEstimate.js';

const CHECK_IDS = new Set(ALL_CHECK_TIMELINE_STEPS.map((step) => step.id));

/** @type {Record<string, string>} */
const LABEL_BY_ID = Object.fromEntries(
  ALL_CHECK_TIMELINE_STEPS.map((step) => [step.id, step.label]),
);

/**
 * 자동 검수 ①~⑤. 해당 없으면 빈 문자열.
 * @param {{
 *   checkId?: unknown,
 *   category?: unknown,
 *   patternKind?: unknown,
 *   pillarTone?: unknown,
 *   fromUnify?: unknown,
 *   isUnify?: unknown,
 * } | null | undefined} origin
 */
export function checkIdFromOrigin(origin) {
  if (!origin) return '';
  const stored = String(origin.checkId ?? '');
  if (CHECK_IDS.has(stored)) return stored;
  if (origin.fromUnify === true || origin.isUnify === true) return 'unify';
  const pattern = String(origin.patternKind ?? '');
  if (pattern === 'auxiliary-verb') return 'auxiliary';
  const cat = String(origin.category ?? '');
  if (cat === 'loanword') return 'loanword';
  if (cat === 'caution') return 'caution';
  if (cat === 'spelling' || cat === 'builtin') return 'spelling';
  if (cat === 'auxiliary') return 'auxiliary';
  if (cat === 'unify') return 'unify';
  const pillar = String(origin.pillarTone ?? '');
  if (pillar === 'loanword') return 'loanword';
  if (pillar === 'caution') return 'caution';
  if (pillar === 'auxiliary') return 'auxiliary';
  if (pillar === 'spelling') return 'spelling';
  if (pillar === 'consistency' && origin.fromUnify === true) return 'unify';
  return '';
}

/** @param {string} checkId */
export function checkOriginLabel(checkId) {
  const id = String(checkId ?? '');
  return LABEL_BY_ID[id] ?? '';
}
