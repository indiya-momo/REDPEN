/**
 * 맞춤법·일관성 탭 검수 오케스트레이션: 규칙 집계 → ruleEngine → 결과·가시성.
 * 실행 전 로그인·베타 일일 한도(assertBetaDailyCheckOrAlert)·규칙 개수 상한 검사.
 * trackCheckRun/trackResultViewed로 PostHog에 검수·결과 열람 기록.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { enrichAuxiliaryDictSolid } from '../lib/auxiliaryDictSolid.js';
import { enrichAuxiliaryGluedFromSpaced } from '../lib/auxiliaryGluedFromSpaced.js';
import { enrichAuxiliaryNonAeoSpace } from '../lib/auxiliaryNonAeoSpace.js';
import { isAuxiliaryResultPatternKind } from '../lib/auxiliaryVerbPairUnify.js';
import {
  clearShownAuxiliaryGroups,
  mergeKeptAuxiliaryGroups,
} from '../lib/keepShownAuxiliaryGroups.js';
import {
  buildCautionCheckRules,
  isCautionToggleOn,
} from '../lib/cautionRules.js';
import { enrichCautionDoeDwaeMorph } from '../lib/cautionDoeDwaeMorphFilter.js';
import { enrichCautionKiwiMorph } from '../lib/cautionKiwiMorphFilter.js';
import { enrichCautionYaldaGaneMorph } from '../lib/cautionYaldaGaneMorphFilter.js';
import { enrichSpellingDaboInsideCompoundKeep } from '../lib/daboInsideCompoundKeep.js';
import { sortSpellingResultsForDisplay } from '../utils/main-screen-helpers.js';
import {
  BUILT_IN_RULES,
  buildSpellingCheckRuleFromBuiltIn,
  builtInEnabledKey,
  isBuiltInRuleEnabled,
} from '../lib/builtInRules.js';
import {
  clearVisibilityForGroup,
  clearVisibilityForSource,
  countVisibleInstances,
  emptyResultVisibilityState,
  findActiveGroup,
  getGroupVisibilityMode,
  groupKey,
  isInstanceVisible,
  isResultGroupVisible,
  finalizeConsistencyCheckResults,
  normalizeResultVisibilityState,
  pruneAuxiliaryOverlappingNonAeoSpacing,
  pruneResultVisibility,
  setInstancesVisibilityState,
  toggleGroupVisibilityState,
  toggleInstanceVisibilityState,
} from '../lib/checkResultUtils.js';
import {
  trackCheckRun,
  trackResultViewed,
} from '../lib/analytics.js';
import {
  countActiveRules,
  countBuiltInActiveRules,
  countLoanwordActiveRules,
  countSpacingReviewActiveRules,
  countSpellingRuleActiveRules,
  isOverMaxRules,
  maxRulesExceededMessage,
} from '../lib/activeRuleCount.js';
import {
  MORPH_CONNECTION_FAILED_MESSAGE,
  runRuleCheckAsync,
} from '../lib/ruleEngine.js';
import { clearKiwiAnalyzeCache } from '../lib/kiwiMorph/analyze.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
  markMorphConnectionFailure,
  takeMorphConnectionFailure,
} from '../lib/kiwiMorph/morphConnectionGate.js';
import {
  isMorphEngineRestartNeeded,
  lockMorphEngineForCheck,
  setMorphEngineLock,
  takeMorphEngineRestart,
} from '../lib/kiwiMorph/morphEngineLock.js';
import { clearRemoteAnalyzeCache } from '../lib/kiwiMorph/remoteCache.js';
import {
  consistencyGroupScope,
  filterCustomRulesByConsistencyScope,
  LITERAL_SLOT_PATTERN_KINDS,
} from '../lib/consistencyCheckScopes.js';
import { hasEnabledAuxiliaryVerbRules } from '../lib/auxiliaryVerbRegister.js';
import { ensureDefaultAuxiliaryVerbs } from '../lib/defaultAuxiliaryVerbs.js';
import { AUXILIARY_VERB_FEATURE_LABEL } from '../lib/bonBojoRules.js';
import {
  LITERAL_FIND_FEATURE_LABEL,
  UNIFY_FEATURE_LABEL,
} from '../lib/consistencyRuleLimit.js';
import {
  isConsistencyUnifyResultGroup,
  resolveConsistencyGroupTailWord,
} from '../lib/consistencyUnifyRegister.js';
import { normalizeConsistencyVariant } from '../lib/compoundPairRegister.js';
import {
  assertBetaDailyCheckOrAlert,
  assertBetaDailyQuotaAvailableOrAlert,
} from '../lib/betaDailyQuota.js';
import {
  ALL_CHECK_SPELLING_DISPLAY_IDS,
  estimateAllCheckMinutes,
  initialAllCheckStatuses,
  isSameManuscriptRecheckFree,
  manuscriptCheckKey,
  markTimelineRunning,
  markUnifyComplete,
  selectedAllCheckSteps,
  spellingDisplaySliceMs,
} from '../lib/allCheckEstimate.js';
import {
  rememberAllCheckPaidKey,
  runRegisteredUnifyCandidateFind,
} from './useUnifyCandidateFind.js';
import {
  alertConsistencyCheckAfterRun,
  confirmConsistencyCheckBeforeRun,
  confirmConsistencyUnifyCheckBeforeRun,
  countConsistencyCheckActiveRules,
} from '../lib/consistencyCheckConfirm.js';
import {
  alertSpellingCheckAfterRun,
  confirmSpellingCheckBeforeRun,
} from '../lib/spellingCheckConfirm.js';
import { alertAllCheckAfterRun } from '../lib/allCheckComplete.js';
import { buildAllCheckResultSummary } from '../lib/resultBundleChips.js';
import { isLoanwordSpellingRule } from '../lib/loanwordCheckRules.js';
import { markConsistencyCheckStartedForExportGuide } from '../lib/guestBrowsePolicy.js';
import {
  bootKiwiIfNeeded,
  KIWI_BROWSER_LOAD_MAX_MS,
} from '../lib/kiwiMorph/bootLocal.js';
import {
  isSpacingCategoryEnabled,
  isSpellingKiwiBoundaryEnabled,
  isUnifyCandidateFindEnabled,
} from '../lib/featureFlags.js';
import {
  isAnySpacingFolderEnabled,
  normalizeSpacingFolderEnabled,
} from '../lib/spacingFolderBundles.js';
import {
  dropCautionOwnedByKeptAdnominalDaero,
  dropCautionOwnedByKeptJosaAttach,
  mergeSpacingFolderIntoSpellingResults,
  prepareSpacingFolderMorphCache,
} from '../lib/spacingFolderCheck.js';
import { mergePageBoundaryJoinsIntoSpellingResults } from '../lib/pageBoundaryJoinCheck.js';
import { pruneSpellingHitsOnNonBodyLines } from '../lib/spellingNonBodyLineFilter.js';
import { pruneSpellingHitsCutMidEojeol } from '../lib/spellingMidEojeolFilter.js';
import { recheckAuxiliaryLinebreakJoins } from '../lib/consistencyLinebreakCutFilter.js';
import { prepareNonAeoAuxSpacing } from '../lib/nonAeoAuxSpacing.js';
import { ensureDeHeadwordsLoaded } from '../lib/stdictDeHeadwords.js';
import { ensureStdictPosIndexLoaded } from '../lib/stdictPosIndex.js';
import {
  DICT_AUTO_SEARCH_NOUN_ID,
  DICT_AUTO_SEARCH_PRONOUN_ID,
  DICT_AUTO_SEARCH_SPLIT_ID,
  buildDictAutoSearchGroups,
  isAnyDictAutoSearchEnabled,
} from '../lib/dictAutoSearch.js';
import { prepareDictAutoSearchMorph } from '../lib/dictAutoSearchMorphPrepare.js';
import {
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  buildUnlistedCompoundNounCautionGroups,
} from '../lib/unlistedCompoundNounCaution.js';

const CHECK_RUNTIME_ERROR_MESSAGE = '검수 중 오류';

/** 본보조(④) 규칙·결과 묶음인지 — 통일 권고(pair-unify)도 포함해 재검수 때 안 쌓이게 한다. */
function isAuxiliaryVerbGroup(item) {
  return isAuxiliaryResultPatternKind(item?.patternKind);
}

