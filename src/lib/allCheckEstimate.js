/**
 * 검수 한 번(runAllCheck) 예상 시간·타임라인 단계.
 * 쪽당 초는 상한 1.5. 1단계 구현이 콘솔에 실제 ms를 남기면 그 값으로 바꾼다.
 */

/** 실제 대기 상한은 5초(KIWI_BROWSER_LOAD_MAX_MS). 콜드 약 2초. 넘기면 바른으로 넘어간다. */
export const ALL_CHECK_KIWI_PREP_SEC = 7;
export const ALL_CHECK_SPELLING_SEC_PER_PAGE = 0.4;
export const ALL_CHECK_AUX_SEC_PER_PAGE = 0.25;
export const ALL_CHECK_UNIFY_SEC_PER_PAGE = 0.85;
export const ALL_CHECK_SEC_PER_PAGE =
  ALL_CHECK_SPELLING_SEC_PER_PAGE +
  ALL_CHECK_AUX_SEC_PER_PAGE +
  ALL_CHECK_UNIFY_SEC_PER_PAGE;

/** 화면에 쓰는 예상 분은 계산값의 60%. */
export const ALL_CHECK_ETA_DISPLAY_SCALE = 0.6;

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
  { id: 'unify', number: 5, label: '표기 통일', tone: 'consistency' },
];

/** 엑셀 시트·PDF 주석 이름. 옛 이름(맞춤법 확인 등)은 스냅숏 읽기용. */
export const ALL_CHECK_EXPORT_SHEET_NAMES = {
  spelling: '① 맞춤법 규칙',
  loanword: '② 외래어 표기',
  caution: '③ 편집자 검토',
  auxiliary: '④ 본용언·보조용언',
  unify: '⑤ 표기 통일',
};

/** ①~③은 맞춤법 한 번에 돌리고, 보기만 칸을 나눈다. */
export const ALL_CHECK_SPELLING_DISPLAY_IDS = /** @type {const} */ ([
  'spelling',
  'loanword',
  'caution',
]);

/**
 * 고른 칸만 타임라인에 둔다. 칸 번호(①~⑤)는 그대로 둔다.
 * @param {Partial<Record<AllCheckStepDef['id'], boolean>>} [selected]
 * @returns {AllCheckStepDef[]}
 */
export function selectedAllCheckSteps(selected = {}) {
  return ALL_CHECK_TIMELINE_STEPS.filter((step) => selected[step.id] === true);
}

/**
 * @param {number} pageCount
 * @param {AllCheckStepDef[]} [steps]
 * @returns {number}
 */
export function estimateAllCheckSeconds(
  pageCount,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  const pages = Math.max(0, Number(pageCount) || 0);
  const ids = new Set((steps ?? ALL_CHECK_TIMELINE_STEPS).map((s) => s.id));
  let sec = ALL_CHECK_KIWI_PREP_SEC;
  if (ALL_CHECK_SPELLING_DISPLAY_IDS.some((id) => ids.has(id))) {
    sec += pages * ALL_CHECK_SPELLING_SEC_PER_PAGE;
  }
  if (ids.has('auxiliary')) sec += pages * ALL_CHECK_AUX_SEC_PER_PAGE;
  if (ids.has('unify')) sec += pages * ALL_CHECK_UNIFY_SEC_PER_PAGE;
  return sec;
}

/**
 * 분 단위 올림. 화면은 계산값의 60%(98쪽 → 2, 199쪽 → 4).
 * @param {number} pageCount
 * @param {AllCheckStepDef[]} [steps]
 * @returns {number}
 */
export function estimateAllCheckMinutes(
  pageCount,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  return Math.max(
    1,
    Math.ceil(
      (estimateAllCheckSeconds(pageCount, steps) *
        ALL_CHECK_ETA_DISPLAY_SCALE) /
        60,
    ),
  );
}

/**
 * 로딩 문구용 구간. 최댓값은 분 올림, 하한은 그 절반.
 * @param {number} estimatedMinutes
 * @returns {{ half: number, max: number }}
 */
export function allCheckEtaRange(estimatedMinutes) {
  const max = Math.max(1, Math.round(Number(estimatedMinutes) || 0));
  const half = Math.max(1, Math.round(max / 2));
  return { half, max };
}

/**
 * @param {number} estimatedMinutes
 * @returns {string}
 */
export function allCheckEtaCopy(estimatedMinutes) {
  const { half, max } = allCheckEtaRange(estimatedMinutes);
  return `예상 시간 : 약 [${half}~${max}]분`;
}

