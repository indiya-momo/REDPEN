/**
 * 앱 최상위: screen(welcome/main/room)과 보조 창(?window=mypage|guide|toc-pages) 분기.
 * Firebase auth 부트스트랩·subscribeAuthSession·PostHog syncPostHogIdentity.
 * useRuleSets 로드 후 MainScreen에 props 주입; 로그인 필수인데 uid 없으면 welcome 복귀.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MainScreen from './components/MainScreen.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import MomoRoomScreen from './components/MomoRoomScreen.jsx';
import GuideWindowScreen from './components/GuideWindowScreen.jsx';
import HangulOrthographyScreen from './components/HangulOrthographyScreen.jsx';
import MyPageWindowScreen from './components/MyPageWindowScreen.jsx';
import TocPagesWindowScreen from './toc-body/components/TocPagesWindowScreen.jsx';
import MyPagePrototypeScreen from './mock/mypagePrototype/MyPagePrototypeScreen.jsx';
import WorkHistoryPrototypeScreen from './mock/workHistoryPrototype/WorkHistoryPrototypeScreen.jsx';
import ConsistencyPrototypeScreen from './mock/consistencyPrototype/ConsistencyPrototypeScreen.jsx';
import ResultsAccordionPrototypeScreen from './mock/resultsAccordionPrototype/ResultsAccordionPrototypeScreen.jsx';
import ConsistencyResultsFlatPrototypeScreen from './mock/consistencyResultsFlatPrototype/ConsistencyResultsFlatPrototypeScreen.jsx';
import CommonSlotGroupPrototypeScreen from './mock/commonSlotGroupPrototype/CommonSlotGroupPrototypeScreen.jsx';
import PatternRulePrototypeScreen from './mock/patternRulePrototype/PatternRulePrototypeScreen.jsx';
import {
  defaultCautionEnabled,
} from './lib/cautionRules.js';
import {
  migrateBuiltInEnabled,
} from './lib/builtInRules.js';
import { useRuleSets } from './hooks/useRuleSets.js';
import { useUserProfileSync } from './hooks/useUserProfileSync.js';
import { useBonBojoDevRefresh } from './hooks/useBonBojoDevRefresh.js';
import { ensureDefaultAuxiliaryVerbs } from './lib/defaultAuxiliaryVerbs.js';
import {
  BON_BOJO_RULES_FP,
  bonBojoRulesFingerprint,
  replaceBonBojoRulesData,
} from './lib/bonBojoRules.js';
import {
  completeGoogleRedirectIfNeeded,
  getCurrentUserSession,
  signInWithGoogle,
  signOutUser,
  subscribeAuthSession,
  waitForAuthInitialization,
} from './lib/firebaseAuth.js';
import { isLoginRequiredForChecks } from './lib/checkAuthGate.js';
import { prepareGuestDemoPdf } from './lib/guestDemoPdfPrepared.js';
import {
  beginGuestBrowse,
  clearGuestBrowseConsistencyChips,
  endGuestBrowse,
  guestBrowseAllowsWorkspaceStay,
  isGuestBrowseActive,
  prepareGuestBrowseConsistencyRules,
} from './lib/guestBrowsePolicy.js';
import {
  beginGuestEntry,
  endGuestEntry,
  guestEntryAllowsWorkspaceStay,
  isGuestEntryActive,
  locationRequestsGuestEntry,
  readUtmParams,
  stripEnterFromSearch,
} from './lib/guestEntrySession.js';
import { isOnboardingComplete } from './lib/userProfileStorage.js';
import {
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackGuestBrowseStarted,
  trackGuestEntryStarted,
  waitForAnalyticsReady,
} from './lib/analytics.js';
import { resolveQuotaAuthEmail } from './lib/betaDailyQuota.js';
import {
  consumeSignupBonusLoginNotice,
  peekSignupBonusLoginPending,
} from './lib/signupBonusNotice.js';
import { ensureTrialGranted } from './lib/trialCouponStore.js';
import {
  hasValidFeedbackFormSubmitPending,
  resolveFeedbackThankYouOnLoad,
} from './lib/feedbackFormSubmitReturn.js';
import { WORK_GUIDE_KEYS, workGuideStorageKey } from './lib/workGuideKeys.js';
import {
  consumeReturnToMainWorkspace,
  markReturnToMainWorkspace,
  RETURN_TO_MAIN_STORAGE_KEY,
  shouldReopenMainWorkspace,
} from './lib/returnToWorkspace.js';
import {
  clearTabSessionMarker,
  clearWorkSession,
  isTabSessionActive,
  isWorkResumeAvailable,
  isWorkSessionRestoreEnabled,
} from './lib/sessionStore.js';
import { clearTooltipGuideDismissed } from './lib/tooltipGuideStorage.js';
import { shouldAutoEnterMainFromWelcome } from './lib/welcomeViewport.js';
import AppDialogHost from './components/AppDialogHost.jsx';
import EventRewardLayer from './components/EventRewardLayer.jsx';
import SharePackageScreen from './components/SharePackageScreen.jsx';
import { openMyPageWindow } from './lib/openMyPageWindow.js';

export default function App() {
  const searchParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const auxWindow = searchParams.get('window') ?? '';
  const sharePackageId = (searchParams.get('share') ?? '').trim();
  const [authSession, setAuthSession] = useState(() => getCurrentUserSession());
  const [authReady, setAuthReady] = useState(false);
  const [authBootstrapError, setAuthBootstrapError] = useState('');
  const [roomNoticeFocus, setRoomNoticeFocus] = useState(false);
  const [screen, setScreen] = useState(() => {
    if (
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).get('devPdf')
    ) {
      return 'main';
    }
    // ?enter=1 은 입장하기와 같다. 로그인 uid가 이미 있으면 샘플 없이 일반 경로.
    if (
      locationRequestsGuestEntry(window.location.search) &&
      !getCurrentUserSession()?.uid
    ) {
      beginGuestEntry();
      return 'main';
    }
    // DEV: 저장된 PDF가 있으면 F5 직후 welcome을 건너뛰고 바로 복원
    if (
      isWorkSessionRestoreEnabled() &&
      shouldAutoEnterMainFromWelcome() &&
      (isTabSessionActive() || isWorkResumeAvailable())
    ) {
      return 'main';
    }
    if (shouldReopenMainWorkspace() && shouldAutoEnterMainFromWelcome()) {
      return 'main';
    }
    return 'welcome';
  });
  const [mainWorkTab, setMainWorkTab] = useState('spelling');
  const [feedbackThankYouOpen, setFeedbackThankYouOpen] = useState(false);
  const [eventRewardTick, setEventRewardTick] = useState(0);
  const [rewardNoticeTick, setRewardNoticeTick] = useState(0);
  /** 집 아이콘 등 사용자가 명시적으로 대문으로 돌아온 경우 welcome→main 자동 전환 억제 */
  const welcomeManualReturnRef = useRef(false);

  const applyFeedbackThankYouUi = useCallback((uid) => {
    const id = uid.trim();
    if (!id) return;
    clearTooltipGuideDismissed(
      workGuideStorageKey(id, WORK_GUIDE_KEYS.FEEDBACK_QUOTA_THANK),
    );
    setFeedbackThankYouOpen(true);
    setRewardNoticeTick((tick) => tick + 1);
    if (isLoginRequiredForChecks() && shouldAutoEnterMainFromWelcome()) {
      setScreen('main');
    }
  }, []);

  // Kiwi 플래그(JOSA·BOUNDARY·NOISE) 명시 ON일 때만 boot. 오픈베타 기본은 전부 OFF.
  useEffect(() => {
    void import('./lib/kiwiMorph/bootLocal.js').then((m) =>
      m.bootKiwiIfNeeded({ maxWaitMs: 60_000 }),
    );
  }, []);

  useEffect(() => {
    if (!authReady || auxWindow || !authSession?.uid) return;
    void resolveFeedbackThankYouOnLoad(
      authSession.uid,
      resolveQuotaAuthEmail(authSession),
    ).then((result) => {
      if (!result.handled) return;
      if (!result.granted && !result.showThankYou) return;
      if (result.showThankYou) {
        applyFeedbackThankYouUi(authSession.uid);
        return;
      }
      if (result.showEventReward) {
        setEventRewardTick((tick) => tick + 1);
      }
      if (isLoginRequiredForChecks() && shouldAutoEnterMainFromWelcome()) {
        setScreen('main');
      }
    });
  }, [authReady, auxWindow, authSession, applyFeedbackThankYouUi]);

  const applyReturnToMainWorkspace = useCallback(() => {
    if (!shouldReopenMainWorkspace()) return;
    if (!shouldAutoEnterMainFromWelcome()) return;
    if (isLoginRequiredForChecks() && !authSession?.uid) {
      setScreen('main');
      return;
    }
    consumeReturnToMainWorkspace();
    setScreen('main');
  }, [authSession]);

  useEffect(() => {
    if (!authReady || auxWindow) return;
    applyReturnToMainWorkspace();
  }, [authReady, auxWindow, applyReturnToMainWorkspace]);

  useEffect(() => {
    if (auxWindow || screen !== 'welcome' || authSession?.uid) return;
    void prepareGuestDemoPdf().catch(() => {});
  }, [auxWindow, screen, authSession?.uid]);

  useEffect(() => {
    if (auxWindow) return;
    const onStorage = (event) => {
      if (event.key !== RETURN_TO_MAIN_STORAGE_KEY || event.newValue == null) return;
      applyReturnToMainWorkspace();
    };
    const onFocus = () => {
      if (!shouldReopenMainWorkspace()) return;
      applyReturnToMainWorkspace();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    };
  }, [auxWindow, applyReturnToMainWorkspace]);

  useEffect(() => {
    if (!authReady || auxWindow) return;
    if (screen !== 'main') return;
    if (!isLoginRequiredForChecks()) return;
    if (authSession?.uid) {
      endGuestBrowse();
      endGuestEntry();
      return;
    }
    if (guestBrowseAllowsWorkspaceStay()) return;
    if (guestEntryAllowsWorkspaceStay()) return;
    // F5 직후 Firebase uid가 아직 없으면 여기로 온다.
    // 예전엔 clearWorkSession()까지 해서 저장된 PDF가 날아갔다.
    // 대문으로만 돌리고, PDF는 로그인 후 main 재진입 때 복원한다.
    if (
      isWorkSessionRestoreEnabled() &&
      (isTabSessionActive() || isWorkResumeAvailable())
    ) {
      return;
    }
    // 마이페이지 「검수 화면으로」 직후 uid가 아직 없어도 대문을 거치지 않는다.
    if (shouldReopenMainWorkspace()) return;
    setScreen('welcome');
  }, [authReady, auxWindow, screen, authSession]);

  const syncPostHogIdentity = useCallback((session) => {
    void waitForAnalyticsReady().then(() => {
      if (session?.uid) {
        identifyAnalyticsUser(
          session.uid,
          resolveQuotaAuthEmail(session),
        );
        return;
      }
      resetAnalyticsUser();
    });
  }, []);

  useEffect(() => {
    // 마이페이지 보조 창(?window=mypage)도 Auth 구독 필요.
    // 구독 없으면 초기화 레이스에서 session=null 로 고정되어
    // 「로그인 후 마이페이지…」만 보인다.
    if (auxWindow && auxWindow !== 'mypage') return;
    return subscribeAuthSession((session) => {
      setAuthSession(session);
      if (!auxWindow) syncPostHogIdentity(session);
    });
  }, [auxWindow, syncPostHogIdentity]);

  useEffect(() => {
    if (!authReady || auxWindow) return;
    syncPostHogIdentity(authSession);
  }, [authReady, auxWindow, authSession, syncPostHogIdentity]);

  // 가입 7일 무제한 — 로그인 세션이 확인되면 비어 있는 칸만 채움(재시작 없음)
  useEffect(() => {
    if (!authReady || auxWindow) return;
    const uid = authSession?.uid?.trim();
    if (!uid) return;
    void ensureTrialGranted(uid).catch((err) => {
      if (import.meta.env.DEV) {
        console.warn('[trial] ensureTrialGranted 미처리', err);
      }
    });
  }, [authReady, auxWindow, authSession?.uid]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const { session, error } = await completeGoogleRedirectIfNeeded();
        if (cancelled) return;
        if (session) setAuthSession(session);
        if (error) setAuthBootstrapError(error);

        const initializedSession = await waitForAuthInitialization();
        if (cancelled) return;
        if (initializedSession) setAuthSession(initializedSession);
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const enterLinkHandledRef = useRef(false);
  useEffect(() => {
    if (!authReady || auxWindow || enterLinkHandledRef.current) return;
    if (!locationRequestsGuestEntry(window.location.search)) return;
    enterLinkHandledRef.current = true;
    const utm = readUtmParams(window.location.search);
    const nextSearch = stripEnterFromSearch(window.location.search);
    const next = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', next);
    if (authSession?.uid) return;
    trackGuestEntryStarted({ source: 'link', utm });
    beginGuestEntry();
    setMainWorkTab('spelling');
    setScreen('main');
  }, [authReady, auxWindow, authSession?.uid]);

  useEffect(() => {
    if (screen === 'main') {
      welcomeManualReturnRef.current = false;
    }
  }, [screen]);

  useEffect(() => {
    if (!authReady || auxWindow || screen !== 'welcome') return;
    if (welcomeManualReturnRef.current) return;
    if (!shouldAutoEnterMainFromWelcome()) return;
    // Google 로그인 직후 검수권 안내는 아래 effect에서 처리·진입
    const pending = peekSignupBonusLoginPending();
    if (pending.pendingEnter || pending.pendingNotice) return;
    const uid = authSession?.uid?.trim();
    if (!uid || !isOnboardingComplete(uid)) return;
    setMainWorkTab('spelling');
    setScreen('main');
  }, [authReady, auxWindow, screen, authSession?.uid]);

  // 리다이렉트 로그인 복귀 — welcome을 건너뛰어도 검수권 선물 안내
  useEffect(() => {
    if (!authReady || auxWindow) return;
    const uid = authSession?.uid?.trim();
    if (!uid || !isOnboardingComplete(uid)) return;
    const pending = peekSignupBonusLoginPending();
    if (!pending.pendingEnter && !pending.pendingNotice) return;

    let cancelled = false;
    void (async () => {
      const result = await consumeSignupBonusLoginNotice(uid);
      if (cancelled || !result.handled) return;
      if (!shouldAutoEnterMainFromWelcome()) return;
      setMainWorkTab('spelling');
      setScreen('main');
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, auxWindow, authSession?.uid]);

  const { profileSyncDone } = useUserProfileSync(authSession?.uid ?? '');

  const {
    rulesReady,
    activeSet,
    ruleSets,
    activeSetId,
    updateActiveSet,
    handleSelectRuleSet,
    handleCreateRuleSet,
    handleDuplicateRuleSet,
    handleDeleteRuleSet,
    handleSaveRules,
    handleSaveCriteriaPreset,
    handleDeleteCriteriaPreset,
    touchActiveProjectContext,
    handleBuiltInToggle,
    handleBuiltInSetAll,
    handleCautionToggle,
    handleCautionSetAll,
    handleSpacingFolderToggle,
    handleSpacingFolderSetAll,
    flushPendingRuleSetsSave,
    flushPendingRuleSetsSaveAsync,
  } = useRuleSets(
    authSession?.uid ?? '',
    resolveQuotaAuthEmail(authSession),
    { profileSyncDone },
  );

  const handleSwitchSavedProject = useCallback(
    async (setId) => {
      if (!setId || setId === activeSetId) return;
      await flushPendingRuleSetsSaveAsync();
      handleSelectRuleSet(setId);
      await flushPendingRuleSetsSaveAsync();
      markReturnToMainWorkspace();
      clearTabSessionMarker();
      await clearWorkSession();
      window.location.reload();
    },
    [activeSetId, flushPendingRuleSetsSaveAsync, handleSelectRuleSet],
  );

  const applyBonBojoSheetRefresh = useCallback(
    async (data, remoteFp) => {
      replaceBonBojoRulesData(data);
      const fp = remoteFp ?? bonBojoRulesFingerprint(data);
      const rules = activeSet?.customRules ?? [];
      updateActiveSet({
        customRules: ensureDefaultAuxiliaryVerbs(rules),
        bonBojoRulesFingerprint: fp,
      });
    },
    [activeSet?.customRules, updateActiveSet],
  );

  useBonBojoDevRefresh({
    enabled: import.meta.env.DEV && screen === 'main',
    ready: rulesReady && Boolean(activeSet),
    appliedFingerprint:
      activeSet?.bonBojoRulesFingerprint ?? BON_BOJO_RULES_FP,
    onApply: applyBonBojoSheetRefresh,
  });

  const resolvedCustomRules = useMemo(
    () => ensureDefaultAuxiliaryVerbs(activeSet?.customRules ?? []),
    [activeSet?.customRules],
  );

  useEffect(() => {
    if (screen !== 'main' || !rulesReady || !activeSet) return;
    const prev = activeSet.customRules ?? [];
    const odaPrev = prev.some(
      (r) =>
        r.patternKind === 'auxiliary-verb' &&
        r.bonBojoItemId === 'verb-oda' &&
        r.tailWord === '해 왔',
    );
    if (
      odaPrev &&
      resolvedCustomRules.length === prev.length &&
      resolvedCustomRules.filter((r) => r.patternKind === 'auxiliary-verb')
        .length === prev.filter((r) => r.patternKind === 'auxiliary-verb').length
    ) {
      return;
    }
    updateActiveSet({ customRules: resolvedCustomRules });
  }, [
    screen,
    rulesReady,
    activeSetId,
    resolvedCustomRules,
    updateActiveSet,
    activeSet,
  ]);

  if (sharePackageId) {
    return (
      <>
        <SharePackageScreen
          packageId={sharePackageId}
          authUid={authSession?.uid ?? ''}
          authEmail={authSession?.email ?? ''}
          authReady={authReady}
        />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'mypage-mock') {
    return (
      <>
        <MyPagePrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'consistency-mock') {
    return (
      <>
        <ConsistencyPrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'results-mock') {
    return (
      <>
        <ResultsAccordionPrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'consistency-results-mock') {
    return (
      <>
        <ConsistencyResultsFlatPrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'common-slot-group-mock') {
    return (
      <>
        <CommonSlotGroupPrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'pattern-rule-mock') {
    return (
      <>
        <PatternRulePrototypeScreen />
        <AppDialogHost />
      </>
    );
  }

  if (import.meta.env.DEV && auxWindow === 'work-history-mock') {
    return <WorkHistoryPrototypeScreen />;
  }

  if (auxWindow === 'mypage') {
    return (
      <>
        <MyPageWindowScreen authSession={authSession} authReady={authReady} />
        <EventRewardLayer
          authUid={authSession?.uid}
          checkTick={eventRewardTick}
        />
        <AppDialogHost />
      </>
    );
  }
  if (auxWindow === 'guide') {
    return (
      <>
        <GuideWindowScreen />
        <AppDialogHost />
      </>
    );
  }
  if (auxWindow === 'toc-pages') {
    return <TocPagesWindowScreen />;
  }
  if (auxWindow === 'orthography') {
    return <HangulOrthographyScreen />;
  }

  if (screen === 'room') {
    return (
      <>
        <MomoRoomScreen
          onClose={() => {
            setRoomNoticeFocus(false);
            setScreen('welcome');
          }}
          authUid={authSession?.uid ?? ''}
          authEmail={resolveQuotaAuthEmail(authSession)}
          focusLatestNotice={roomNoticeFocus}
        />
        <AppDialogHost />
      </>
    );
  }

  if (screen === 'welcome') {
    return (
      <>
      <WelcomeScreen
        authSession={authSession}
        authReady={authReady}
        authBootstrapError={authBootstrapError}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
          syncPostHogIdentity(getCurrentUserSession());
        }}
        onLogout={async () => {
          welcomeManualReturnRef.current = false;
          await flushPendingRuleSetsSaveAsync();
          await signOutUser();
        }}
        onStart={() => {
          endGuestBrowse();
          endGuestEntry();
          setMainWorkTab('spelling');
          setScreen('main');
        }}
        onEnter={() => {
          beginGuestEntry();
          trackGuestEntryStarted({ source: 'welcome' });
          setMainWorkTab('spelling');
          setScreen('main');
        }}
        onBrowse={() => {
          beginGuestBrowse();
          trackGuestBrowseStarted();
          setMainWorkTab('spelling');
          updateActiveSet({
            customRules: prepareGuestBrowseConsistencyRules(
              activeSet?.customRules ?? [],
            ),
            globalExcludePhrases: [],
          });
          void (async () => {
            try {
              await prepareGuestDemoPdf();
            } catch {
              /* MainScreen 훅이 다시 연다 */
            }
            try {
              await clearWorkSession();
            } catch {
              /* ignore */
            }
            setScreen('main');
          })();
        }}
        onOpenRoom={(opts) => {
          setRoomNoticeFocus(Boolean(opts?.focusNotice));
          setScreen('room');
        }}
      />
      <AppDialogHost />
      </>
    );
  }

  if (!rulesReady || !activeSet) {
    return (
      <>
      <div className="app-loading" role="status" aria-live="polite">
        <p>규칙 불러오는 중…</p>
      </div>
      <AppDialogHost />
      </>
    );
  }

  // MainScreen dead props: ruleSets·CRUD·onSaveRules 등 9개 — UI 미배선, 제거 금지.
  // 계약 문서: project-docs/app-mainscreen-contract.md
  return (
    <>
    <MainScreen
      ruleSets={ruleSets.map((s) => ({
        id: s.id,
        name: s.name,
        savedAt: s.savedAt,
      }))}
      activeSetId={activeSetId}
      onSelectRuleSet={handleSwitchSavedProject}
      onCreateRuleSet={handleCreateRuleSet}
      onDuplicateRuleSet={handleDuplicateRuleSet}
      onDeleteRuleSet={handleDeleteRuleSet}
      ruleSetSavedAt={activeSet.savedAt}
      builtInEnabled={migrateBuiltInEnabled(
        activeSet.builtInEnabled ?? {},
        activeSet.spellingRulesFingerprint,
      )}
      customRules={resolvedCustomRules}
      consistencyDecisions={activeSet.consistencyDecisions ?? []}
      decisionByUid={authSession?.uid ?? ''}
      globalExcludePhrases={activeSet.globalExcludePhrases ?? []}
      tocBodyText={activeSet.tocBodyText ?? ''}
      tocBodyStartPage={
        activeSet.tocBodyStartPage == null ? '' : String(activeSet.tocBodyStartPage)
      }
      onTocBodyStartPageChange={(tocBodyStartPage) =>
        updateActiveSet({ tocBodyStartPage })
      }
      tocBodyExcludePages={activeSet.tocBodyExcludePages ?? ''}
      tocBodyTotalPages={activeSet.tocBodyTotalPages ?? ''}
      onRuleSetNameChange={(name) => updateActiveSet({ name })}
      cautionEnabled={
        activeSet.cautionEnabled ?? defaultCautionEnabled()
      }
      spacingFolderEnabled={activeSet.spacingFolderEnabled}
      onBuiltInToggle={handleBuiltInToggle}
      onBuiltInSetAll={handleBuiltInSetAll}
      onCautionToggle={handleCautionToggle}
      onCautionSetAll={handleCautionSetAll}
      onSpacingFolderToggle={handleSpacingFolderToggle}
      onSpacingFolderSetAll={handleSpacingFolderSetAll}
      onCustomRulesChange={(customRules, extra) =>
        updateActiveSet({
          customRules: ensureDefaultAuxiliaryVerbs(customRules),
          ...(extra?.consistencyDecisions
            ? { consistencyDecisions: extra.consistencyDecisions }
            : {}),
        })
      }
      onGlobalExcludePhrasesChange={(globalExcludePhrases) =>
        updateActiveSet({ globalExcludePhrases })
      }
      onTocBodyTextChange={(tocBodyText) => updateActiveSet({ tocBodyText })}
      onTocBodyExcludePagesChange={(tocBodyExcludePages) =>
        updateActiveSet({ tocBodyExcludePages })
      }
      onTocBodyTotalPagesChange={(tocBodyTotalPages) =>
        updateActiveSet({ tocBodyTotalPages })
      }
      onSaveRules={handleSaveRules}
      onSaveCriteriaPreset={handleSaveCriteriaPreset}
      onDeleteCriteriaPreset={handleDeleteCriteriaPreset}
      onTouchActiveProjectContext={touchActiveProjectContext}
      savedManualFindings={activeSet.manualFindings}
      onManualFindingsChange={(manualFindings) =>
        updateActiveSet({ manualFindings })
      }
      onOpenWelcome={() => {
        welcomeManualReturnRef.current = true;
        const wasGuest = isGuestBrowseActive();
        const wasEntry = isGuestEntryActive();
        endGuestBrowse();
        endGuestEntry();
        if (wasGuest) {
          updateActiveSet({
            customRules: clearGuestBrowseConsistencyChips(
              activeSet?.customRules ?? [],
            ),
            globalExcludePhrases: [],
          });
        }
        if (!wasEntry) {
          flushPendingRuleSetsSave();
          void clearWorkSession();
        }
        setMainWorkTab('spelling');
        setScreen('welcome');
      }}
      onLogout={async () => {
        welcomeManualReturnRef.current = false;
        const wasEntry = isGuestEntryActive();
        endGuestBrowse();
        endGuestEntry();
        if (!wasEntry) {
          await flushPendingRuleSetsSaveAsync();
          await clearWorkSession();
        }
        await signOutUser();
        setMainWorkTab('spelling');
        setScreen('welcome');
      }}
      onOpenMyPageWindow={(section) => openMyPageWindow(section)}
      onOpenGuideWindow={() => {
        const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
        url.searchParams.set('window', 'guide');
        window.open(url.toString(), '_blank', 'noopener,noreferrer');
      }}
      initialWorkTab={mainWorkTab}
      feedbackThankYouOpen={feedbackThankYouOpen}
      onFeedbackThankYouDismiss={() => setFeedbackThankYouOpen(false)}
      rewardNoticeTick={rewardNoticeTick}
      authReady={authReady}
    />
    <EventRewardLayer
      authUid={authSession?.uid}
      checkTick={eventRewardTick}
    />
    <AppDialogHost />
    </>
  );
}