/** @param {{
 *   builtInEnabled: Record<string, boolean>,
 *   cautionEnabled: Record<string, boolean>,
 *   spacingFolderEnabled?: Record<string, boolean>,
 *   customRules: import('../lib/ruleTypes.js').Rule[],
 *   globalExcludePhrases: string[],
 *   pageTexts: import('../lib/pdfService.js').PageData[],
 *   currentPage: number,
 *   setCurrentPage: (page: number) => void,
 *   setIsProcessing: (v: boolean) => void,
 *   setProgress: (v: { current: number, total: number, phase: string } | null) => void,
 *   afterCheckRef: React.MutableRefObject<() => Promise<boolean>>,
 *   authUid?: string,
 *   authEmail?: string,
 *   onBetaQuotaConsumed?: () => void,
 * }} options
 */
export function useRuleCheck({
  builtInEnabled,
  cautionEnabled,
  spacingFolderEnabled,
  customRules,
  globalExcludePhrases,
  pageTexts,
  currentPage,
  setCurrentPage,
  setIsProcessing,
  setProgress,
  afterCheckRef,
  authUid = '',
  authEmail = '',
  onBetaQuotaConsumed,
}) {
  const [spellingResults, setSpellingResults] = useState([]);
  const [consistencyResults, setConsistencyResults] = useState([]);
  const consistencyResultsRef = useRef(consistencyResults);
  consistencyResultsRef.current = consistencyResults;
  const [spellingSelected, setSpellingSelected] = useState(null);
  const [consistencySelected, setConsistencySelected] = useState(null);
  const [activeSource, setActiveSource] = useState(
    /** @type {'spelling' | 'consistency'} */ ('spelling'),
  );
  const [resultVisibility, setResultVisibility] = useState(
    emptyResultVisibilityState,
  );
  const [spellingCheckDone, setSpellingCheckDone] = useState(false);
  const [consistencyCheckDone, setConsistencyCheckDone] = useState(false);
  /** 검수 버튼 1회 완료마다 +1 — 작업 이력 장부 커밋 신호 */
  const [workHistoryCommitGen, setWorkHistoryCommitGen] = useState(0);
  /** 직전에 완료된 검수 탭 — 유료 스냅숏 저장용 */
  const [lastCompletedCheckScope, setLastCompletedCheckScope] = useState(
    /** @type {'spelling' | 'consistency' | 'all' | null} */ (null),
  );
  const [paidManuscriptKey, setPaidManuscriptKey] = useState('');
  const [allCheckTimeline, setAllCheckTimeline] = useState(
    /** @type {null | {
     *   estimatedMinutes: number,
     *   pageCount: number,
     *   statuses: import('../lib/allCheckEstimate.js').AllCheckStepStatus[],
     *   runningIndex: number,
     * }} */ (null),
  );
  const [lastAllCheckRan, setLastAllCheckRan] = useState(
    /** @type {Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null} */ (
      null
    ),
  );
  const sameManuscriptRecheckFree = isSameManuscriptRecheckFree(
    paidManuscriptKey,
    pageTexts,
  );

  const selectedInstance =
    activeSource === 'spelling' ? spellingSelected : consistencySelected;
  const activeResults =
    activeSource === 'spelling' ? spellingResults : consistencyResults;
  const checkDone = spellingCheckDone || consistencyCheckDone;

  const spellingActiveRules = useMemo(() => {
    const builtIn = BUILT_IN_RULES.filter((r) =>
      isBuiltInRuleEnabled(builtInEnabled, r),
    ).map((r) =>
      buildSpellingCheckRuleFromBuiltIn({
        ...r,
        enabled: true,
        // 외래어 표기법 묶음은 결과·엑셀에서 별도 구분으로 집계
        category: isLoanwordSpellingRule(r) ? 'loanword' : 'spelling',
      }),
    );
    const caution = buildCautionCheckRules(cautionEnabled).map((r) => ({
      ...r,
      enabled: true,
    }));
    return [...builtIn, ...caution];
  }, [builtInEnabled, cautionEnabled]);

  const resolvedCustomRules = useMemo(
    () => ensureDefaultAuxiliaryVerbs(customRules),
    [customRules],
  );

  const consistencyActiveRules = useMemo(
    () =>
      resolvedCustomRules
        // 비아/어 게이트는 enabled 토글만 — 1차 ruleEngine에 넣지 않음
        .filter((r) => r.enabled && !r.auxNonAeoGate)
        .map((r) => ({
          ...r,
          category:
            r.patternKind === 'compound-find' ||
            r.patternKind === 'compound-tail' ||
            r.patternKind === 'compound-spacing' ||
            r.patternKind === 'phrase-slot-find' ||
            r.patternKind === 'auxiliary-verb'
              ? 'consistency'
              : 'custom',
        })),
    [resolvedCustomRules],
  );

  /** 기준 검수 — 여러 항목·표기 통일하기·공통·본+보 모두 포함 */
  const consistencyCriteriaActiveRules = useMemo(
    () => consistencyActiveRules,
    [consistencyActiveRules],
  );

  const restoreFromSession = useCallback(
    /**
     * @param {{
     *   spellingResults?: import('../lib/ruleEngine.js').GroupedResult[],
     *   consistencyResults?: import('../lib/ruleEngine.js').GroupedResult[],
     *   resultVisibility?: import('../lib/checkResultUtils.js').ResultVisibilityState,
     *   spellingSelected?: import('../lib/ruleEngine.js').MatchInstance | null,
     *   consistencySelected?: import('../lib/ruleEngine.js').MatchInstance | null,
     *   spellingCheckDone?: boolean,
     *   consistencyCheckDone?: boolean,
     *   activeSource?: 'spelling' | 'consistency',
     *   lastAllCheckRan?: Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null,
     * }} payload
     */
    (payload) => {
      const spelling = payload.spellingResults ?? [];
      const consistency = payload.consistencyResults ?? [];
      setSpellingResults(spelling);
      setConsistencyResults(consistency);
      setSpellingCheckDone(Boolean(payload.spellingCheckDone));
      setConsistencyCheckDone(Boolean(payload.consistencyCheckDone));
      setSpellingSelected(payload.spellingSelected ?? null);
      setConsistencySelected(payload.consistencySelected ?? null);
      setActiveSource(payload.activeSource === 'consistency' ? 'consistency' : 'spelling');
      setResultVisibility(
        pruneResultVisibility(
          normalizeResultVisibilityState(payload.resultVisibility),
          spelling,
          consistency,
        ),
      );
      if (payload.lastAllCheckRan && typeof payload.lastAllCheckRan === 'object') {
        setLastAllCheckRan(payload.lastAllCheckRan);
      }
    },
    [],
  );

  const clearAllCheckState = useCallback(() => {
    setSpellingResults([]);
    setConsistencyResults([]);
    setSpellingSelected(null);
    setConsistencySelected(null);
    setActiveSource('spelling');
    setResultVisibility(emptyResultVisibilityState());
    setSpellingCheckDone(false);
    setConsistencyCheckDone(false);
    setLastAllCheckRan(null);
  }, []);

  /** 맞춤법 검사 결과만 비움 */
  const clearSpellingCheckState = useCallback(() => {
    setSpellingResults((groups) => {
      setResultVisibility((prev) => {
        let next = normalizeResultVisibilityState(prev);
        for (const group of groups) {
          next = clearVisibilityForGroup(next, 'spelling', group);
        }
        return next;
      });
      return [];
    });
    setSpellingSelected(null);
    setSpellingCheckDone(false);
    // 「다시 검수」— 지난 자동 검수 범위도 지워야 기준 화면으로 돌아간다(④·⑤만 돌린 뒤 포함).
    setLastAllCheckRan(null);
    setActiveSource((src) => (src === 'spelling' ? 'consistency' : src));
  }, []);

  /** 표기 일관성 검사 결과만 비움 (목차 검사와 분리) */
  const clearConsistencyCheckState = useCallback(() => {
    setConsistencyResults((groups) => {
      setResultVisibility((prev) => {
        let next = normalizeResultVisibilityState(prev);
        for (const group of groups) {
          next = clearVisibilityForGroup(next, 'consistency', group);
        }
        return next;
      });
      return [];
    });
    setConsistencySelected(null);
    setConsistencyCheckDone(false);
    setActiveSource((src) => (src === 'consistency' ? 'spelling' : src));
  }, []);

  const runCheckScope = useCallback(
    async (scope, options = {}) => {
      if (!pageTexts.length) {
        alert('먼저 PDF를 업로드하세요.');
        return;
      }
      if (!options.skipAfterAlert) {
        clearMorphConnectionFailure();
      }

      const skipQuota =
        Boolean(options.skipQuota) ||
        isSameManuscriptRecheckFree(paidManuscriptKey, pageTexts);
      const skipConfirm = Boolean(options.skipConfirm) || skipQuota;
      const skipAfterAlert = Boolean(options.skipAfterAlert);
      const manageProcessing = options.manageProcessing !== false;
      const skipPageJump = Boolean(options.skipPageJump);
      const skipAfterCheck = Boolean(options.skipAfterCheck);

      const restartWithBareunIfNeeded = () => {
        if (options.deferMorphRestart || options.morphBareunRestart) {
          return null;
        }
        if (!isMorphEngineRestartNeeded()) return null;
        takeMorphEngineRestart();
        setMorphEngineLock('bareun');
        clearRemoteAnalyzeCache();
        clearKiwiAnalyzeCache();
        return runCheckScope(scope, {
          ...options,
          morphBareunRestart: true,
          skipConfirm: true,
          skipQuota: true,
        });
      };

      /** 경계 ON이면 차감 전에 끊는다. 경계 OFF는 끝 알림만. */
      const abortIfMorphFailed = () => {
        if (!isSpellingKiwiBoundaryEnabled()) return false;
        if (!isMorphConnectionFailed()) return false;
        takeMorphConnectionFailure();
        if (manageProcessing) setIsProcessing(false);
        alert(MORPH_CONNECTION_FAILED_MESSAGE);
        return true;
      };

      const runSpelling = scope === 'spelling';
      const runConsistency = scope === 'consistency';
      const spacingEnabledMap = normalizeSpacingFolderEnabled(
        spacingFolderEnabled,
      );
      const spacingModulesMayRun =
        isSpacingCategoryEnabled() &&
        isAnySpacingFolderEnabled(spacingEnabledMap);

      if (
        runSpelling &&
        spellingActiveRules.length === 0 &&
        !spacingModulesMayRun &&
        !isAnyDictAutoSearchEnabled(builtInEnabled)
      ) {
        alert('맞춤법 검수를 진행할 기준을 등록해주세요');
        return;
      }
      if (runConsistency && consistencyCriteriaActiveRules.length === 0) {
        alert(
          `${LITERAL_FIND_FEATURE_LABEL}·${UNIFY_FEATURE_LABEL}·${AUXILIARY_VERB_FEATURE_LABEL}에서 검사할 항목을 등록·선택하세요.`,
        );
        return;
      }

      const activeTotal = countActiveRules({
        builtInEnabled,
        cautionEnabled,
        resolvedCustomRules,
      });
      if (isOverMaxRules(activeTotal)) {
        alert(maxRulesExceededMessage(activeTotal));
        return;
      }

      if (runSpelling && !skipConfirm) {
        if (
          !(await confirmSpellingCheckBeforeRun(authUid, authEmail, {
            builtInEnabled,
            cautionEnabled,
          }))
        ) {
          return;
        }
      }

      if (runConsistency) {
        if (!skipConfirm) {
          if (
            !(await confirmConsistencyCheckBeforeRun(
              authUid,
              authEmail,
              resolvedCustomRules,
              globalExcludePhrases,
            ))
          ) {
            return;
          }
        }
        markConsistencyCheckStartedForExportGuide();
      }

      if (!skipQuota) {
        if (
          !(await assertBetaDailyQuotaAvailableOrAlert(authUid, {
            authEmail,
            checkTab: scope,
          }))
        ) {
          return;
        }
      }

      if (manageProcessing) {
        setIsProcessing(true);
        setProgress({ current: 0, total: pageTexts.length, phase: 'check' });
      }
      if (!options.morphBareunRestart) {
        await lockMorphEngineForCheck();
      }

      try {
        const reportCheckProgress = (current, total) => {
          setProgress({ current, total, phase: 'check' });
        };

        const allErrors = [];
        /** @type {import('../lib/ruleEngine.js').MatchInstance | null} */
        let first = null;
        /** @type {import('../lib/ruleEngine.js').RuleResultGroup[]} */
        let scopeResults = [];
        const consumeTabQuotaIfNeeded = async () => {
          if (skipQuota) return true;
          return assertBetaDailyCheckOrAlert(authUid, {
            authEmail,
            checkTab: scope,
            onConsumed: onBetaQuotaConsumed,
            skipConsumedAlert: runSpelling || runConsistency,
          });
        };

        if (runSpelling) {
          // 1차 찾기 전에 키위 부트 — 안 되면 runRuleCheckAsync prefetch가 바른으로 채운다.
          await bootKiwiIfNeeded({
            auxMorph: true,
            maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS,
          });
          const { results: grouped, errors } = await runRuleCheckAsync(
            pageTexts,
            spellingActiveRules,
            {
              globalExcludePhrases,
              onProgress: reportCheckProgress,
            },
          );
          if (errors.includes(MORPH_CONNECTION_FAILED_MESSAGE)) {
            markMorphConnectionFailure();
            allErrors.push(
              ...errors.filter((e) => e !== MORPH_CONNECTION_FAILED_MESSAGE),
            );
          } else {
            allErrors.push(...errors);
          }
          if (abortIfMorphFailed()) return { ok: false, abort: 'morph' };
          let merged = grouped;
          if (spacingModulesMayRun) {
            if (spacingEnabledMap.nonAeoAux) {
              // 비아/어+보조 findHits는 동기 — 사전 추출본·Kiwi 형태소를 먼저 채운다(본조와 같은 판정).
              await prepareNonAeoAuxSpacing(pageTexts, {
                bootKiwi: () =>
                  bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS }),
              });
            }
            // 관형사형+의존명사(findHits 동기) — 데 표국 게이트 + Kiwi ETM→NNB.
            if (spacingEnabledMap.dependentRieulKka) {
              await Promise.all([
                ensureDeHeadwordsLoaded(),
                bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS }),
              ]);
            }
            // 명사+위치 명사·무렵/녘/때문/동안 표제어 게이트.
            // 색인이 없으면 해당 묶음은 내지 않는다.
            if (
              spacingEnabledMap.unlistedNounNoun ||
              spacingEnabledMap.dependentRieulKka ||
              spacingEnabledMap.josaAttach
            ) {
              await ensureStdictPosIndexLoaded();
            }
            await prepareSpacingFolderMorphCache(
              pageTexts,
              spacingEnabledMap,
            ).catch(() => 0);
            const spacingGroups = mergeSpacingFolderIntoSpellingResults(
              pageTexts,
              grouped,
              spacingEnabledMap,
            );
            if (spacingGroups.length) {
              merged = [
                ...dropCautionOwnedByKeptJosaAttach(
                  dropCautionOwnedByKeptAdnominalDaero(grouped, spacingGroups),
                  spacingGroups,
                ),
                ...spacingGroups,
              ];
            }
          }
          const dictNounOn = builtInEnabled[DICT_AUTO_SEARCH_NOUN_ID] === true;
          const dictPronounOn = builtInEnabled[DICT_AUTO_SEARCH_PRONOUN_ID] === true;
          const dictSplitOn = isCautionToggleOn(
            cautionEnabled,
            DICT_AUTO_SEARCH_SPLIT_ID,
          );
          if (dictNounOn || dictPronounOn || dictSplitOn) {
            await ensureStdictPosIndexLoaded();
            const morph = dictNounOn || dictSplitOn
              ? await prepareDictAutoSearchMorph(pageTexts, merged, {
                  spelling: dictNounOn,
                  split: dictSplitOn,
                })
              : null;
            const autoGroups = buildDictAutoSearchGroups(
              pageTexts,
              merged,
              { noun: dictNounOn, pronoun: dictPronounOn, meaningSplit: dictSplitOn },
              morph ? { analyze: morph.analyze } : {},
            );
            if (autoGroups.length) {
              merged = [...merged, ...autoGroups];
            }
          }
          const unlistedCompoundOn = isCautionToggleOn(
            cautionEnabled,
            UNLISTED_COMPOUND_NOUN_CAUTION_ID,
          );
          if (unlistedCompoundOn) {
            await ensureStdictPosIndexLoaded();
            await bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS });
            const compoundGroups = buildUnlistedCompoundNounCautionGroups(pageTexts);
            if (compoundGroups.length) {
              merged = [...merged, ...compoundGroups];
            }
          }
          merged = await enrichCautionYaldaGaneMorph(merged, pageTexts);
          merged = await enrichCautionDoeDwaeMorph(merged, pageTexts);
          merged = await enrichCautionKiwiMorph(merged, pageTexts);
          merged = await enrichSpellingDaboInsideCompoundKeep(merged, pageTexts);
          merged = pruneSpellingHitsOnNonBodyLines(merged, pageTexts);
          merged = pruneSpellingHitsCutMidEojeol(merged, pageTexts);
          merged = await mergePageBoundaryJoinsIntoSpellingResults(
            pageTexts,
            merged,
            spellingActiveRules,
            { globalExcludePhrases },
          );
          // ③·쪽 이음 등 개별 fill 뒤 — 일부만 채워진 실패를 여기서 막는다.
          const spellingRestart = restartWithBareunIfNeeded();
          if (spellingRestart) return spellingRestart;
          if (abortIfMorphFailed()) return { ok: false, abort: 'morph' };
          scopeResults = sortSpellingResultsForDisplay(merged, pageTexts).slice();
          if (!(await consumeTabQuotaIfNeeded())) {
            return { ok: false };
          }
          flushSync(() => {
            setSpellingResults(scopeResults);
            setSpellingCheckDone(true);
            const inst = scopeResults[0]?.instances[0] ?? null;
            if (inst) {
              first = inst;
              setSpellingSelected(inst);
            } else {
              setSpellingSelected(null);
            }
          });
        }

        if (runConsistency) {
          // 자동 검수 ④는 본보조 규칙만 돌리고, 직접 작업 결과는 그대로 둔다.
          const auxiliaryOnly = Boolean(options.auxiliaryOnly);
          const consistencyRules = auxiliaryOnly
            ? consistencyCriteriaActiveRules.filter(isAuxiliaryVerbGroup)
            : consistencyCriteriaActiveRules;
          await bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS });
          // ① 47항과 ④ 겹침 제거용 — 맞춤법을 안 돌린 경우에도 사전·형태소를 채운다.
          await prepareNonAeoAuxSpacing(pageTexts, {
            bootKiwi: () =>
              bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS }),
          });
          const { results: grouped, errors } = await runRuleCheckAsync(
            pageTexts,
            consistencyRules,
            {
              globalExcludePhrases,
              onProgress: reportCheckProgress,
            },
          );
          if (errors.includes(MORPH_CONNECTION_FAILED_MESSAGE)) {
            markMorphConnectionFailure();
            allErrors.push(
              ...errors.filter((e) => e !== MORPH_CONNECTION_FAILED_MESSAGE),
            );
          } else {
            allErrors.push(...errors);
          }
          if (abortIfMorphFailed()) return { ok: false, abort: 'morph' };
          const withZeroRows = finalizeConsistencyCheckResults(
            await recheckAuxiliaryLinebreakJoins(
              pruneAuxiliaryOverlappingNonAeoSpacing(
                pruneSpellingHitsOnNonBodyLines(
                  await enrichAuxiliaryDictSolid(
                    await enrichAuxiliaryNonAeoSpace(
                      await enrichAuxiliaryGluedFromSpaced(
                        finalizeConsistencyCheckResults(
                          grouped,
                          consistencyRules,
                        ),
                        pageTexts,
                        {
                          rules: consistencyRules,
                          globalExcludePhrases,
                        },
                      ),
                      pageTexts,
                      {
                        rules: resolvedCustomRules,
                        globalExcludePhrases,
                      },
                    ),
                    { pageTexts },
                  ),
                  pageTexts,
                ),
                pageTexts,
              ),
              pageTexts,
            ),
            consistencyRules,
          );
          const consistencyRestart = restartWithBareunIfNeeded();
          if (consistencyRestart) return consistencyRestart;
          if (abortIfMorphFailed()) return { ok: false, abort: 'morph' };
          scopeResults = withZeroRows.slice();
          if (!(await consumeTabQuotaIfNeeded())) {
            return { ok: false };
          }
          flushSync(() => {
            setConsistencyResults((prev) =>
              auxiliaryOnly
                ? mergeKeptAuxiliaryGroups(
                    prev,
                    scopeResults,
                    Boolean(
                      options.deferMorphRestart || options.morphBareunRestart,
                    ),
                  )
                : scopeResults,
            );
            setConsistencyCheckDone(true);
            const inst =
              withZeroRows.find((g) => g.instances.length > 0)?.instances[0] ??
              null;
            if (inst) {
              first = inst;
              setConsistencySelected(inst);
            } else {
              setConsistencySelected(null);
            }
          });
        }

        setResultVisibility((prev) => {
          let next = normalizeResultVisibilityState(prev);
          if (runSpelling) next = clearVisibilityForSource(next, 'spelling');
          if (runConsistency) next = clearVisibilityForSource(next, 'consistency');
          return next;
        });

        // 검수 로딩(lockMorphEngineForCheck)에서 키위를 받는다. 끝 팝업은 내지 않는다.
        if (!skipAfterAlert) takeMorphConnectionFailure();
        if (allErrors.length) {
          alert(allErrors.join('\n'));
        }

        if (first) {
          setActiveSource(scope);
        }
        const findingCount = scopeResults.reduce(
          (n, g) => n + g.instances.length,
          0,
        );
        try {
          await trackCheckRun(
            {
              scope,
              findingCount,
              activeRuleCount: activeTotal,
            },
            { uid: authUid, email: authEmail },
          );
        } catch {
          /* PostHog 실패는 검수를 끊지 않는다 */
        }
        try {
          trackResultViewed({ scope, findingCount });
        } catch {
          /* 분석 실패 무시 */
        }
        if (!skipPageJump) {
          setCurrentPage(1);
        }
        if (manageProcessing) {
          setIsProcessing(false);
          setProgress(null);
        }
        if (!skipAfterAlert && runSpelling) {
          const cautionCriteriaCount = countSpacingReviewActiveRules({
            cautionEnabled,
          });
          const builtinCriteriaCount = countBuiltInActiveRules({
            builtInEnabled,
          });
          await alertSpellingCheckAfterRun(scopeResults, findingCount, {
            cautionSelected: cautionCriteriaCount > 0,
            builtinSelected: builtinCriteriaCount > 0,
            loanwordSelected:
              countLoanwordActiveRules({ builtInEnabled }) > 0,
          }, { uid: authUid, email: authEmail });
        }
        if (!skipAfterAlert && runConsistency) {
          const consistencyCriteria = countConsistencyCheckActiveRules(
            customRules,
            globalExcludePhrases,
          );
          await alertConsistencyCheckAfterRun(
            scopeResults,
            findingCount,
            customRules,
            {
              literalSelected: consistencyCriteria.literalActive > 0,
              unifySelected: consistencyCriteria.unifyActive > 0,
              commonStringSelected: consistencyCriteria.commonStringActive > 0,
              auxiliarySelected: consistencyCriteria.auxiliaryActive > 0,
            },
            { uid: authUid, email: authEmail, tab: 'consistency' },
          );
        }
        if (!skipAfterCheck) {
          setLastCompletedCheckScope(scope);
          setWorkHistoryCommitGen((n) => n + 1);
          await afterCheckRef.current?.();
        }
        return { ok: true, scopeResults, findingCount };
      } catch (err) {
        console.warn('[runCheckScope]', err);
        // 전체 검수는 단계 알림을 미룬다. ④ 예외 뒤에도 ⑤가 이어져야 한다.
        if (!skipAfterAlert) {
          alert(CHECK_RUNTIME_ERROR_MESSAGE);
        }
        return { ok: false, abort: 'error' };
      } finally {
        if (manageProcessing) {
          setIsProcessing(false);
          setProgress(null);
        }
      }
    },
    [
      pageTexts,
      paidManuscriptKey,
      builtInEnabled,
      cautionEnabled,
      spacingFolderEnabled,
      customRules,
      spellingActiveRules,
      consistencyActiveRules,
      consistencyCriteriaActiveRules,
      globalExcludePhrases,
      resolvedCustomRules,
      resultVisibility,
      setCurrentPage,
      setIsProcessing,
      setProgress,
      afterCheckRef,
      authUid,
      authEmail,
      onBetaQuotaConsumed,
    ],
  );

  const runSpellingCheck = useCallback(
    () => runCheckScope('spelling'),
    [runCheckScope],
  );

  const runConsistencyCheck = useCallback(
    () => runCheckScope('consistency'),
    [runCheckScope],
  );

  /** @param {{ includeUnify?: boolean, onCompleted?: (info?: { unify?: unknown, ran?: Record<string, boolean> }) => void }} [opts] includeUnify=false면 ⑤ 명사 표기 통일 찾기를 건너뛴다(⑤ 체크 해제). onCompleted는 검수가 실제로 끝났을 때만 부른다. */
  const runAllCheck = useCallback(async (opts = {}) => {
    const unifyMayRun = isUnifyCandidateFindEnabled() && opts.includeUnify !== false;
    if (!pageTexts.length) {
      alert('먼저 PDF를 업로드하세요.');
      return;
    }

    const spacingEnabledMap = normalizeSpacingFolderEnabled(
      spacingFolderEnabled,
    );
    const spacingModulesMayRun =
      isSpacingCategoryEnabled() &&
      isAnySpacingFolderEnabled(spacingEnabledMap);
    // ①~③(맞춤법 규칙·띄어쓰기·사전 자동 검색·외래어·편집자 검토)이 하나라도 켜져 있을 때만 맞춤법 검수를 돈다.
    const spellingMayRun =
      spellingActiveRules.length > 0 ||
      spacingModulesMayRun ||
      isAnyDictAutoSearchEnabled(builtInEnabled);
    const auxiliaryMayRun = hasEnabledAuxiliaryVerbRules(resolvedCustomRules);
    if (!spellingMayRun && !auxiliaryMayRun && !unifyMayRun) {
      alert('검수를 진행할 기준을 선택해 주세요');
      return;
    }

    const activeTotal = countActiveRules({
      builtInEnabled,
      cautionEnabled,
      resolvedCustomRules,
    });
    if (isOverMaxRules(activeTotal)) {
      alert(maxRulesExceededMessage(activeTotal));
      return;
    }

    if (!opts.morphBareunRestart) {
      if (
        !(await confirmSpellingCheckBeforeRun(authUid, authEmail, {
          builtInEnabled,
          cautionEnabled,
        }))
      ) {
        return;
      }
    }

    if (auxiliaryMayRun) {
      markConsistencyCheckStartedForExportGuide();
    }

    if (!opts.morphBareunRestart) {
      if (
        !(await assertBetaDailyQuotaAvailableOrAlert(authUid, {
          authEmail,
          checkTab: 'spelling',
        }))
      ) {
        return;
      }
    }

    const pages = pageTexts.length;
    clearMorphConnectionFailure();
    const timelineSteps = selectedAllCheckSteps({
      spelling:
        countSpellingRuleActiveRules({ builtInEnabled }) > 0 ||
        spacingModulesMayRun,
      loanword: countLoanwordActiveRules({ builtInEnabled }) > 0,
      caution: countSpacingReviewActiveRules({ cautionEnabled }) > 0,
      auxiliary: auxiliaryMayRun,
      unify: unifyMayRun,
    });
    const ranThisCheck = {
      spelling: spellingMayRun,
      loanword: countLoanwordActiveRules({ builtInEnabled }) > 0,
      caution: countSpacingReviewActiveRules({ cautionEnabled }) > 0,
      auxiliary: auxiliaryMayRun,
      unify: unifyMayRun,
    };
    const prevLastAllCheckRan = lastAllCheckRan;
    setLastAllCheckRan({ ...ranThisCheck });
    const estimatedMinutes = estimateAllCheckMinutes(pages, timelineSteps);
    const spellingDisplayCount = timelineSteps.filter((s) =>
      ALL_CHECK_SPELLING_DISPLAY_IDS.includes(s.id),
    ).length;
    const sliceMs =
      spellingDisplayCount > 0
        ? spellingDisplaySliceMs(pages, spellingDisplayCount)
        : 0;
    setAllCheckTimeline({
      estimatedMinutes,
      pageCount: pages,
      steps: timelineSteps,
      statuses: initialAllCheckStatuses(timelineSteps),
      runningIndex: 0,
    });
    setIsProcessing(true);
    setProgress({ current: 0, total: pages, phase: 'check' });
    if (!opts.morphBareunRestart) clearShownAuxiliaryGroups();
    if (!opts.morphBareunRestart) {
      await lockMorphEngineForCheck();
    } else {
      setMorphEngineLock('bareun');
      clearRemoteAnalyzeCache();
      clearKiwiAnalyzeCache();
    }

    let displayLive = true;
    const timers = [];
    /** @type {{ ok?: boolean, abort?: 'morph' | 'error', scopeResults?: import('../lib/ruleEngine.js').RuleResultGroup[], findingCount?: number } | void} */
    let spellingOut;
    /** @type {{ ok?: boolean, abort?: 'morph' | 'error', scopeResults?: import('../lib/ruleEngine.js').RuleResultGroup[], findingCount?: number } | void} */
    let consistencyOut;
    /** @type {{ ok?: boolean, findings?: number } | void} */
    let unifyOut;
    /** @type {import('../lib/ruleEngine.js').RuleResultGroup[]} */
    let spellingGroups = [];
    /** @type {import('../lib/ruleEngine.js').RuleResultGroup[]} */
    let consistencyGroups = [];
    let morphAborted = false;
    let keepPartialResults = false;
    let quotaConsumed = false;
    const consumeAllCheckQuota = async () => {
      if (quotaConsumed) return true;
      if (
        !(await assertBetaDailyCheckOrAlert(authUid, {
          authEmail,
          checkTab: 'spelling',
          onConsumed: onBetaQuotaConsumed,
          skipConsumedAlert: true,
        }))
      ) {
        return false;
      }
      quotaConsumed = true;
      const paidKey = manuscriptCheckKey(pageTexts);
      setPaidManuscriptKey(paidKey);
      rememberAllCheckPaidKey(paidKey);
      return true;
    };
    const abortAllCheckIfMorphFailed = () => {
      if (!isSpellingKiwiBoundaryEnabled()) return false;
      if (!isMorphConnectionFailed()) return false;
      takeMorphConnectionFailure();
      alert(MORPH_CONNECTION_FAILED_MESSAGE);
      morphAborted = true;
      return true;
    };
    try {
      const bumpDisplay = (index) => {
        if (!displayLive) return;
        setAllCheckTimeline((prev) =>
          prev
            ? {
                ...prev,
                runningIndex: index,
                statuses: markTimelineRunning(
                  prev.statuses,
                  index,
                  prev.steps ?? timelineSteps,
                ),
              }
            : prev,
        );
      };
      const spellingIndices = timelineSteps
        .map((s, i) =>
          ALL_CHECK_SPELLING_DISPLAY_IDS.includes(s.id) ? i : -1,
        )
        .filter((i) => i >= 0);
      if (sliceMs > 0) {
        for (let k = 1; k < spellingIndices.length; k += 1) {
          timers.push(
            setTimeout(() => bumpDisplay(spellingIndices[k]), sliceMs * k),
          );
        }
      }

      const innerOptions = {
        skipQuota: true,
        skipConfirm: true,
        skipAfterAlert: true,
        manageProcessing: false,
        skipPageJump: true,
        skipAfterCheck: true,
        deferMorphRestart: true,
        morphBareunRestart: Boolean(opts.morphBareunRestart),
      };

      const goToStep = (index, statuses) => {
        setAllCheckTimeline((prev) =>
          prev
            ? {
                ...prev,
                runningIndex: index,
                statuses,
              }
            : prev,
        );
      };
      const pendingStatuses = () => timelineSteps.map(() => 'pending');
      const indexOfIds = (...ids) =>
        timelineSteps.findIndex((s) => ids.includes(s.id));

      const spellingStarted = performance.now();
      let spellingMs = 0;
      if (spellingMayRun) {
        spellingOut = await runCheckScope('spelling', innerOptions);
        if (isMorphEngineRestartNeeded()) {
          spellingMs = performance.now() - spellingStarted;
        } else if (!spellingOut?.ok) {
          if (spellingOut?.abort === 'error') {
            keepPartialResults = true;
            alert(CHECK_RUNTIME_ERROR_MESSAGE);
          } else {
            morphAborted = true;
          }
          return;
        } else {
          spellingGroups = (spellingOut.scopeResults ?? []).slice();
          if (abortAllCheckIfMorphFailed()) return;
          if (!(await consumeAllCheckQuota())) {
            morphAborted = true;
            return;
          }
          // ①~③ 끝나자마자 건수가 왼쪽 탭에 붙도록 결과를 먼저 올린다(칸은 검수 중 Reveal 유지).
          flushSync(() => {
            setSpellingResults(spellingGroups);
          });
          spellingMs = performance.now() - spellingStarted;
        }
      }
      displayLive = false;
      for (const timer of timers) clearTimeout(timer);

      if (spellingMayRun) {
        const next = indexOfIds('auxiliary', 'unify');
        if (next >= 0) {
          goToStep(
            next,
            markTimelineRunning(pendingStatuses(), next, timelineSteps),
          );
        } else {
          goToStep(
            Math.max(0, timelineSteps.length - 1),
            markUnifyComplete(timelineSteps),
          );
        }
      }

      let consistencyMs = 0;
      if (auxiliaryMayRun && !isMorphEngineRestartNeeded()) {
        const consistencyStarted = performance.now();
        try {
          consistencyOut = await runCheckScope('consistency', {
            ...innerOptions,
            auxiliaryOnly: true,
          });
          if (!consistencyOut?.ok) {
            if (consistencyOut?.abort === 'error') {
              consistencyGroups = [];
              ranThisCheck.auxiliary = false;
              setLastAllCheckRan({ ...ranThisCheck });
            } else {
              morphAborted = true;
              return;
            }
          } else {
            consistencyGroups = (consistencyOut.scopeResults ?? []).slice();
            ranThisCheck.auxiliary = true;
            setLastAllCheckRan({ ...ranThisCheck });
            if (!spellingMayRun) {
              if (abortAllCheckIfMorphFailed()) return;
              if (!(await consumeAllCheckQuota())) {
                morphAborted = true;
                return;
              }
            }
          }
        } catch (err) {
          console.warn('[runAllCheck] ④ 본용언·보조용언', err);
          consistencyGroups = [];
          ranThisCheck.auxiliary = false;
          setLastAllCheckRan({ ...ranThisCheck });
        }
        consistencyMs = performance.now() - consistencyStarted;
        if (!isMorphEngineRestartNeeded()) {
          flushSync(() => {
            setConsistencyResults((prev) =>
              mergeKeptAuxiliaryGroups(prev, consistencyGroups, true),
            );
          });
        }
        const unifyIndex = indexOfIds('unify');
        if (unifyIndex >= 0) {
          goToStep(
            unifyIndex,
            markTimelineRunning(pendingStatuses(), unifyIndex, timelineSteps),
          );
        } else {
          goToStep(
            Math.max(0, timelineSteps.length - 1),
            markUnifyComplete(timelineSteps),
          );
        }
      }

      let unifyMs = 0;
      if (unifyMayRun && !isMorphEngineRestartNeeded()) {
        const unifyStarted = performance.now();
        try {
          unifyOut = await runRegisteredUnifyCandidateFind({
            skipQuota: true,
            skipConfirm: true,
            skipAfterAlert: true,
            skipBusyGuard: true,
            skipPreview: true,
          });
        } catch (err) {
          console.warn('[runAllCheck] ⑤ 명사 표기 통일', err);
        }
        unifyMs = performance.now() - unifyStarted;
        // 예정만 있고 찾기 패널 미등록·실패면 ran.unify를 끄고 빈 ⑤ 0칸을 만들지 않는다.
        ranThisCheck.unify = Boolean(unifyOut?.ok);
        setLastAllCheckRan({ ...ranThisCheck });
        if (unifyOut?.ok && !quotaConsumed) {
          if (abortAllCheckIfMorphFailed()) return;
          if (!(await consumeAllCheckQuota())) {
            morphAborted = true;
            return;
          }
        }
      }

      const morphFailed = takeMorphConnectionFailure();
      if (
        morphFailed &&
        isSpellingKiwiBoundaryEnabled() &&
        !isMorphEngineRestartNeeded()
      ) {
        alert(MORPH_CONNECTION_FAILED_MESSAGE);
        morphAborted = true;
        return;
      }

      goToStep(
        Math.max(0, timelineSteps.length - 1),
        markUnifyComplete(timelineSteps),
      );

      console.info('[runAllCheck] step ms', {
        pages,
        estimatedMinutes,
        '①~③ 맞춤법·외래어·검토': Math.round(spellingMs),
        '④ 본용언·보조용언': Math.round(consistencyMs),
        '⑤ 명사 표기 통일': Math.round(unifyMs),
      });
    } finally {
      displayLive = false;
      for (const timer of timers) clearTimeout(timer);
      setAllCheckTimeline(null);
      setIsProcessing(false);
      setProgress(null);
    }

    if (
      !opts.morphBareunRestart &&
      !morphAborted &&
      !keepPartialResults &&
      takeMorphEngineRestart()
    ) {
      setMorphEngineLock('bareun');
      clearRemoteAnalyzeCache();
      clearKiwiAnalyzeCache();
      return runAllCheck({ ...opts, morphBareunRestart: true });
    }

    if (morphAborted) {
      // 중간에 올린 ①~④ 부분 결과를 거둔다.
      flushSync(() => {
        setSpellingResults([]);
        setSpellingSelected(null);
        setSpellingCheckDone(false);
        setConsistencyResults((prev) =>
          mergeKeptAuxiliaryGroups(prev, [], true),
        );
        setLastAllCheckRan(prevLastAllCheckRan);
      });
      return;
    }
    if (keepPartialResults) {
      // 예외 — 이미 올린 결과는 두고 빈 배열로 덮지 않는다.
      setLastAllCheckRan(prevLastAllCheckRan);
      return;
    }

    flushSync(() => {
      setLastAllCheckRan({ ...ranThisCheck });
      if (spellingMayRun) {
        setSpellingResults(spellingGroups);
        setSpellingCheckDone(true);
      } else {
        // 이번에 뺀 ①~③의 지난 결과는 화면·PDF·엑셀 어디에도 남기지 않는다.
        setSpellingResults([]);
        setSpellingSelected(null);
        setSpellingCheckDone(false);
      }
      // ④는 본보조 묶음만 바꾸고 직접 작업 결과는 남긴다. 뺐으면 지난 본보조만 비운다.
      // 이미 보인 건수는 뒤 단계의 빈 결과로 0이 되지 않는다.
      if (!auxiliaryMayRun) clearShownAuxiliaryGroups();
      setConsistencyResults((prev) =>
        auxiliaryMayRun
          ? mergeKeptAuxiliaryGroups(prev, consistencyGroups, true)
          : prev.filter((g) => !isAuxiliaryVerbGroup(g)),
      );
      if (auxiliaryMayRun) {
        setConsistencyCheckDone(true);
      }
      opts.onCompleted?.({ unify: unifyOut, ran: ranThisCheck });
    });
    // 자동 검수는 돈 묶음을 lastAllCheckRan으로 기록한다(이력·스냅숏이 읽음).
    setLastCompletedCheckScope('all');
    setWorkHistoryCommitGen((n) => n + 1);
    await afterCheckRef.current?.();

    if (spellingMayRun || auxiliaryMayRun || unifyOut?.ok) {
      const summary = buildAllCheckResultSummary({
        spellingGroups,
        consistencyGroups,
        customRules,
        manualGroups: opts.manualGroups ?? [],
        unifyFindings: unifyOut?.ok ? (unifyOut.itemCount ?? 0) : 0,
        includeUnifyChip: Boolean(ranThisCheck.unify),
        unifyClusters: unifyOut?.clusters ?? [],
        unifyRan: Boolean(ranThisCheck.unify && unifyOut?.ok),
        ran: ranThisCheck,
      });
      await alertAllCheckAfterRun(summary, {
        unlockExportGuide: Boolean(consistencyOut?.ok),
        auxiliarySkipped: auxiliaryMayRun && !ranThisCheck.auxiliary,
      });
    }
  }, [
    pageTexts,
    spacingFolderEnabled,
    builtInEnabled,
    cautionEnabled,
    resolvedCustomRules,
    spellingActiveRules,
    consistencyCriteriaActiveRules,
    customRules,
    globalExcludePhrases,
    authUid,
    authEmail,
    onBetaQuotaConsumed,
    runCheckScope,
    lastAllCheckRan,
    setIsProcessing,
    setProgress,
  ]);

  const runConsistencyScopeCheck = useCallback(
    async (subset) => {
      if (!pageTexts.length) {
        alert('먼저 PDF를 업로드하세요.');
        return;
      }

      const rules = filterCustomRulesByConsistencyScope(
        consistencyActiveRules,
        subset,
      );
      // ⑤는 등록 항목이 없어도 외래어 이름 표기 통일 검사를 돌린다.
      if (!rules.length && subset !== 'unify') {
        alert(
          subset === 'auxiliary'
            ? `${AUXILIARY_VERB_FEATURE_LABEL}에서 검사할 항목을 선택하세요.`
            : subset === 'unify'
              ? `${UNIFY_FEATURE_LABEL}에서 검사할 항목을 등록·선택하세요.`
              : `${LITERAL_FIND_FEATURE_LABEL}에서 검사할 항목을 등록·선택하세요.`,
        );
        return;
      }

      if (subset === 'unify') {
        if (
          !(await confirmConsistencyUnifyCheckBeforeRun(
            authUid,
            authEmail,
            resolvedCustomRules,
          ))
        ) {
          return;
        }
        markConsistencyCheckStartedForExportGuide();
      }

      const activeTotal = countActiveRules({
        builtInEnabled,
        cautionEnabled,
        resolvedCustomRules,
      });
      if (isOverMaxRules(activeTotal)) {
        alert(maxRulesExceededMessage(activeTotal));
        return;
      }

      if (subset !== 'literal-slot') {
        if (
          !(await assertBetaDailyQuotaAvailableOrAlert(authUid, {
            authEmail,
            checkTab: subset === 'unify' ? 'unify' : 'consistency',
          }))
        ) {
          return;
        }
      }

      setIsProcessing(true);
      setProgress({ current: 0, total: pageTexts.length, phase: 'check' });
      clearMorphConnectionFailure();
      await lockMorphEngineForCheck();

      const abortIfMorphFailed = () => {
        if (!isSpellingKiwiBoundaryEnabled()) return false;
        if (!isMorphConnectionFailed()) return false;
        takeMorphConnectionFailure();
        setIsProcessing(false);
        alert(MORPH_CONNECTION_FAILED_MESSAGE);
        return true;
      };

      try {
        await bootKiwiIfNeeded({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS });
        const { results: grouped, errors } = rules.length
          ? await runRuleCheckAsync(pageTexts, rules, {
              globalExcludePhrases,
              onProgress: (current, total) => {
                setProgress({ current, total, phase: 'check' });
              },
            })
          : { results: [], errors: [] };
        if (subset === 'unify') {
          const { runLoanNameVariantUnifyInApp } = await import(
            '../lib/loanNameVariant/runInApp.js'
          );
          grouped.push(
            ...(await runLoanNameVariantUnifyInApp(pageTexts, {
              globalExcludePhrases,
            })),
          );
        }
        if (errors.includes(MORPH_CONNECTION_FAILED_MESSAGE)) {
          markMorphConnectionFailure();
        }
        if (abortIfMorphFailed()) return;
        const scopeErrors = errors.filter(
          (e) => e !== MORPH_CONNECTION_FAILED_MESSAGE,
        );

        const withZeroRows = finalizeConsistencyCheckResults(grouped, rules);
        const prevResults = consistencyResultsRef.current;
        const literalTails = new Set(
          filterCustomRulesByConsistencyScope(
            consistencyActiveRules,
            'literal-slot',
          )
            .map((r) => normalizeConsistencyVariant(r.tailWord))
            .filter(Boolean),
        );
        const kept =
          subset === 'unify'
            ? prevResults.filter((g) => {
                // 지난 ⑤ 외래어 이름 표기 통일 묶음은 이번 결과로 바꾼다.
                if (consistencyGroupScope(g) === 'unify') return false;
                if (consistencyGroupScope(g) === 'auxiliary') return true;
                if (g.patternKind === 'phrase-slot-find') return true;
                if (!LITERAL_SLOT_PATTERN_KINDS.includes(g.patternKind ?? '')) {
                  return true;
                }
                const tail = resolveConsistencyGroupTailWord(g);
                return Boolean(tail && literalTails.has(tail));
              })
            : subset === 'literal-slot'
              ? prevResults.filter(
                  (g) =>
                    consistencyGroupScope(g) !== 'literal-slot' ||
                    isConsistencyUnifyResultGroup(resolvedCustomRules, g),
                )
              : prevResults.filter((g) => consistencyGroupScope(g) !== subset);
        const enrichedResults = finalizeConsistencyCheckResults(
          await recheckAuxiliaryLinebreakJoins(
            pruneSpellingHitsOnNonBodyLines(
              await enrichAuxiliaryDictSolid(
                await enrichAuxiliaryNonAeoSpace(
                  await enrichAuxiliaryGluedFromSpaced(
                    finalizeConsistencyCheckResults(
                      [...kept, ...withZeroRows],
                      rules,
                    ),
                    pageTexts,
                    { rules, globalExcludePhrases },
                  ),
                  pageTexts,
                  {
                    rules: resolvedCustomRules,
                    globalExcludePhrases,
                  },
                ),
                { pageTexts },
              ),
              pageTexts,
            ),
            pageTexts,
          ),
          rules,
        );
        if (abortIfMorphFailed()) return;
        if (subset !== 'literal-slot') {
          if (
            !(await assertBetaDailyCheckOrAlert(authUid, {
              authEmail,
              checkTab: subset === 'unify' ? 'unify' : 'consistency',
              onConsumed: onBetaQuotaConsumed,
              skipConsumedAlert: true,
            }))
          ) {
            return;
          }
        }
        setConsistencyResults(enrichedResults);
        setConsistencyCheckDone(true);
        setResultVisibility((prev) => {
          let next = normalizeResultVisibilityState(prev);
          for (const row of withZeroRows) {
            next = clearVisibilityForGroup(next, 'consistency', row);
          }
          return next;
        });

        const inst =
          withZeroRows.find((g) => g.instances.length > 0)?.instances[0] ?? null;
        if (inst) {
          setActiveSource('consistency');
          setConsistencySelected(inst);
        }

        takeMorphConnectionFailure();
        if (scopeErrors.length) {
          alert(scopeErrors.join('\n'));
        }

        const findingCount = withZeroRows.reduce(
          (n, g) => n + g.instances.length,
          0,
        );
        try {
          await trackCheckRun(
            {
              scope:
                subset === 'auxiliary'
                  ? 'consistency-aux'
                  : subset === 'unify'
                    ? 'consistency-unify'
                    : 'consistency-literal',
              findingCount,
              activeRuleCount: rules.length,
            },
            { uid: authUid, email: authEmail },
          );
        } catch {
          /* PostHog 실패는 검수를 끊지 않는다 */
        }
        try {
          trackResultViewed({ scope: 'consistency', findingCount });
        } catch {
          /* 분석 실패 무시 */
        }

        if (subset === 'unify') {
          await alertConsistencyCheckAfterRun(
            withZeroRows,
            findingCount,
            resolvedCustomRules,
            {
              literalSelected: false,
              unifySelected: true,
              commonStringSelected: false,
              auxiliarySelected: false,
            },
            { uid: authUid, email: authEmail, tab: 'consistency' },
          );
        }

        setCurrentPage(inst?.pageNum ?? 1);
        setIsProcessing(false);
        setProgress(null);
        setLastCompletedCheckScope('consistency');
        setWorkHistoryCommitGen((n) => n + 1);
        await afterCheckRef.current?.();
      } catch (err) {
        console.warn('[runConsistencyScopeCheck]', err);
        alert(CHECK_RUNTIME_ERROR_MESSAGE);
      } finally {
        setIsProcessing(false);
        setProgress(null);
      }
    },
    [
      pageTexts,
      builtInEnabled,
      cautionEnabled,
      resolvedCustomRules,
      consistencyActiveRules,
      globalExcludePhrases,
      setCurrentPage,
      setIsProcessing,
      setProgress,
      afterCheckRef,
      authUid,
      authEmail,
      onBetaQuotaConsumed,
    ],
  );

  const runConsistencyLiteralCheck = useCallback(
    () => runConsistencyScopeCheck('literal-slot'),
    [runConsistencyScopeCheck],
  );

  const runConsistencyAuxiliaryCheck = useCallback(
    () => runConsistencyScopeCheck('auxiliary'),
    [runConsistencyScopeCheck],
  );

  const runConsistencyUnifyCheck = useCallback(
    () => runConsistencyScopeCheck('unify'),
    [runConsistencyScopeCheck],
  );

  const selectInstance = useCallback(
    (inst, source = activeSource, opts = {}) => {
      setActiveSource(source);
      if (source === 'spelling') {
        setSpellingSelected(inst);
        setCurrentPage(inst.pageNum);
        return;
      }
      setConsistencySelected(inst);
      // 표기 통일 등 — 선택(포커스)과 쪽 이동(캔버스)을 틱 분리
      if (opts?.deferPage) {
        const pageNum = inst.pageNum;
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setCurrentPage(pageNum));
          });
        } else {
          setTimeout(() => setCurrentPage(pageNum), 0);
        }
        return;
      }
      setCurrentPage(inst.pageNum);
    },
    [activeSource, setCurrentPage],
  );

  const goToPage = useCallback(
    (pageNum) => {
      setCurrentPage(pageNum);
      if (!selectedInstance) return;

      const group = findActiveGroup(activeResults, selectedInstance);
      // 표기 통일 미리보기 등은 activeResults 밖 — 그룹을 못 찾아도 선택을 지우지 않음
      if (!group) return;
      const onPage = group.instances.filter((i) => i.pageNum === pageNum) ?? [];
      const next = onPage[0] ?? null;
      if (!next) return;
      if (activeSource === 'spelling') {
        setSpellingSelected(next);
      } else {
        setConsistencySelected(next);
      }
    },
    [activeSource, activeResults, selectedInstance, setCurrentPage],
  );

  const selectPageInGroup = useCallback(
    (pageNum, instances, source) => {
      const onPage = instances.find((i) => i.pageNum === pageNum);
      if (onPage) selectInstance(onPage, source);
      else goToPage(pageNum);
    },
    [selectInstance, goToPage],
  );

  const selectGroup = useCallback(
    (group, source) => {
      const onPage = group.instances.filter((i) => i.pageNum === currentPage);
      const inst = onPage[0] ?? group.instances[0] ?? null;
      if (!inst) return;
      selectInstance(inst, source);
    },
    [currentPage, selectInstance],
  );

  const isSameGroupAsSelected = useCallback(
    (group, source) => {
      if (!selectedInstance || activeSource !== source) return false;
      const results =
        source === 'spelling' ? spellingResults : consistencyResults;
      const active = findActiveGroup(results, selectedInstance);
      return active !== null && groupKey(active) === groupKey(group);
    },
    [activeSource, spellingResults, consistencyResults, selectedInstance],
  );

  const toggleResultVisibility = useCallback((source, group) => {
    setResultVisibility((prev) =>
      toggleGroupVisibilityState(normalizeResultVisibilityState(prev), source, group),
    );
  }, []);

  const toggleInstanceVisibility = useCallback((source, group, inst) => {
    setResultVisibility((prev) =>
      toggleInstanceVisibilityState(
        normalizeResultVisibilityState(prev),
        source,
        group,
        inst,
      ),
    );
  }, []);

  const setInstancesVisibility = useCallback(
    (source, group, instances, visible) => {
      setResultVisibility((prev) =>
        setInstancesVisibilityState(
          normalizeResultVisibilityState(prev),
          source,
          group,
          instances,
          visible,
        ),
      );
    },
    [],
  );

  const isGroupVisible = useCallback(
    (source, group) => isResultGroupVisible(resultVisibility, source, group),
    [resultVisibility],
  );

  const checkInstanceVisible = useCallback(
    (source, group, inst) =>
      isInstanceVisible(resultVisibility, source, group, inst),
    [resultVisibility],
  );

  const groupVisibilityMode = useCallback(
    (source, group) => getGroupVisibilityMode(resultVisibility, source, group),
    [resultVisibility],
  );

  const visibleInstanceCount = useCallback(
    (source, group) => countVisibleInstances(resultVisibility, source, group),
    [resultVisibility],
  );

  const spellingActiveGroup = useMemo(
    () => findActiveGroup(spellingResults, spellingSelected),
    [spellingResults, spellingSelected],
  );
  const consistencyActiveGroup = useMemo(
    () => findActiveGroup(consistencyResults, consistencySelected),
    [consistencyResults, consistencySelected],
  );
  const activeGroup =
    activeSource === 'spelling' ? spellingActiveGroup : consistencyActiveGroup;

  const spellingTotalFindings = spellingResults.reduce(
    (n, g) => n + g.instances.length,
    0,
  );
  const consistencyTotalFindings = consistencyResults.reduce(
    (n, g) => n + g.instances.length,
    0,
  );
  const combinedTotalFindings =
    spellingTotalFindings + consistencyTotalFindings;
  const combinedRuleCount =
    spellingResults.length + consistencyResults.length;

  const hasBuiltInActive =
    BUILT_IN_RULES.some((r) => isBuiltInRuleEnabled(builtInEnabled, r)) ||
    isAnyDictAutoSearchEnabled(builtInEnabled) ||
    buildCautionCheckRules(cautionEnabled).length > 0;
  const hasConsistencyRulesActive = consistencyActiveRules.length > 0;

  const countVisibleOnPage = useCallback(
    (page, tab) => {
      let n = 0;
      if (tab === 'spelling') {
        for (const group of spellingResults) {
          for (const inst of group.instances) {
            if (inst.pageNum !== page) continue;
            if (!isInstanceVisible(resultVisibility, 'spelling', group, inst)) {
              continue;
            }
            n += 1;
          }
        }
        return n;
      }
      for (const group of consistencyResults) {
        for (const inst of group.instances) {
          if (inst.pageNum !== page) continue;
          if (!isInstanceVisible(resultVisibility, 'consistency', group, inst)) {
            continue;
          }
          n += 1;
        }
      }
      return n;
    },
    [spellingResults, consistencyResults, resultVisibility],
  );

  const syncSelectionForTab = useCallback(
    (tab) => {
      if (tab === 'spelling') {
        setActiveSource('spelling');
        const inst =
          spellingSelected ?? spellingResults[0]?.instances[0] ?? null;
        setSpellingSelected(inst);
        if (inst) setCurrentPage(inst.pageNum);
        return;
      }
      setActiveSource('consistency');
      if (!consistencyCheckDone) return;
      const inst =
        consistencySelected ?? consistencyResults[0]?.instances[0] ?? null;
      setConsistencySelected(inst);
      if (inst) setCurrentPage(inst.pageNum);
    },
    [
      spellingSelected,
      consistencySelected,
      spellingResults,
      consistencyResults,
      consistencyCheckDone,
      setCurrentPage,
    ],
  );

  const getActiveOnPage = useCallback(
    (page) => {
      if (!activeGroup) return 0;
      return activeGroup.instances.filter(
        (i) =>
          i.pageNum === page &&
          isInstanceVisible(resultVisibility, activeSource, activeGroup, i),
      ).length;
    },
    [activeGroup, activeSource, resultVisibility],
  );

  return {
    spellingResults,
    consistencyResults,
    spellingSelected,
    consistencySelected,
    activeSource,
    activeGroup,
    resultVisibility,
    spellingCheckDone,
    consistencyCheckDone,
    workHistoryCommitGen,
    lastCompletedCheckScope,
    selectedInstance,
    checkDone,
    spellingActiveRules,
    consistencyActiveRules,
    clearAllCheckState,
    restoreFromSession,
    clearSpellingCheckState,
    clearConsistencyCheckState,
    runSpellingCheck,
    runConsistencyCheck,
    runAllCheck,
    allCheckTimeline,
    lastAllCheckRan,
    sameManuscriptRecheckFree,
    runConsistencyLiteralCheck,
    runConsistencyAuxiliaryCheck,
    runConsistencyUnifyCheck,
    selectInstance,
    goToPage,
    selectPageInGroup,
    selectGroup,
    isSameGroupAsSelected,
    toggleResultVisibility,
    toggleInstanceVisibility,
    setInstancesVisibility,
    isGroupVisible,
    isInstanceVisible: checkInstanceVisible,
    groupVisibilityMode,
    visibleInstanceCount,
    spellingActiveGroup,
    consistencyActiveGroup,
    spellingTotalFindings,
    consistencyTotalFindings,
    combinedTotalFindings,
    combinedRuleCount,
    hasBuiltInActive,
    hasConsistencyRulesActive,
    countVisibleOnPage,
    syncSelectionForTab,
    getActiveOnPage,
    builtinFindings: spellingResults
      .filter((g) => g.category === 'spelling')
      .reduce((n, g) => n + g.instances.length, 0),
    spacingFindings: spellingResults
      .filter((g) => g.category === 'caution')
      .reduce((n, g) => n + g.instances.length, 0),
    loanwordFindings: spellingResults
      .filter((g) => g.category === 'loanword')
      .reduce((n, g) => n + g.instances.length, 0),
    spellingFindings: spellingResults.reduce(
      (n, g) => n + g.instances.length,
      0,
    ),
    consistencyFindings: consistencyTotalFindings,
  };
}
