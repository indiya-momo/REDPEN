import {
  WORK_GUIDE_KEYS,
  getDevWorkGuideForceStep,
  isWorkGuidePinned,
} from './workGuideKeys.js';
import { isTooltipGuideDismissed } from './tooltipGuideStorage.js';
import { isWorkGuideOnboardingExposureAllowed } from './workGuideOnboardingExposure.js';
import { guestBrowseShowsWorkGuideChain } from './guestBrowsePolicy.js';

function emptyWorkGuideChainState(pinAll) {
  return {
    pinAll,
    showPreUploadGuide: false,
    showLoanwordIntroGuide: false,
    showPdfOpenedGuide: false,
    showLeftCriteriaGuide: false,
    showSpellingStartCheckGuide: false,
    showFirstResultGuide: false,
    showConsistencyGuide: false,
    showDirectWorkToolboxGuide: false,
    showConsistencyUnifyPinGuide: false,
    showConsistencyLiteralGuide: false,
    showAuxiliaryVerbGuide: false,
    showConsistencyStartCheckGuide: false,
    showRuleSetSaveGuide: false,
    showProjectSaveGuide: false,
    showWorkExitGuide: false,
    workGuideOpen: false,
    requestConsistencyTab: false,
    requestSpellingTab: false,
  };
}
/**
 * @param {ReturnType<typeof getWorkGuideChainState>} chain
 * @returns {string | null}
 */
export function activeWorkGuideKeyFromChain(chain) {
  if (chain.showLoanwordIntroGuide) return WORK_GUIDE_KEYS.LOANWORD_INTRO;
  if (chain.showLeftCriteriaGuide) return WORK_GUIDE_KEYS.LEFT_CRITERIA;
  if (chain.showSpellingStartCheckGuide) {
    return WORK_GUIDE_KEYS.SPELLING_START_CHECK;
  }
  if (chain.showPreUploadGuide) return WORK_GUIDE_KEYS.PRE_UPLOAD;
  if (chain.showFirstResultGuide) return WORK_GUIDE_KEYS.FIRST_RESULT;
  if (chain.showPdfOpenedGuide) return WORK_GUIDE_KEYS.PDF_OPENED;
  if (chain.showConsistencyGuide) return WORK_GUIDE_KEYS.CONSISTENCY_INTRO;
  if (chain.showDirectWorkToolboxGuide) {
    return WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX;
  }
  if (chain.showConsistencyUnifyPinGuide) {
    return WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN;
  }
  if (chain.showConsistencyLiteralGuide) {
    return WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND;
  }
  if (chain.showAuxiliaryVerbGuide) return WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO;
  if (chain.showRuleSetSaveGuide) return WORK_GUIDE_KEYS.RULE_SET_SAVE;
  if (chain.showProjectSaveGuide) return WORK_GUIDE_KEYS.PROJECT_SAVE;
  if (chain.showWorkExitGuide) return WORK_GUIDE_KEYS.WORK_EXIT;
  return null;
}

/**
 * @param {ReturnType<typeof getWorkGuideChainState>} chain
 * @returns {number | null}
 */
export function devWorkGuideStepFromChain(chain) {
  if (chain.showLoanwordIntroGuide) return 0;
  if (chain.showLeftCriteriaGuide) return 1;
  if (chain.showSpellingStartCheckGuide) return 2;
  /** 회원 1b·둘러보기 업로드 — LOANWORD(0)과 겹치지 않게 10 */
  if (chain.showPreUploadGuide) return 10;
  if (chain.showFirstResultGuide) return 3;
  if (chain.showConsistencyGuide) return 4;
  if (chain.showDirectWorkToolboxGuide) return 5;
  if (chain.showPdfOpenedGuide) return 4;
  if (chain.showConsistencyUnifyPinGuide) return 6;
  if (chain.showConsistencyLiteralGuide) return 7;
  if (chain.showAuxiliaryVerbGuide) return 8;
  if (chain.showRuleSetSaveGuide) return 6;
  if (chain.showProjectSaveGuide) return 7;
  /** PRE_UPLOAD 가 10 — 회원 종료는 11 */
  if (chain.showWorkExitGuide) return 11;
  return null;
}

