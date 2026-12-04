/**
 * 검수 한 번(runAllCheck) 예상 시간·타임라인 단계.
 * 쪽당 초는 잠정값. 1단계 구현이 콘솔에 실제 ms를 남기면 그 값으로 바꾼다.
 */

export const ALL_CHECK_KIWI_PREP_SEC = 15;
export const ALL_CHECK_SPELLING_SEC_PER_PAGE = 0.5;
export const ALL_CHECK_AUX_SEC_PER_PAGE = 0.3;
export const ALL_CHECK_UNIFY_SEC_PER_PAGE = 1.0;
export const ALL_CHECK_SEC_PER_PAGE =
  ALL_CHECK_SPELLING_SEC_PER_PAGE +
  ALL_CHECK_AUX_SEC_PER_PAGE +
  ALL_CHECK_UNIFY_SEC_PER_PAGE;

/** @typedef {'pending' | 'running' | 'done' | 'deferred'} AllCheckStepStatus */

/** @typedef {{
 *   id: 'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify',
 *   number: number,
 *   label: string,
 *   tone: 'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'consistency',
 *   deferred?: boolean,
 * }} AllCheckStepDef */

/** @type {AllCheckStepDef[]} */
export const ALL_CHECK_TIMELINE_STEPS = [
  { id: 'spelling', number: 1, label: '맞춤법 규칙', tone: 'spelling' },
  { id: 'loanword', number: 2, label: '외래어 표기법', tone: 'loanword' },
  { id: 'caution', number: 3, label: '편집자 검토 필요', tone: 'caution' },
  { id: 'auxiliary', number: 4, label: '본용언·보조용언', tone: 'auxiliary' },
  {
    id: 'unify',
    number: 5,
    label: '명사 표기 통일',
    tone: 'consistency',
    deferred: true,
  },
];

/**
 * @param {number} pageCount
 * @returns {number}
 */
export function estimateAllCheckSeconds(pageCount) {
  const pages = Math.max(0, Number(pageCount) || 0);
  return ALL_CHECK_KIWI_PREP_SEC + pages * ALL_CHECK_SEC_PER_PAGE;
}

/**
 * 분 단위 올림. 98쪽 → 4, 199쪽 → 7.
 * @param {number} pageCount
 * @returns {number}
 */
export function estimateAllCheckMinutes(pageCount) {
  return Math.max(1, Math.ceil(estimateAllCheckSeconds(pageCount) / 60));
}

/**
 * ①~③ 보기용 칸을 채우는 간격(ms). 실제 맞춤법 구간이 먼저 끝나면 남은 칸은 바로 채운다.
 * @param {number} pageCount
 * @returns {number}
 */
export function spellingDisplaySliceMs(pageCount) {
  const pages = Math.max(0, Number(pageCount) || 0);
  return ((pages * ALL_CHECK_SPELLING_SEC_PER_PAGE) / 3) * 1000;
}

/**
 * 같은 원고인지 보는 키. 쪽 수 + 첫 쪽 앞부분.
 * @param {import('./pdfService.js').PageData[] | null | undefined} pageTexts
 * @returns {string}
 */
export function manuscriptCheckKey(pageTexts) {
  if (!Array.isArray(pageTexts) || pageTexts.length === 0) return '';
  const first = String(pageTexts[0]?.text ?? '');
  return `${pageTexts.length}:${first.slice(0, 80)}`;
}

/**
 * 같은 원고에서 탭별 다시 검수는 차감하지 않는다.
 * @param {string} paidKey
 * @param {import('./pdfService.js').PageData[] | null | undefined} pageTexts
 * @returns {boolean}
 */
export function isSameManuscriptRecheckFree(paidKey, pageTexts) {
  const key = manuscriptCheckKey(pageTexts);
  return Boolean(paidKey && key && paidKey === key);
}

/**
 * @param {number} runningIndex 0-based. ⑤는 흐리게만.
 * @returns {{ current: number, total: number, label: string }}
 */
export function allCheckProgressCopy(runningIndex) {
  const steps = ALL_CHECK_TIMELINE_STEPS;
  const total = steps.length;
  const index = Math.min(Math.max(0, runningIndex), steps.length - 1);
  const step = steps[index];
  if (step?.deferred) {
    return { current: 4, total, label: '본용언·보조용언 확인 중' };
  }
  return {
    current: step.number,
    total,
    label: `${step.label} 확인 중`,
  };
}

/**
 * @param {AllCheckStepStatus[]} statuses
 * @param {number} runningIndex
 * @returns {AllCheckStepStatus[]}
 */
export function markTimelineRunning(statuses, runningIndex) {
  return statuses.map((status, i) => {
    const def = ALL_CHECK_TIMELINE_STEPS[i];
    if (def?.deferred) return 'deferred';
    if (i < runningIndex) return 'done';
    if (i === runningIndex) return 'running';
    return 'pending';
  });
}

/**
 * ①~③을 모두 완료로 두고 ④를 검수 중.
 * @param {AllCheckStepStatus[]} statuses
 * @returns {AllCheckStepStatus[]}
 */
export function markSpellingDisplayComplete(statuses) {
  return markTimelineRunning(statuses, 3);
}

/**
 * ④까지 완료. ⑤는 따로 실행.
 * @returns {AllCheckStepStatus[]}
 */
export function markAuxiliaryComplete() {
  return ALL_CHECK_TIMELINE_STEPS.map((def) =>
    def.deferred ? 'deferred' : 'done',
  );
}

/**
 * @returns {AllCheckStepStatus[]}
 */
export function initialAllCheckStatuses() {
  return markTimelineRunning(
    ALL_CHECK_TIMELINE_STEPS.map((def) =>
      def.deferred ? 'deferred' : 'pending',
    ),
    0,
  );
}