/** ①~③ 보기용 칸 속도. 2배에 더해 지금보다 1.3배. */
export const SPELLING_DISPLAY_BAR_SPEED = 1.3;

/**
 * ①~③ 보기용 칸을 채우는 간격(ms). 실제 맞춤법 구간이 먼저 끝나면 남은 칸은 바로 채운다.
 * 처음부터 2배로 움직인 뒤, 그 속도를 다시 1.3배로 한다.
 * @param {number} pageCount
 * @param {number} [spellingStepCount]
 * @returns {number}
 */
export function spellingDisplaySliceMs(pageCount, spellingStepCount = 3) {
  const pages = Math.max(0, Number(pageCount) || 0);
  const n = Math.max(1, Number(spellingStepCount) || 3);
  return (
    ((pages * ALL_CHECK_SPELLING_SEC_PER_PAGE) / n) *
    1000 *
    0.5 /
    SPELLING_DISPLAY_BAR_SPEED
  );
}

/**
 * 로딩바가 현재 칸을 채우는 시간(ms).
 * @param {number} runningIndex
 * @param {number} pageCount
 * @param {AllCheckStepDef[]} [steps]
 * @returns {number}
 */
export function allCheckBarSegmentMs(
  runningIndex,
  pageCount,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  const pages = Math.max(0, Number(pageCount) || 0);
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  const step = list[runningIndex];
  if (step?.id === 'auxiliary') {
    return pages * ALL_CHECK_AUX_SEC_PER_PAGE * 1000;
  }
  if (step?.id === 'unify') {
    return pages * ALL_CHECK_UNIFY_SEC_PER_PAGE * 1000;
  }
  const spellingCount = list.filter((s) =>
    ALL_CHECK_SPELLING_DISPLAY_IDS.includes(s.id),
  ).length;
  return spellingDisplaySliceMs(pages, spellingCount || 3);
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
 * @param {number} runningIndex 0-based. 고른 칸 안에서의 순서.
 * @param {AllCheckStepDef[]} [steps]
 * @returns {{ current: number, total: number, label: string }}
 */
export function allCheckProgressCopy(
  runningIndex,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  const total = list.length;
  if (total === 0) return { current: 0, total: 0, label: '' };
  const index = Math.min(Math.max(0, runningIndex), total - 1);
  const step = list[index];
  return {
    current: index + 1,
    total,
    label: step.label,
  };
}

/**
 * @param {AllCheckStepStatus[]} statuses
 * @param {number} runningIndex
 * @param {AllCheckStepDef[]} [steps]
 * @returns {AllCheckStepStatus[]}
 */
export function markTimelineRunning(
  statuses,
  runningIndex,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  return statuses.map((status, i) => {
    const def = list[i];
    if (def?.deferred) return 'deferred';
    if (i < runningIndex) return 'done';
    if (i === runningIndex) return 'running';
    return 'pending';
  });
}

/**
 * ①~③을 모두 완료로 두고 ④를 검수 중.
 * @param {AllCheckStepStatus[]} statuses
 * @param {AllCheckStepDef[]} [steps]
 * @returns {AllCheckStepStatus[]}
 */
export function markSpellingDisplayComplete(
  statuses,
  steps = ALL_CHECK_TIMELINE_STEPS,
) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  const next = list.findIndex(
    (s) => s.id === 'auxiliary' || s.id === 'unify',
  );
  return markTimelineRunning(
    statuses,
    next < 0 ? Math.max(0, list.length - 1) : next,
    list,
  );
}

/**
 * ④까지 완료. ⑤를 검수 중.
 * @param {AllCheckStepDef[]} [steps]
 * @returns {AllCheckStepStatus[]}
 */
export function markAuxiliaryComplete(steps = ALL_CHECK_TIMELINE_STEPS) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  const next = list.findIndex((s) => s.id === 'unify');
  return markTimelineRunning(
    list.map(() => 'pending'),
    next < 0 ? Math.max(0, list.length - 1) : next,
    list,
  );
}

/**
 * 고른 칸 완료.
 * @param {AllCheckStepDef[]} [steps]
 * @returns {AllCheckStepStatus[]}
 */
export function markUnifyComplete(steps = ALL_CHECK_TIMELINE_STEPS) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  return list.map(() => 'done');
}

/**
 * @param {AllCheckStepDef[]} [steps]
 * @returns {AllCheckStepStatus[]}
 */
export function initialAllCheckStatuses(steps = ALL_CHECK_TIMELINE_STEPS) {
  const list = steps?.length ? steps : ALL_CHECK_TIMELINE_STEPS;
  return markTimelineRunning(
    list.map(() => 'pending'),
    0,
    list,
  );
}