/**
 * @param {number} step
 * @param {ReturnType<typeof getWorkGuideChainState>} empty
 * @param {{
 *   hasPdf: boolean,
 *   pageTextsReady: boolean,
 *   workTab: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 * }} ctx
 * @param {boolean} pinAll
 * @param {(key: string) => string} keyFor
 * @param {Record<string, boolean> | null} dismissedMap
 * @param {{ guestBrowseActive?: boolean }} [forceOptions]
 */
function getDevForcedWorkGuideChain(
  step,
  empty,
  ctx,
  pinAll,
  keyFor,
  dismissedMap,
  forceOptions = {},
) {
  const { hasPdf, pageTextsReady, workTab } = ctx;
  const d = (key) => dismissed(keyFor(key), dismissedMap);
  const base = { ...empty, pinAll, workGuideOpen: true };
  const guestBrowse = Boolean(forceOptions.guestBrowseActive);

  if (step === 0) {
    if (guestBrowse) {
      if (d(WORK_GUIDE_KEYS.PRE_UPLOAD)) return null;
      if (!hasPdf) return { ...base, showPreUploadGuide: true };
      return null;
    }
    if (d(WORK_GUIDE_KEYS.LOANWORD_INTRO)) return null;
    return { ...base, showLoanwordIntroGuide: true };
  }

  if (step === 10) {
    if (d(WORK_GUIDE_KEYS.PRE_UPLOAD)) return null;
    if (!hasPdf) return { ...base, showPreUploadGuide: true };
    return null;
  }

  if (!hasPdf) return null;

  if (guestBrowse) {
    switch (step) {
      case 1:
        if (d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
        return { ...base, showLeftCriteriaGuide: true };
      case 2:
        if (!d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
        if (d(WORK_GUIDE_KEYS.SPELLING_START_CHECK)) return null;
        return { ...base, showSpellingStartCheckGuide: true };
      case 3:
        if (!d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
        if (!d(WORK_GUIDE_KEYS.SPELLING_START_CHECK)) return null;
        if (d(WORK_GUIDE_KEYS.FIRST_RESULT)) return null;
        return pageTextsReady ? { ...base, showFirstResultGuide: true } : null;
      case 4:
        if (d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)) return null;
        return { ...base, showConsistencyGuide: true };
      case 5:
        if (d(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)) return null;
        // 자동 검수 탭에 머물러 건수·펼침을 유지한 채 직접 편집 탭을 가리킨다.
        if (workTab !== 'spelling') {
          return { ...empty, pinAll, requestSpellingTab: true };
        }
        return { ...base, showDirectWorkToolboxGuide: true };
      case 6:
        if (d(WORK_GUIDE_KEYS.RULE_SET_SAVE)) return null;
        if (workTab !== 'spelling') {
          return { ...empty, pinAll, requestSpellingTab: true };
        }
        return { ...base, showRuleSetSaveGuide: true };
      case 7:
        if (d(WORK_GUIDE_KEYS.PROJECT_SAVE)) return null;
        return { ...base, showProjectSaveGuide: true };
      default:
        return null;
    }
  }

  switch (step) {
    case 1:
      if (d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
      return { ...base, showLeftCriteriaGuide: true };
    case 2:
      if (!d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
      if (!d(WORK_GUIDE_KEYS.LOANWORD_INTRO)) return null;
      if (d(WORK_GUIDE_KEYS.SPELLING_START_CHECK)) return null;
      return { ...base, showSpellingStartCheckGuide: true };
    case 3:
      if (!d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) return null;
      if (!d(WORK_GUIDE_KEYS.LOANWORD_INTRO)) return null;
      if (!d(WORK_GUIDE_KEYS.SPELLING_START_CHECK)) return null;
      if (d(WORK_GUIDE_KEYS.FIRST_RESULT)) return null;
      return pageTextsReady ? { ...base, showFirstResultGuide: true } : null;
    case 4:
      if (d(WORK_GUIDE_KEYS.PDF_OPENED)) return null;
      return pageTextsReady ? { ...base, showPdfOpenedGuide: true } : null;
    case 5:
      if (d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)) return null;
      return { ...base, showConsistencyGuide: true };
    case 6:
      if (d(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN)) return null;
      return { ...base, showConsistencyUnifyPinGuide: true };
    case 7:
      if (d(WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND)) return null;
      return { ...base, showConsistencyLiteralGuide: true };
    case 8:
      if (d(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO)) return null;
      return { ...base, showAuxiliaryVerbGuide: true };
    case 9:
      if (d(WORK_GUIDE_KEYS.RULE_SET_SAVE)) return null;
      return { ...base, showRuleSetSaveGuide: true };
    case 11:
      if (d(WORK_GUIDE_KEYS.WORK_EXIT)) return null;
      return { ...base, showWorkExitGuide: true };
    default:
      return null;
  }
}

/**
 * @param {string} storageKey
 * @param {Record<string, boolean> | null} dismissedMap
 */
function dismissed(storageKey, dismissedMap) {
  if (dismissedMap && storageKey in dismissedMap) {
    return Boolean(dismissedMap[storageKey]);
  }
  return isTooltipGuideDismissed(storageKey);
}

/**
 * 둘러보기 1~7.
 * @param {{
 *   hasPdf: boolean,
 *   pageTextsReady: boolean,
 *   workTab: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 *   consistencyCheckDone?: boolean,
 *   consistencyExportGuideReady?: boolean,
 * }} ctx
 * @param {(key: string) => string} keyFor
 * @param {Record<string, boolean> | null} dismissedMap
 * @param {{ pinAll?: boolean }} options
 */
function computeGuestBrowseWorkGuideChain(ctx, keyFor, dismissedMap, options) {
  const {
    hasPdf,
    pageTextsReady,
    workTab,
    spellingCheckDone,
  } = ctx;
  const spellingActive = workTab === 'spelling';
  const pinAll = options.pinAll ?? isWorkGuidePinned();
  const d = (key) => {
    if (key === WORK_GUIDE_KEYS.CONSISTENCY_START_CHECK) return true;
    if (key === WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN) return true;
    if (key === WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND) return true;
    if (key === WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO) return true;
    if (key === WORK_GUIDE_KEYS.WORK_EXIT) return true;
    return dismissed(keyFor(key), dismissedMap);
  };
  const empty = emptyWorkGuideChainState(pinAll);

  if (!hasPdf) {
    const showPreUploadGuide = !d(WORK_GUIDE_KEYS.PRE_UPLOAD);
    return {
      ...empty,
      showPreUploadGuide,
      workGuideOpen: showPreUploadGuide,
    };
  }

  if (spellingActive && hasPdf && !d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) {
    return {
      ...empty,
      showLeftCriteriaGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    spellingActive &&
    hasPdf &&
    d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
    !d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
    !spellingCheckDone
  ) {
    return {
      ...empty,
      showSpellingStartCheckGuide: true,
      workGuideOpen: true,
    };
  }

  if (spellingActive && pageTextsReady) {
    if (
      spellingCheckDone &&
      d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
      d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
      !d(WORK_GUIDE_KEYS.FIRST_RESULT)
    ) {
      return {
        ...empty,
        showFirstResultGuide: true,
        workGuideOpen: true,
      };
    }
  }

  const spellingStepsDone =
    d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
    d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
    d(WORK_GUIDE_KEYS.FIRST_RESULT);

  // 4 — 자동 검수 탭에 머무르며 ⑤ 표기 통일
  if (spellingCheckDone && spellingStepsDone && !d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)) {
    if (!spellingActive) {
      return {
        ...empty,
        requestSpellingTab: true,
      };
    }
    return {
      ...empty,
      showConsistencyGuide: true,
      workGuideOpen: true,
    };
  }

  // 5 — 자동 검수 탭에 머무르며 직접 편집 탭·툴바 안내 (결과 건수·펼침 유지)
  if (
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    !d(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)
  ) {
    if (!spellingActive) {
      return {
        ...empty,
        requestSpellingTab: true,
      };
    }
    return {
      ...empty,
      showDirectWorkToolboxGuide: true,
      workGuideOpen: true,
    };
  }

  // 6 — 확인 후 자동 검수 탭 · 다운로드
  if (
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    d(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX) &&
    !d(WORK_GUIDE_KEYS.RULE_SET_SAVE)
  ) {
    if (!spellingActive) {
      return {
        ...empty,
        requestSpellingTab: true,
      };
    }
    return {
      ...empty,
      showRuleSetSaveGuide: true,
      workGuideOpen: true,
    };
  }

  // 7 — 프로젝트 저장
  if (
    hasPdf &&
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    d(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX) &&
    d(WORK_GUIDE_KEYS.RULE_SET_SAVE) &&
    !d(WORK_GUIDE_KEYS.PROJECT_SAVE)
  ) {
    return {
      ...empty,
      showProjectSaveGuide: true,
      workGuideOpen: true,
    };
  }

  return empty;
}

/**
 * 로그인 온보딩: 0 외래어 → 1 기준 → 1b 업로드 → 업로드 후 기준 검수 → 2…
 * 둘러보기 체인과 분리.
 */
function computeMemberWorkGuideChain(ctx, keyFor, dismissedMap, options) {
  const {
    hasPdf,
    pageTextsReady,
    workTab,
    spellingCheckDone,
    consistencyCheckDone = false,
    consistencyExportGuideReady = true,
  } = ctx;
  const spellingActive = workTab === 'spelling';
  const consistencyActive = workTab === 'consistency';
  const pinAll = options.pinAll ?? isWorkGuidePinned();
  const d = (key) => {
    if (key === WORK_GUIDE_KEYS.PRE_UPLOAD && hasPdf) return true;
    // 표기 통일 「기준 검수」말풍선은 쓰지 않음
    if (key === WORK_GUIDE_KEYS.CONSISTENCY_START_CHECK) return true;
    // 여러 항목 찾기 안내는 둘러보기 전용(제거됨)
    if (key === WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND) return true;
    if (key === WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX) return true;
    if (key === WORK_GUIDE_KEYS.PROJECT_SAVE) return true;
    return dismissed(keyFor(key), dismissedMap);
  };
  const empty = emptyWorkGuideChainState(pinAll);

  if (spellingActive && !d(WORK_GUIDE_KEYS.LOANWORD_INTRO)) {
    return {
      ...empty,
      showLoanwordIntroGuide: true,
      workGuideOpen: true,
    };
  }

  if (spellingActive && !d(WORK_GUIDE_KEYS.LEFT_CRITERIA)) {
    return {
      ...empty,
      showLeftCriteriaGuide: true,
      workGuideOpen: true,
    };
  }

  if (!hasPdf && !d(WORK_GUIDE_KEYS.PRE_UPLOAD)) {
    return {
      ...empty,
      showPreUploadGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    spellingActive &&
    hasPdf &&
    d(WORK_GUIDE_KEYS.LOANWORD_INTRO) &&
    d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
    !d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
    !spellingCheckDone
  ) {
    return {
      ...empty,
      showSpellingStartCheckGuide: true,
      workGuideOpen: true,
    };
  }

  if (spellingActive && pageTextsReady) {
    if (
      spellingCheckDone &&
      d(WORK_GUIDE_KEYS.LOANWORD_INTRO) &&
      d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
      d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
      !d(WORK_GUIDE_KEYS.FIRST_RESULT)
    ) {
      return {
        ...empty,
        showFirstResultGuide: true,
        workGuideOpen: true,
      };
    }
  }

  const spellingStepsDone =
    d(WORK_GUIDE_KEYS.LOANWORD_INTRO) &&
    d(WORK_GUIDE_KEYS.LEFT_CRITERIA) &&
    d(WORK_GUIDE_KEYS.SPELLING_START_CHECK) &&
    d(WORK_GUIDE_KEYS.FIRST_RESULT);

  if (spellingCheckDone && spellingStepsDone && !d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)) {
    if (!consistencyActive) {
      return {
        ...empty,
        requestConsistencyTab: true,
      };
    }
    return {
      ...empty,
      showConsistencyGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    consistencyActive &&
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    !d(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN)
  ) {
    return {
      ...empty,
      showConsistencyUnifyPinGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    consistencyActive &&
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN) &&
    !d(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO)
  ) {
    return {
      ...empty,
      showAuxiliaryVerbGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    consistencyActive &&
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN) &&
    d(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO) &&
    !d(WORK_GUIDE_KEYS.RULE_SET_SAVE)
  ) {
    // 「검수를 진행했습니다」확인 뒤에만 저장 안내
    if (!consistencyCheckDone || !consistencyExportGuideReady) return empty;
    return {
      ...empty,
      showRuleSetSaveGuide: true,
      workGuideOpen: true,
    };
  }

  if (
    hasPdf &&
    spellingCheckDone &&
    spellingStepsDone &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_INTRO) &&
    d(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN) &&
    d(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO) &&
    d(WORK_GUIDE_KEYS.RULE_SET_SAVE) &&
    !d(WORK_GUIDE_KEYS.WORK_EXIT)
  ) {
    return {
      ...empty,
      showWorkExitGuide: true,
      workGuideOpen: true,
    };
  }

  return empty;
}

/**
 * @param {{
 *   hasPdf: boolean,
 *   pageTextsReady: boolean,
 *   workTab: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 *   consistencyCheckDone?: boolean,
 *   consistencyExportGuideReady?: boolean,
 * }} ctx
 * @param {(key: string) => string} keyFor
 * @param {Record<string, boolean> | null} dismissedMap
 * @param {{ pinAll?: boolean, guestBrowseActive?: boolean }} options
 */
function computeWorkGuideChainState(ctx, keyFor, dismissedMap, options) {
  if (options.guestBrowseActive) {
    return computeGuestBrowseWorkGuideChain(ctx, keyFor, dismissedMap, options);
  }
  return computeMemberWorkGuideChain(ctx, keyFor, dismissedMap, options);
}

/**
 * @param {ReturnType<typeof getWorkGuideChainState>} empty
 * @param {ReturnType<typeof getWorkGuideChainState>} chain
 * @param {string} uid
 * @param {(key: string) => string} keyFor
 * @param {Record<string, boolean> | null} dismissedMap
 */
function applyOnboardingExposureGate(empty, chain, uid, keyFor, dismissedMap) {
  if (!chain.workGuideOpen) return chain;
  const guideKey = activeWorkGuideKeyFromChain(chain);
  const guideDismissed = guideKey
    ? dismissed(keyFor(guideKey), dismissedMap)
    : true;
  if (
    !isWorkGuideOnboardingExposureAllowed(
      uid,
      chain,
      guideKey,
      guideDismissed,
    )
  ) {
    return { ...empty, pinAll: chain.pinAll };
  }
  return chain;
}

/** 1~7번 말풍선 — 한 번에 하나만, 확인 후 다음 단계 */

/**
 * @param {string} uid
 * @param {{
 *   hasPdf: boolean,
 *   pageTextsReady: boolean,
 *   workTab: 'spelling' | 'consistency',
 *   spellingCheckDone: boolean,
 *   consistencyCheckDone?: boolean,
 *   consistencyExportGuideReady?: boolean,
 * }} ctx
 * @param {(key: string) => string} keyFor
 * @param {Record<string, boolean> | null} [dismissedMap]
 * @param {{ pinAll?: boolean, guestBrowseActive?: boolean }} [options]
 */
export function getWorkGuideChainState(
  uid,
  ctx,
  keyFor,
  dismissedMap = null,
  options = {},
) {
  const pinAll = options.pinAll ?? isWorkGuidePinned();
  const empty = emptyWorkGuideChainState(pinAll);

  // 둘러보기(게스트) 또는 로그인 회원 온보딩. 비로그인·비둘러보기는 끔.
  const guestBrowse =
    options.guestBrowseActive ?? guestBrowseShowsWorkGuideChain();
  const memberUid = typeof uid === 'string' ? uid.trim() : '';
  if (!guestBrowse && !memberUid) {
    return empty;
  }

  const devForceStep = getDevWorkGuideForceStep();
  if (devForceStep != null) {
    const forced = getDevForcedWorkGuideChain(
      devForceStep,
      empty,
      ctx,
      pinAll,
      keyFor,
      dismissedMap,
      { guestBrowseActive: guestBrowse },
    );
    if (forced) return forced;
  }

  const chain = computeWorkGuideChainState(ctx, keyFor, dismissedMap, {
    ...options,
    pinAll,
    guestBrowseActive: guestBrowse,
  });
  // 회원만 노출 횟수 게이트 (게스트 uid '' 는 게이트 통과)
  return applyOnboardingExposureGate(empty, chain, uid, keyFor, dismissedMap);
}
