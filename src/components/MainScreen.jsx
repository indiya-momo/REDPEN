/**
 * PDF 업로드·탭(맞춤법/일관성)·검수 실행·결과·하이라이트 작업 화면 전체.
 * subscribeAuthSession으로 uid·이메일·한도·인사말 처리 (App과 별도 구독).
 * useRuleCheck/usePdfDocument/useBetaDailyQuota 조합; 마이페이지·피드백은 App 콜백.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FilePlus,
  House,
  Inbox,
  Loader2,
  LogOut,
  MessageSquare,
  Save,
  Trash2,
  UserRound,
} from 'lucide-react';
import PdfViewer from './PdfViewer.jsx';
import PdfSpreadPair from './PdfSpreadPair.jsx';
import ResizableBuiltinSpelling from './ResizableBuiltinSpelling.jsx';
import LoanwordConverter from './LoanwordConverter.jsx';
import ConsistencyPanel from './ConsistencyPanel.jsx';
import UnifyCandidateFindPanel from './consistency/UnifyCandidateFindPanel.jsx';
import AuxiliaryVerbCriteriaSection from './consistency/AuxiliaryVerbCriteriaSection.jsx';
import ResultsCategoryFolder, {
  ResultsCategoryMeta,
  ResultsCategoryWaitingMeta,
} from './ResultsCategoryFolder.jsx';
import PanelSectionRunButton from './PanelSectionRunButton.jsx';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import PdfPreviewBar from './PdfPreviewBar.jsx';
import ManuscriptToolbox from './ManuscriptToolbox.jsx';
import ManualListCard from './ManualListCard.jsx';
import PdfZoomBar from './PdfZoomBar.jsx';
import CheckResultsPanel from './CheckResultsPanel.jsx';
import TooltipGuide from './TooltipGuide.jsx';
import PdfCenterStage from './PdfCenterStage.jsx';
import CheckAllTimeline from './CheckAllTimeline.jsx';
import AllCheckProgressReveal from './AllCheckProgressReveal.jsx';
import CriteriaSaveModal from './CriteriaSaveModal.jsx';
import { showAppAlert, showAppConfirm } from '../lib/appDialog.js';
import { formatProjectDialogLabel } from '../lib/projectDialogLabel.js';
import EditorialSheetGrid from '../toc-body/components/EditorialSheetGrid.jsx';
import TocBodyResultsPanel from '../toc-body/components/TocBodyResultsPanel.jsx';
import TocBodySetupPanel from '../toc-body/components/TocBodySetupPanel.jsx';
import { useTocBodyCheck } from '../toc-body/hooks/useTocBodyCheck.js';
import {
  tocHighlightCoveredByManual,
  useTocBodyHighlights,
} from '../toc-body/hooks/useTocBodyHighlights.js';
import { filePageForPrint } from '../toc-body/lib/editorialSheet.js';
import { openTocPagesInNewWindow } from '../toc-body/lib/openTocPagesWindow.js';
import { parseTocBodyExcludePages } from '../toc-body/lib/tocBodyCheck.js';
import { useUnifyPdfPreview } from '../hooks/useUnifyPdfPreview.js';
import { buildTocBodyResultSections } from '../toc-body/utils/toc-body-result-entries.js';
import { exportCombinedResults } from '../lib/exportResults.js';
import {
  STALE_DEPLOY_REFRESH_MESSAGE,
  isStaleChunkImportError,
  tryLoadDeployChunk,
} from '../lib/staleDeployChunk.js';
import { maybeSavePaidCheckResult } from '../lib/maybeSavePaidCheckResult.js';
import {
  isLoanwordConverterEnabled,
  isSpellingExportEnabled,
  isTocBodyCheckEnabled,
  isUnifyCandidateFindEnabled,
} from '../lib/featureFlags.js';
import { ALL_CHECK_TIMELINE_STEPS } from '../lib/allCheckEstimate.js';
import { usePdfDocument } from '../hooks/usePdfDocument.js';
import { usePdfZoom } from '../hooks/usePdfZoom.js';
import { useRuleCheck } from '../hooks/useRuleCheck.js';
import { useWorkSession } from '../hooks/useWorkSession.js';
import { useGuestBrowseDemoPdf } from '../hooks/useGuestBrowseDemoPdf.js';
import { isOnboardingSamplePdfName } from '../lib/onboardingSamplePdf.js';
import {
  findGuestBrowseDemoSpellingGroup,
  guestBrowseAllowsDemoPdfAutoLoad,
  guestBrowseAllowsLocalDevExtras,
  guestBrowseAutoRunsCriteriaCheck,
  guestBrowseBlocksResultExport,
  guestBrowseHidesGreetingText,
  guestBrowseHidesProjectList,
  guestBrowseHidesProjectSaveUi,
  guestBrowseHidesThumbStrip,
  guestBrowseProjectDisplayName,
  isGuestBrowseActive,
  isGuestBrowseExportGuideReady,
  isGuestBrowseNextGuideReady,
  markGuestBrowseCriteriaClick,
  prepareGuestBrowseConsistencyRules,
  subscribeGuestBrowseExportGuide,
  subscribeGuestBrowseNextGuide,
} from '../lib/guestBrowsePolicy.js';
import {
  GUEST_ENTRY_OWN_FILE_MESSAGE,
  isGuestEntryActive,
} from '../lib/guestEntrySession.js';
import { getWorkGuideMessages } from '../lib/workGuideMessages.js';
import GuideClickHand from './GuideClickHand.jsx';
import { highlightKeptOnTocPage, useHighlights } from '../hooks/useHighlights.js';
import { useManuscriptWorkbench } from '../hooks/useManuscriptWorkbench.js';
import {
  SEARCH_CATEGORY,
  isManuscriptSearchGroup,
} from '../lib/manuscriptWorkbench/types.js';
import { coveredByManualFinding } from '../lib/manuscriptWorkbench/findingsSink.js';
import { instancesMatch } from '../lib/checkResultUtils.js';
import {
  PANEL_LEFT_MAX_WIDTH,
  PANEL_LEFT_MIN_WIDTH,
  useResizablePanelWidth,
} from '../hooks/useResizablePanelWidth.js';
import { usePrintedPageDisplay } from '../hooks/usePrintedPageDisplay.js';
import { useTwoPageView } from '../hooks/useTwoPageView.js';
import {
  naturalBookPrintedPage,
  parsePrintedPageInput,
  systemPageFromFolio,
} from '../lib/printedPageDisplay.js';
import {
  TWO_PAGE_LAYOUT_AUTO,
  TWO_PAGE_LAYOUT_SINGLE,
  TWO_PAGE_LAYOUT_SPREAD,
  formatJumpPageText,
  layoutFromUserPageInput,
  resolveLayoutMode,
} from '../lib/twoPageView.js';
import { trackFeedbackOpened, trackGuestBrowseCompleted } from '../lib/analytics.js';
import { openFeedbackFormForUser } from '../lib/feedbackConfig.js';
import { FEEDBACK_SUBMIT_THANK_BUBBLE_LINES } from '../lib/betaDailyQuota.js';
import {
  getCurrentUserSession,
  subscribeAuthSession,
} from '../lib/firebaseAuth.js';
import { resolveKiwiAnalyzeEndpoint } from '../lib/kiwiMorph/resolveEndpoint.js';
import { pingKiwiAnalyze } from '../lib/kiwiMorph/serverRunner.js';
import { criteriaNameForInput } from '../lib/criteriaName.js';
import { buildProjectContextWorkPatch } from '../lib/projectMeta.js';
import { countUnifyClusterFindings } from '../lib/projectWorkHistory.js';
import { omitCautionGroupsOverlappingUnify } from '../lib/omitUnlistedCautionUnifyOverlap.js';
import { getLocalUserPlan, getUserProfile } from '../lib/userProfileStorage.js';
import { useUserProfileSync } from '../hooks/useUserProfileSync.js';
import { WORK_GUIDE_KEYS } from '../lib/workGuideKeys.js';
import { useGuestBrowseWorkGuide } from '../hooks/useGuestBrowseWorkGuide.js';
import { useBetaDailyQuota } from '../hooks/useBetaDailyQuota.js';
import { isDecemberPromoActive } from '../lib/trialCoupon.js';
import {
  readLocalTrialState,
  subscribeTrialStateChange,
} from '../lib/trialCouponLocal.js';
import { useRewardNotice } from '../hooks/useRewardNotice.js';
import { daysSinceJoin, syncProfileBadges } from '../lib/badgeGrants.js';
import { isCheckAuthBlocked } from '../lib/checkAuthGate.js';
import {
  resolveQuotaAuthEmail,
  assertBetaDailyExportAvailableOrAlert,
  assertBetaDailyExportOrAlert,
  assertReplaceListAllowedOrAlert,
  chooseProofreadExportFormat,
} from '../lib/betaDailyQuota.js';
import {
  countActiveRules,
  countLoanwordActiveRules,
  countSpacingReviewActiveRules,
  countSpellingRuleActiveRules,
  isOverMaxRules,
  maxRulesExceededMessage,
} from '../lib/activeRuleCount.js';
import { partitionConsistencyResultEntries } from '../lib/checkResultsAccordion.js';
import { isAuxiliaryResultGroup } from '../lib/auxiliaryVerbPairUnify.js';
import { countConsistencyCheckActiveRules, countConsistencyFindingsByType, countConsistencyGroupsWithFindings } from '../lib/consistencyCheckConfirm.js';
import { countSpellingFindingsByCategory, countSpellingGroupsWithFindings } from '../lib/spellingCheckConfirm.js';
import { formatRuleSetSavedDate } from '../lib/ruleSetsStorage.js';
import {
  buildTabEntries,
  clampPageNumber,
  countTabTotalFindings,
  CHECK_BUSY_ELLIPSIS,
  getCenterRunLabel,
  getSpellingTabLayoutClassName,
  isSpellingResultsSlotOpen,
  isTabCheckDone,
  isUnifyAllCheckResultOpen,
  lastAllCheckRanAny,
  persistThumbStripOpenPreference,
  readThumbStripOpenPreference,
  shouldShowPdfViewer,
} from '../utils/main-screen-helpers.js';
import {
  buildProofreadExportFilename,
  proofreadExportLabelForKind,
} from '../lib/proofreadExportFilename.js';

/** 1번 — 기준 검수 버튼 바로 아래 (좌측 패널 안에 보이도록) */
/** 1 — 원고 툴바(직접 편집 관련) 아래 · 탭을 덮지 않음 */
const WORK_GUIDE_1_ALIGN = {
  selector: '[data-work-guide="manuscript-toolbox"]',
  leftFromTargetLeft: 0,
  topFromTargetBottom: 12,
};

/** 2 — 사이드·원고 사이(원고창 왼쪽) · 손은 기준 검수 */
const WORK_GUIDE_2_ALIGN = {
  selector: '.panel-right',
  leftFromTargetLeft: 20,
  topFromTargetTop: 200,
};

/** 회원 1 — 기준 검수 버튼 근처 */
const WORK_GUIDE_MEMBER_1_ALIGN = {
  selector: '[data-work-guide-criteria-run]',
  leftFromTargetLeft: 0,
  topFromTargetBottom: 10,
};

/** 4 — 결과 목록 ⑤ 표기 통일 칸 오른쪽 */
const WORK_GUIDE_4_ALIGN = {
  selector: '#all-check-unify-find',
  leftFromTargetLeft: 12,
  topFromTargetTop: 0,
  fixedTransform: 'translate(100%, 0)',
};

/** 5 — 직접 편집 탭·원고 툴바 근처(탭을 덮·밀지 않음) */
const WORK_GUIDE_5_ALIGN = {
  selector: '[data-work-guide="direct-edit-tab"]',
  leftFromTargetLeft: 0,
  topFromTargetBottom: 14,
};

/** 6 — 검수 결과 다운로드 버튼 아래 */
const WORK_GUIDE_6_ALIGN = {
  selector: '[data-work-guide="spelling-export"]',
  leftFromTargetLeft: 0,
  topFromTargetBottom: 10,
};

/** 회원 다운로드 — 검수 결과 다운로드(표기 통일 탭) */
const WORK_GUIDE_EXPORT_ALIGN = {
  selector: '[data-work-guide="consistency-export"]',
  leftFromTargetLeft: 0,
  topFromTargetBottom: 10,
};

/** 7 — 원고창 우상단(뷰포트 쪽, 잘림 방지) */
const WORK_GUIDE_7_ALIGN = {
  selector: '.panel-right',
  leftFromTargetRight: -16,
  topFromTargetTop: 52,
  fixedTransform: 'translate(-100%, 0)',
};

/** 회원 종료 — 로그아웃 버튼 아래 */
const WORK_GUIDE_MEMBER_EXIT_ALIGN = {
  selector: '.work-guide-anchor--logout',
  leftFromTargetLeft: 100,
  topFromTargetBottom: 8,
  fixedTransform: 'translate(-100%, 0)',
};

/** 회원 5 — 가로 4번, 세로 본용언+보조용언 박스 상단 */
const WORK_GUIDE_5_ALIGN_CHAIN = [
  {
    alignSplit: {
      horizontal: {
        selector: '[data-work-guide-bubble="4"]',
        leftFromTargetLeft: 0,
      },
      vertical: {
        selector: '[data-work-guide-step="auxiliary-box"]',
        topFromTargetTop: 0,
      },
    },
  },
  {
    alignSplit: {
      horizontal: {
        selector: '.pdf-work-pane__greeting',
        leftFromTargetLeft: 0,
      },
      vertical: {
        selector: '[data-work-guide-step="auxiliary-box"]',
        topFromTargetTop: 0,
      },
    },
  },
];

/** 회원 통일형 📌 */
const WORK_GUIDE_UNIFY_PIN_MEMBER_ALIGN = {
  selector: '.work-guide-anchor--greeting',
  leftFromTargetLeft: 0,
  topFromTargetTop: 220,
};

/** 회원 핀 가이드 대상 — 통일형 */
const GUEST_BROWSE_UNIFY_PIN_TAIL = '붉은 잉크';

/** 3 — 결과창·원고창 사이(하이라이트·목록을 덮지 않게) */
const WORK_GUIDE_3_ALIGN_CHAIN = [
  {
    alignSplit: {
      horizontal: {
        selector: '.pdf-work-pane__greeting',
        leftFromTargetLeft: 0,
      },
      vertical: {
        selector: '.work-guide-anchor--greeting',
        topFromTargetTop: 160,
      },
    },
  },
  {
    alignSplit: {
      horizontal: {
        selector: '.pdf-work-pane__greeting',
        leftFromTargetLeft: 0,
      },
      vertical: {
        selector: '[data-work-guide="manuscript-toolbox"]',
        topFromTargetBottom: 24,
      },
    },
  },
];

/**
 * 검수 메인 화면 (좌측 규칙·결과 / 우측 PDF).
 *
 * ## App ↔ MainScreen 계약 — dead props (9개)
 * 아래 props는 destructure만 하고 본문에서 사용하지 않는다.
 * 규칙 세트 UI가 “준비 중”이므로 의도적 미배선이며, 안정화 기간 제거 금지.
 * 상세: project-docs/app-mainscreen-contract.md
 *
 * | Dead prop | App 공급 |
 * |-----------|----------|
 * | ruleSets, activeSetId | useRuleSets 상태 |
 * | onSelectRuleSet, onCreateRuleSet, onDuplicateRuleSet, onDeleteRuleSet | useRuleSets CRUD |
 * | ruleSetSavedAt, onRuleSetNameChange, onSaveRules | 저장·이름 (UI 미연결) |
 *
 * **실제 persist:** builtInEnabled / cautionEnabled / customRules / globalExcludePhrases
 * 변경은 App의 updateActiveSet → autosave 경로 (onSaveRules 불필요).
 *
 * @param {{
 *   ruleSets: { id: string, name: string, savedAt?: string }[],
 *   activeSetId: string,
 *   onSelectRuleSet: (id: string) => void,
 *   onCreateRuleSet: () => void,
 *   onDuplicateRuleSet: () => void,
 *   onDeleteRuleSet: () => void,
 *   ruleSetSavedAt?: string,
 *   builtInEnabled: Record<string, boolean>,
 *   customRules: import('../lib/ruleTypes.js').Rule[],
 *   globalExcludePhrases: string[],
 *   tocBodyText?: string,
 *   onTocBodyTextChange?: (text: string) => void,
 *   tocBodyStartPage?: string,
 *   onTocBodyStartPageChange?: (value: string) => void,
 *   tocBodyExcludePages?: string,
 *   onTocBodyExcludePagesChange?: (value: string) => void,
 *   tocBodyTotalPages?: string,
 *   onTocBodyTotalPagesChange?: (value: string) => void,
 *   onRuleSetNameChange: (name: string) => void,
 *   onBuiltInToggle: (find: string) => void,
 *   onBuiltInSetAll: (enabled: boolean) => void,
 *   cautionEnabled: Record<string, boolean>,
 *   onCautionToggle: (id: string) => void,
 *   onCautionSetAll: (enabled: boolean) => void,
 *   spacingFolderEnabled?: Record<string, boolean>,
 *   onSpacingFolderToggle?: (bundleId: string) => void,
 *   onSpacingFolderSetAll?: (enabled: boolean) => void,
 *   onCustomRulesChange: (
 *     rules: import('../lib/ruleTypes.js').Rule[],
 *     extra?: { consistencyDecisions?: import('../lib/consistencyDecisions.js').ConsistencyDecision[] },
 *   ) => void,
 *   consistencyDecisions?: import('../lib/consistencyDecisions.js').ConsistencyDecision[],
 *   decisionByUid?: string,
 *   onGlobalExcludePhrasesChange: (phrases: string[]) => void,
 *   onSaveRules: () => void,
 *   onSaveCriteriaPreset: (
 *     name: string,
 *     options?: { projectContextSnapshot?: import('../lib/projectMeta.js').ProjectContext },
 *   ) => false | Promise<false | string>,
 *   onDeleteCriteriaPreset: (setId: string) => boolean | Promise<boolean>,
 *   onTouchActiveProjectContext?: (
 *     patch: Partial<import('../lib/projectMeta.js').ProjectContext>,
 *   ) => void,
 *   authReady?: boolean,
 *   onOpenWelcome: () => void,
 *   onLogout: () => void | Promise<void>,
 *   onOpenMyPageWindow: (section?: string) => void,
 *   onOpenGuideWindow: () => void,
 *   initialWorkTab?: 'spelling' | 'consistency',
 *   feedbackThankYouOpen?: boolean,
 *   onFeedbackThankYouDismiss?: () => void,
 *   rewardNoticeTick?: number,
 * }} props
 */
export default function MainScreen({
  ruleSets,
  activeSetId,
  onSelectRuleSet,
  onCreateRuleSet,
  onDuplicateRuleSet,
  onDeleteRuleSet,
  ruleSetSavedAt,
  builtInEnabled,
  customRules,
  consistencyDecisions = [],
  decisionByUid = '',
  globalExcludePhrases,
  tocBodyText = '',
  onTocBodyTextChange = () => {},
  tocBodyStartPage = '',
  onTocBodyStartPageChange = () => {},
  tocBodyExcludePages = '',
  onTocBodyExcludePagesChange = () => {},
  tocBodyTotalPages = '',
  onTocBodyTotalPagesChange = () => {},
  onRuleSetNameChange,
  onBuiltInToggle,
  onBuiltInSetAll,
  cautionEnabled,
  onCautionToggle,
  onCautionSetAll,
  spacingFolderEnabled,
  onSpacingFolderToggle,
  onSpacingFolderSetAll,
  onCustomRulesChange,
  onGlobalExcludePhrasesChange,
  onSaveRules,
  onSaveCriteriaPreset,
  onDeleteCriteriaPreset,
  onTouchActiveProjectContext,
  savedManualFindings = [],
  onManualFindingsChange,
  authReady = false,
  onOpenWelcome,
  onLogout,
  onOpenMyPageWindow,
  onOpenGuideWindow,
  initialWorkTab = 'spelling',
  feedbackThankYouOpen = false,
  onFeedbackThankYouDismiss = () => {},
  rewardNoticeTick = 0,
}) {
  void onOpenGuideWindow;
  const [workTab, setWorkTab] = useState(initialWorkTab);
  /** @type {['toc' | 'rules', import('react').Dispatch<import('react').SetStateAction<'toc' | 'rules'>>]} */
  const [consistencyFocus, setConsistencyFocus] = useState('rules');
  /** 목차·표기 결과가 둘 다 있을 때 어느 패널을 보여줄지 (겹쳐 쌓지 않음) */
  const [lastConsistencyPane, setLastConsistencyPane] = useState(
    /** @type {'toc' | 'rules'} */ ('rules'),
  );
  const [thumbStripOpen, setThumbStripOpen] = useState(() =>
    guestBrowseHidesThumbStrip() ? false : readThumbStripOpenPreference(),
  );
  const [authSession, setAuthSession] = useState(() => getCurrentUserSession());
  const [criteriaNameInput, setCriteriaNameInput] = useState('');
  const [criteriaPickerOpen, setCriteriaPickerOpen] = useState(false);
  const [criteriaSavePending, setCriteriaSavePending] = useState(false);
  const [criteriaSaveModalOpen, setCriteriaSaveModalOpen] = useState(false);
  const [criteriaSaveModalName, setCriteriaSaveModalName] = useState('');
  const criteriaPickerRef = useRef(null);
  const afterCheckRef = useRef(async () => false);
  const { panelStyle, handleRef, startDrag } = useResizablePanelWidth(
    authSession?.uid ?? '',
  );

  const activeRuleSet = useMemo(
    () => ruleSets.find((set) => set.id === activeSetId) ?? null,
    [ruleSets, activeSetId],
  );

  const savedRuleSets = useMemo(() => {
    return [...ruleSets]
      .filter((set) => Boolean(set.savedAt))
      .sort((a, b) => {
        const timeA = Date.parse(a.savedAt);
        const timeB = Date.parse(b.savedAt);
        if (timeB !== timeA) return timeB - timeA;
        return (a.name || '').localeCompare(b.name || '', 'ko');
      });
  }, [ruleSets]);

  const projectPickerRuleSets =
    guestBrowseHidesProjectList() || isGuestEntryActive() ? [] : savedRuleSets;

  useEffect(() => {
    const guestName = guestBrowseProjectDisplayName();
    if (guestName) {
      setCriteriaNameInput(guestName);
      setCriteriaPickerOpen(false);
      return;
    }
    setCriteriaNameInput(activeRuleSet?.name ?? '');
  }, [activeRuleSet?.id, activeRuleSet?.name]);

  useEffect(() => subscribeAuthSession(setAuthSession), []);

  // 검수 화면 진입 시 브라우저 Kiwi를 뒤에서 받고, 서버는 콜드 스타트만 깨운다.
  useEffect(() => {
    let cancelled = false;
    void import('../lib/kiwiMorph/loadBrowser.js')
      .then((m) => {
        if (cancelled) return;
        if (m.shouldSkipBrowserKiwi()) return;
        m.prefetchKiwiBrowser();
      })
      .catch(() => {});
    const endpoint = resolveKiwiAnalyzeEndpoint();
    if (endpoint) {
      void pingKiwiAnalyze(endpoint).catch(() => {
        if (cancelled) return;
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!criteriaPickerOpen) return undefined;
    function handlePointerDown(event) {
      if (criteriaPickerRef.current?.contains(event.target)) return;
      setCriteriaPickerOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [criteriaPickerOpen]);

  async function handleDeleteCriteria(setId) {
    const deleted = await onDeleteCriteriaPreset(setId);
    if (!deleted) return;
    if (savedRuleSets.length <= 1) {
      setCriteriaPickerOpen(false);
    }
  }

  async function selectSavedCriteria(set) {
    if (set.id === activeSetId) {
      setCriteriaNameInput(criteriaNameForInput(set.name));
      setCriteriaPickerOpen(false);
      return;
    }
    const label = formatProjectDialogLabel(set.name);
    if (
      !(await showAppConfirm({
        title: '프로젝트 전환',
        message:
          `${label} 프로젝트로 전환할까요?\n\n원고와 검사 결과는 초기화됩니다.`,
      }))
    ) {
      return;
    }
    setCriteriaPickerOpen(false);
    void Promise.resolve(onSelectRuleSet(set.id));
  }

  const authUid = authSession?.uid ?? '';
  const authEmail = resolveQuotaAuthEmail(authSession);
  const [trialTick, setTrialTick] = useState(0);
  useEffect(
    () => subscribeTrialStateChange(() => setTrialTick((n) => n + 1)),
    [],
  );
  const showDecemberCouponNotice =
    Boolean(authUid.trim()) &&
    !isGuestBrowseActive() &&
    isDecemberPromoActive(readLocalTrialState(authUid));
  void trialTick;
  const { profileRev } = useUserProfileSync(authUid);
  const userPlan = useMemo(() => {
    void profileRev;
    return getLocalUserPlan(authUid);
  }, [authUid, profileRev]);
  const greetingName = useMemo(() => {
    void profileRev;
    const profile = authUid ? getUserProfile(authUid) : null;
    const nickname = profile?.nickname?.trim();
    if (nickname) return nickname;
    const name = authSession?.displayName?.trim();
    if (name) return name;
    return null;
  }, [authUid, authSession?.displayName, profileRev]);

  const activeSavedRuleSetName = useMemo(() => {
    const name = activeRuleSet?.name?.trim();
    if (!name) return null;
    if (!activeRuleSet?.savedAt) return null;
    return name;
  }, [activeRuleSet]);

  const activeSavedRuleSetNameDisplay = useMemo(() => {
    if (!activeSavedRuleSetName) return null;
    if (activeSavedRuleSetName.length <= 15) return activeSavedRuleSetName;
    return `${activeSavedRuleSetName.slice(0, 15)}...`;
  }, [activeSavedRuleSetName]);

  const pdf = usePdfDocument();
  /** 표기 통일 PDF 미리보기 — ListUI와 분리된 단일 소스 */
  const unifyPdfPreview = useUnifyPdfPreview({ pageTexts: pdf.pageTexts });
  const unifyCandidatePreviewResults = unifyPdfPreview.groups;
  const unifySessionActive = unifyPdfPreview.sessionActive;
  const unifyBuildSessionExportGroups = unifyPdfPreview.buildSessionExportGroups;
  const unifyPreviewOnPageChange = unifyPdfPreview.onPageChange;
  const unifyPreviewClear = unifyPdfPreview.clear;
  const unifyPreviewPublish = unifyPdfPreview.publish;
  const unifyPreviewRemap = unifyPdfPreview.remap;
  const unifyPreviewSetHidden = unifyPdfPreview.setHiddenKeys;

  useEffect(() => {
    unifyPreviewOnPageChange(pdf.currentPage);
  }, [pdf.currentPage, unifyPreviewOnPageChange]);
  const pdfZoom = usePdfZoom(pdf.pdf);

  const pageDisplay = usePrintedPageDisplay({
    pdfFileName: pdf.pdfFileName,
    numPages: pdf.pdf?.numPages ?? 0,
    currentPage: pdf.currentPage,
  });
  const twoPage = useTwoPageView({
    pdfFileName: pdf.pdfFileName,
    numPages: pdf.pdf?.numPages ?? 0,
    currentPage: pdf.currentPage,
    shift: pageDisplay.active ? pageDisplay.shift : null,
    anchorPage: pageDisplay.anchorPage ?? 1,
    firstPageSingle: pageDisplay.firstPageSingle,
  });
  const formatMatchLabel = useCallback(
    (systemPage) => {
      if (!pageDisplay.active) return pageDisplay.formatLabel(systemPage);
      if (twoPage.layout === TWO_PAGE_LAYOUT_SPREAD) {
        return pageDisplay.formatLabel(systemPage);
      }
      return pageDisplay.formatInstanceLabel(systemPage);
    },
    [
      pageDisplay.active,
      pageDisplay.formatLabel,
      pageDisplay.formatInstanceLabel,
      twoPage.layout,
    ],
  );
  const formatMatchPreview = useCallback(
    (systemPage) => {
      if (twoPage.layout === TWO_PAGE_LAYOUT_SPREAD) {
        return pageDisplay.formatNaturalPreview(systemPage);
      }
      return String(
        naturalBookPrintedPage(systemPage, pageDisplay.firstPageSingle),
      );
    },
    [
      twoPage.layout,
      pageDisplay.formatNaturalPreview,
      pageDisplay.firstPageSingle,
    ],
  );
  const formatJumpText = useCallback(
    (systemPage) =>
      formatJumpPageText({
        systemPage,
        numPages: pdf.pdf?.numPages ?? 0,
        layout: twoPage.layout,
        twoPageOn: twoPage.enabled,
        shift: pageDisplay.shift,
        calibrated: pageDisplay.active,
        anchorPage: pageDisplay.anchorPage ?? 1,
        firstPageSingle: pageDisplay.firstPageSingle,
      }),
    [
      pdf.pdf?.numPages,
      twoPage.layout,
      twoPage.enabled,
      pageDisplay.shift,
      pageDisplay.active,
      pageDisplay.anchorPage,
      pageDisplay.firstPageSingle,
    ],
  );
  const toJumpSystemPage = useCallback(
    (raw) => {
      const total = pdf.pdf?.numPages ?? 0;
      if (!pageDisplay.active) {
        const n = Number.parseInt(String(raw).trim(), 10);
        return Number.isFinite(n) ? Math.min(total, Math.max(1, n)) : null;
      }
      if (twoPage.layout === TWO_PAGE_LAYOUT_SPREAD) {
        return pageDisplay.toSystemPageFromInput(raw);
      }
      const parsed = parsePrintedPageInput(raw);
      if (!parsed) return null;
      return systemPageFromFolio(
        parsed.start,
        pageDisplay.shift,
        true,
        total,
        pageDisplay.anchorPage ?? 1,
        pageDisplay.firstPageSingle,
      );
    },
    [
      pdf.pdf?.numPages,
      pageDisplay.active,
      pageDisplay.toSystemPageFromInput,
      pageDisplay.shift,
      pageDisplay.anchorPage,
      pageDisplay.firstPageSingle,
      twoPage.layout,
    ],
  );
  const handleTwoPageLayoutOverrideChange = useCallback(
    (next) => {
      const prevLayout = twoPage.layout;
      const nextLayout = resolveLayoutMode(next);
      if (
        prevLayout === TWO_PAGE_LAYOUT_SPREAD &&
        nextLayout === TWO_PAGE_LAYOUT_SINGLE
      ) {
        twoPage.setEnabled(false);
      }
      twoPage.setLayoutOverride(next);
    },
    [twoPage],
  );
  const handleCalibrateFromInput = useCallback(
    (raw) => {
      const inferred = layoutFromUserPageInput({
        override: twoPage.layoutOverride,
        raw,
        pairView: twoPage.pair,
      });
      if (
        twoPage.layoutOverride === TWO_PAGE_LAYOUT_AUTO &&
        inferred.layout !== TWO_PAGE_LAYOUT_AUTO
      ) {
        twoPage.setLayoutOverride(inferred.layout);
      }
      pageDisplay.calibrateFromInput(raw, inferred.isSpread);
    },
    [twoPage, pageDisplay],
  );
  const facingPageNum = useMemo(() => {
    if (!twoPage.pair) return null;
    if (twoPage.left != null && twoPage.left !== pdf.currentPage) {
      return twoPage.left;
    }
    if (twoPage.right != null && twoPage.right !== pdf.currentPage) {
      return twoPage.right;
    }
    return null;
  }, [twoPage.pair, twoPage.left, twoPage.right, pdf.currentPage]);
  const facingPageData = useMemo(
    () =>
      facingPageNum == null
        ? null
        : (pdf.pageTexts.find((p) => p.pageNum === facingPageNum) ?? null),
    [facingPageNum, pdf.pageTexts],
  );
  const betaQuota = useBetaDailyQuota(authUid, authEmail, userPlan);
  const rewardNotice = useRewardNotice(authUid, rewardNoticeTick);

  const daysWithMomo = useMemo(() => {
    void profileRev;
    const profile = authUid ? getUserProfile(authUid) : null;
    const joinedMs = authSession?.createdAtMs ?? profile?.completedAt ?? null;
    return daysSinceJoin(joinedMs);
  }, [authUid, authSession?.createdAtMs, profileRev]);

  useEffect(() => {
    if (feedbackThankYouOpen) {
      void betaQuota.refresh();
    }
  }, [feedbackThankYouOpen, betaQuota.refresh]);

  useEffect(() => {
    if (!authUid || betaQuota.loading) return;
    const changed = syncProfileBadges(authUid, {
      tenureDays: daysWithMomo,
      hasBoostApprovedToday: betaQuota.hasBoostApprovedToday,
    });
    if (changed) rewardNotice.refresh();
  }, [
    authUid,
    betaQuota.loading,
    betaQuota.hasBoostApprovedToday,
    daysWithMomo,
    rewardNotice,
  ]);
  const checkAuthBlocked = isCheckAuthBlocked(authUid);
  const tabQuotaExhausted =
    betaQuota.enforced &&
    !betaQuota.loading &&
    (workTab === 'spelling'
      ? !betaQuota.canRunSpellingCheck
      : !betaQuota.canRunConsistencyCheck);

  const ruleCheck = useRuleCheck({
    builtInEnabled,
    cautionEnabled,
    spacingFolderEnabled,
    customRules,
    globalExcludePhrases,
    pageTexts: pdf.pageTexts,
    currentPage: pdf.currentPage,
    setCurrentPage: pdf.setCurrentPage,
    setIsProcessing: pdf.setIsProcessing,
    setProgress: pdf.setProgress,
    afterCheckRef,
    authUid,
    authEmail,
    onBetaQuotaConsumed: () => void betaQuota.refresh(),
  });
  const checkQuotaBlocked =
    tabQuotaExhausted && !ruleCheck.sameManuscriptRecheckFree;
  const checkSessionBlocked = checkAuthBlocked || checkQuotaBlocked;

  const criteriaRunBlocked = useMemo(() => {
    if (pdf.pageTexts.length === 0 || checkAuthBlocked || checkQuotaBlocked) {
      return true;
    }
    if (
      pdf.isProcessing &&
      (pdf.progress?.phase === 'extract' || pdf.progress?.phase === 'restore')
    ) {
      return true;
    }
    return false;
  }, [
    pdf.pageTexts.length,
    checkAuthBlocked,
    checkQuotaBlocked,
    pdf.isProcessing,
    pdf.progress?.phase,
  ]);

  const criteriaRunChecking =
    pdf.isProcessing && pdf.progress?.phase === 'check';

  const criteriaRunDisabledReason = useMemo(() => {
    if (pdf.progress?.phase === 'restore') {
      return '이전 작업 복원 중입니다. 잠시만 기다려 주세요.';
    }
    if (pdf.progress?.phase === 'extract') {
      return 'PDF 텍스트 추출 중입니다.';
    }
    if (criteriaRunChecking) {
      return '검사가 진행 중입니다.';
    }
    if (!pdf.pdf) return 'PDF를 업로드해 주세요.';
    if (pdf.pageTexts.length === 0) {
      return '텍스트 추출이 완료되지 않았습니다. PDF를 다시 올려 주세요.';
    }
    if (checkAuthBlocked) {
      return '로그인 후 검수할 수 있습니다.';
    }
    if (checkQuotaBlocked) {
      return workTab === 'spelling'
        ? '오늘 맞춤법 검수 한도를 모두 사용했습니다.'
        : '오늘 표기 통일 검수 한도를 모두 사용했습니다.';
    }
    return '';
  }, [
    pdf.progress?.phase,
    criteriaRunChecking,
    pdf.pdf,
    pdf.pageTexts.length,
    checkAuthBlocked,
    checkQuotaBlocked,
    workTab,
  ]);
  const tocBodyCheckEnabled = isTocBodyCheckEnabled();
  const spellingExportEnabled = isSpellingExportEnabled();
  const loanwordConverterEnabled = isLoanwordConverterEnabled();
  const tocCheck = useTocBodyCheck({
    tocBodyText,
    tocBodyStartPage,
    tocBodyExcludePages,
    tocBodyTotalPages,
    filePageToPrintLabel: formatMatchLabel,
    printedPagesActive: pageDisplay.active,
    pageTexts: pdf.pageTexts,
    currentPage: pdf.currentPage,
    setCurrentPage: pdf.setCurrentPage,
    setIsProcessing: pdf.setIsProcessing,
    setProgress: pdf.setProgress,
    afterCheckRef,
    authUid,
    authEmail,
    onBetaQuotaConsumed: () => void betaQuota.refresh(),
  });
  const resetUiForNewPdfRef = useRef(
    /** @type {null | (() => void)} */ (null),
  );
  const confirmManualsLeaveRef = useRef(async () => true);
  const unifySessionSliceRef = useRef({
    lastRunIncludesUnify: false,
    unifyFindStats: { searched: false, itemCount: 0, findings: 0 },
    unifyResultSnapshot: null,
  });
  const session = useWorkSession(pdf, ruleCheck, tocCheck, {
    onClearedForNewPdf: () => resetUiForNewPdfRef.current?.(),
    confirmBeforeReconnect: () => confirmManualsLeaveRef.current(),
    uid: authUid,
    authReady,
    getUnifySessionSlice: () => unifySessionSliceRef.current,
    onRestoreUnifySessionSlice: (slice) => {
      const includes = Boolean(slice?.lastRunIncludesUnify);
      setLastRunIncludesUnify(includes);
      const stats = slice?.unifyFindStats;
      const nextStats =
        stats && typeof stats === 'object'
          ? {
              searched: Boolean(stats.searched),
              itemCount: Number(stats.itemCount) || 0,
              findings: Number(stats.findings) || 0,
            }
          : { searched: false, itemCount: 0, findings: 0 };
      setUnifyFindStats(nextStats);
      const snap = slice?.unifyResultSnapshot ?? null;
      setUnifyResultSnapshot(snap);
      if (Array.isArray(snap?.clusters)) {
        setUnifyListClusters(snap.clusters);
      }
      unifySessionSliceRef.current = {
        lastRunIncludesUnify: includes,
        unifyFindStats: nextStats,
        unifyResultSnapshot: snap,
      };
    },
  });
  afterCheckRef.current = session.persistSession;

  const clearConsistencyTabWork = useCallback(() => {
    tocCheck.clearTocCheckState();
    ruleCheck.clearConsistencyCheckState();
    unifyPreviewClear();
    setConsistencyFocus('rules');
    setLastConsistencyPane('rules');
  }, [tocCheck, ruleCheck, unifyPreviewClear]);

  const clearSpellingTabWork = useCallback(() => {
    ruleCheck.clearSpellingCheckState();
    setLastRunIncludesUnify(false);
    setUnifyFindStats({ searched: false, itemCount: 0, findings: 0 });
    setUnifyResultSnapshot(null);
  }, [ruleCheck]);

  /** 새 PDF 업로드 — 발견 리스트·표기통일 미리보기만 비우고 현재 작업 탭은 유지 */
  const resetUiForNewPdf = useCallback(() => {
    unifyPreviewClear();
    setUnifyListClusters([]);
    setUnifyResultSnapshot(null);
    setConsistencyFocus('rules');
    setLastConsistencyPane('rules');
    if (workTab === 'spelling' || workTab === 'consistency') {
      ruleCheck.syncSelectionForTab(workTab);
    }
  }, [ruleCheck, workTab, unifyPreviewClear]);
  resetUiForNewPdfRef.current = resetUiForNewPdf;

  const goToPdfPageRef = useRef((pageNum) => {});
  const manuscript = useManuscriptWorkbench({
    pageTexts: pdf.pageTexts,
    currentPage: pdf.currentPage,
    resetKey: pdf.pdf,
    manuscriptKey: pdf.pdfFileName ?? '',
    projectId: activeSetId,
    savedManualFindings,
    onManualFindingsChange,
    goToPdfPage: (pageNum) => goToPdfPageRef.current(pageNum),
  });
  const [unifyListClusters, setUnifyListClusters] = useState(
    /** @type {Array<{ variants?: string[] }>} */ ([]),
  );
  /** 마지막 자동 검수에 ⑤를 넣었는지 — 빼고 돌렸으면 이전 ⑤ 결과를 칩·건수에 쓰지 않는다. 기본 false(복원·HMR 때 빈 ⑤ 0이 끼지 않게). */
  const [lastRunIncludesUnify, setLastRunIncludesUnify] = useState(false);
  /** 자동 검수가 도는 중인지 — ⑤가 자동 검수 안에서 돌면 이력을 따로 남기지 않고 자동 검수 한 줄에 합친다. */
  const allCheckRunningRef = useRef(false);
  /** 이번 자동 검수에서 ⑤가 찾은 건수(이력 한 줄에 넣음) */
  const allCheckUnifyFindingsRef = useRef(0);
  const [unifyFindStats, setUnifyFindStats] = useState({
    searched: false,
    itemCount: 0,
    findings: 0,
  });
  /** ⑤ 목록 본문 — F5·탭 폐기 후에도 건수만이 아니라 카드가 남게 */
  const [unifyResultSnapshot, setUnifyResultSnapshot] = useState(
    /** @type {import('../lib/unifyFindSessionSnapshot.js').UnifyFindSessionSnapshot | null} */ (
      null
    ),
  );
  /** persistSession이 setState 전에 돌아가도 목록이 저장되게 ref를 먼저 갱신 */
  const handleUnifyResultSnapshot = useCallback((snap) => {
    setUnifyResultSnapshot(snap);
    unifySessionSliceRef.current = {
      ...unifySessionSliceRef.current,
      unifyResultSnapshot: snap,
    };
  }, []);
  unifySessionSliceRef.current = {
    lastRunIncludesUnify,
    unifyFindStats,
    unifyResultSnapshot,
  };
  const spellingResultsWithManual = useMemo(
    () => [...(ruleCheck.spellingResults ?? []), ...manuscript.manualGroups],
    [ruleCheck.spellingResults, manuscript.manualGroups],
  );
  const spellingResultsForUi = useMemo(
    () => [
      ...omitCautionGroupsOverlappingUnify(
        spellingResultsWithManual,
        unifyListClusters,
        {
          unifyRan: Boolean(
            lastRunIncludesUnify && unifyFindStats.searched,
          ),
        },
      ),
      ...manuscript.searchGroups,
    ],
    [
      spellingResultsWithManual,
      manuscript.searchGroups,
      unifyListClusters,
      lastRunIncludesUnify,
      unifyFindStats.searched,
    ],
  );
  const confirmManualsLeave = useCallback(async () => true, []);
  const openWelcomeGuarded = useCallback(async () => {
    if (!(await confirmManualsLeave())) return;
    onOpenWelcome();
  }, [confirmManualsLeave, onOpenWelcome]);
  const logoutGuarded = useCallback(async () => {
    if (!(await confirmManualsLeave())) return;
    await onLogout();
  }, [confirmManualsLeave, onLogout]);
  const blockGuestEntryOwnFile = useCallback(() => {
    if (!isGuestEntryActive()) return false;
    void showAppAlert({ message: GUEST_ENTRY_OWN_FILE_MESSAGE });
    return true;
  }, []);
  const openPickerGuarded = useCallback(async () => {
    if (!(await confirmManualsLeave())) return;
    if (blockGuestEntryOwnFile()) return;
    await session.openPdfWithPicker();
  }, [blockGuestEntryOwnFile, confirmManualsLeave, session.openPdfWithPicker]);
  const handleFileChangeGuarded = useCallback(
    async (event) => {
      if (!(await confirmManualsLeave())) {
        if (event?.target) event.target.value = '';
        return;
      }
      if (blockGuestEntryOwnFile()) {
        if (event?.target) event.target.value = '';
        return;
      }
      await session.handleFileChange(event);
    },
    [blockGuestEntryOwnFile, confirmManualsLeave, session.handleFileChange],
  );
  const loadPdfFileGuarded = useCallback(
    async (file) => {
      if (!(await confirmManualsLeave())) return;
      if (blockGuestEntryOwnFile()) return;
      await session.loadPdfFile(file);
    },
    [blockGuestEntryOwnFile, confirmManualsLeave, session.loadPdfFile],
  );
  const handleClearSessionGuarded = useCallback(async () => {
    await session.handleClearSession();
  }, [session.handleClearSession]);
  const handleEndWorkGuarded = useCallback(async () => {
    await session.handleEndWork();
  }, [session.handleEndWork]);
  confirmManualsLeaveRef.current = confirmManualsLeave;
  const selectSearchInstanceRef = useRef(ruleCheck.selectInstance);
  const selectSearchGroupRef = useRef(ruleCheck.selectGroup);
  selectSearchInstanceRef.current = ruleCheck.selectInstance;
  selectSearchGroupRef.current = ruleCheck.selectGroup;

  useEffect(() => {
    if (manuscript.mode !== 'search') return;
    const group = manuscript.searchGroups[0];
    const hit = manuscript.activeHit;
    if (!group?.instances?.length) return;
    const inst = hit
      ? group.instances.find(
          (row) =>
            Number(row.pageNum) === Number(hit.pageNum) &&
            Number(row.index) === Number(hit.start),
        )
      : null;
    if (inst) selectSearchInstanceRef.current(inst, 'spelling');
    else selectSearchGroupRef.current(group, 'spelling');
  }, [manuscript.mode, manuscript.searchGroups, manuscript.activeHit]);

  const ruleHighlights = useHighlights({
    currentPage: pdf.currentPage,
    currentPageData: pdf.currentPageData,
    alsoPageNum: facingPageNum,
    alsoPageData: facingPageData,
    spellingResults: spellingResultsForUi,
    consistencyResults: [
      ...ruleCheck.consistencyResults,
      ...unifyCandidatePreviewResults,
    ],
    resultVisibility: ruleCheck.resultVisibility,
    // 탭이 일관성이면 통일 미리보기 선택도 primary에 쓰이게 — activeSource와 분리
    highlightTab: workTab === 'spelling' ? 'all' : 'consistency',
    activeSource:
      workTab === 'spelling' ? ruleCheck.activeSource : 'consistency',
    selectedInstance:
      workTab === 'spelling' ||
      manuscript.mode === 'search' ||
      manuscript.mode === 'manual-add' ||
      ruleCheck.activeSource === 'spelling'
        ? ruleCheck.selectedInstance
        : ruleCheck.consistencySelected,
    customRules,
    pageTexts: pdf.pageTexts,
    manualGroups: manuscript.manualGroups,
  });

  const tocHighlights = useTocBodyHighlights({
    currentPage: pdf.currentPage,
    currentPageData: pdf.currentPageData,
    alsoPageNum: facingPageNum,
    alsoPageData: facingPageData,
    results: tocCheck.results,
    resultVisibility: tocCheck.resultVisibility,
    selectedInstance: tocCheck.selected,
  });

  const tocPaneActive =
    tocBodyCheckEnabled &&
    workTab === 'spelling' &&
    consistencyFocus === 'toc' &&
    tocCheck.checkDone;

  const highlights =
    tocPaneActive
      ? {
          pageHighlights: [
            ...tocHighlights.pageHighlights.filter(
              (h) => !tocHighlightCoveredByManual(h, manuscript.manualGroups),
            ),
            ...(ruleHighlights.pageHighlights ?? []).filter(highlightKeptOnTocPage),
          ],
          alsoPageHighlights: [
            ...(tocHighlights.alsoPageHighlights ?? []).filter(
              (h) => !tocHighlightCoveredByManual(h, manuscript.manualGroups),
            ),
            ...(ruleHighlights.alsoPageHighlights ?? []).filter(
              highlightKeptOnTocPage,
            ),
          ],
        }
      : ruleHighlights;

  const highlightsForViewerPage = (pageNum) => {
    if (pageNum == null) return [];
    const base =
      pageNum === pdf.currentPage
        ? highlights.pageHighlights
        : (highlights.alsoPageHighlights ?? []);
    const preview =
      pageNum === pdf.currentPage ? manuscript.previewPageHighlights : [];
    return [...base, ...preview];
  };
  const pageDataForViewer = (pageNum) => {
    if (pageNum == null) return null;
    if (pageNum === pdf.currentPage) return pdf.currentPageData;
    return facingPageData;
  };

  useEffect(() => {
    setWorkTab(initialWorkTab);
  }, [initialWorkTab]);

  const spellingTabEntries = useMemo(
    () =>
      buildTabEntries(
        'spelling',
        spellingResultsForUi,
        ruleCheck.consistencyResults,
        pdf.pageTexts,
      ),
    [spellingResultsForUi, ruleCheck.consistencyResults, pdf.pageTexts],
  );
  const spellingTabEntriesForExport = useMemo(
    () =>
      spellingTabEntries.filter(
        (entry) => !isManuscriptSearchGroup(entry.group),
      ),
    [spellingTabEntries],
  );

  const consistencyTabEntries = useMemo(
    () =>
      buildTabEntries(
        'consistency',
        ruleCheck.spellingResults,
        ruleCheck.consistencyResults,
      ),
    [ruleCheck.spellingResults, ruleCheck.consistencyResults],
  );

  const spellingTabTotalFindings = useMemo(
    () => countTabTotalFindings(spellingTabEntries),
    [spellingTabEntries],
  );

  const spellingCriteriaSelection = useMemo(
    () => ({
      cautionSelected:
        countSpacingReviewActiveRules({ cautionEnabled }) > 0,
      builtinSelected: countSpellingRuleActiveRules({ builtInEnabled }) > 0,
      loanwordSelected: countLoanwordActiveRules({ builtInEnabled }) > 0,
    }),
    [cautionEnabled, builtInEnabled],
  );

  const consistencyActiveCriteria = useMemo(
    () =>
      countConsistencyCheckActiveRules(customRules, globalExcludePhrases),
    [customRules, globalExcludePhrases],
  );

  const consistencyCriteriaSelection = useMemo(
    () => ({
      literalSelected: consistencyActiveCriteria.literalActive > 0,
      unifySelected: consistencyActiveCriteria.unifyActive > 0,
      commonStringSelected: consistencyActiveCriteria.commonStringActive > 0,
      auxiliarySelected: consistencyActiveCriteria.auxiliaryActive > 0,
    }),
    [consistencyActiveCriteria],
  );

  const spellingFindingsByCategory = useMemo(
    () => countSpellingFindingsByCategory(ruleCheck.spellingResults),
    [ruleCheck.spellingResults],
  );

  const spellingGroupsWithFindings = useMemo(
    () => countSpellingGroupsWithFindings(ruleCheck.spellingResults),
    [ruleCheck.spellingResults],
  );

  const consistencyFindingsByType = useMemo(
    () =>
      countConsistencyFindingsByType(
        ruleCheck.consistencyResults,
        customRules,
      ),
    [ruleCheck.consistencyResults, customRules],
  );

  const consistencyTabFindingsTotal = useMemo(
    () =>
      consistencyFindingsByType.find +
      consistencyFindingsByType.unify +
      consistencyFindingsByType.commonString,
    [consistencyFindingsByType],
  );

  const consistencyGroupsWithFindings = useMemo(
    () =>
      countConsistencyGroupsWithFindings(
        ruleCheck.consistencyResults,
        customRules,
      ),
    [ruleCheck.consistencyResults, customRules],
  );

  const consistencyTabTotalFindings = useMemo(
    () => countTabTotalFindings(consistencyTabEntries),
    [consistencyTabEntries],
  );
  const consistencyResultParts = useMemo(
    () => partitionConsistencyResultEntries(consistencyTabEntries, customRules),
    [consistencyTabEntries, customRules],
  );
  const directWorkUnifyEntries = consistencyResultParts.unify;
  const directWorkFindEntries = [
    ...consistencyResultParts.literal,
    ...consistencyResultParts.common,
  ];

  const tocBodyResultSections = useMemo(
    () => buildTocBodyResultSections(tocCheck.results),
    [tocCheck.results],
  );

  const handleSaveCriteria = useCallback(async () => {
    if (criteriaSavePending) return;
    // 이미 저장된 프로젝트 재저장 확인
    if (activeRuleSet?.savedAt) {
      const label = formatProjectDialogLabel(
        criteriaNameInput.trim() || activeRuleSet.name,
      );
      const confirmed = await showAppConfirm({
        title: '저장하기',
        message: `${label} 프로젝트를 저장할까요?`,
        confirmLabel: '저장하기',
        cancelLabel: '취소',
      });
      if (!confirmed) return;
    }
    setCriteriaSavePending(true);
    try {
      const patch = buildProjectContextWorkPatch({
        pdfFileName: pdf.pdfFileName,
        pdfPageCount: pdf.pdf?.numPages,
        pdfSizeBytes: pdf.pdfByteLength,
        spellingCheckDone: ruleCheck.spellingCheckDone,
        consistencyCheckDone: ruleCheck.consistencyCheckDone,
        spellingFindingCount: spellingTabTotalFindings,
        editorReviewFindingCount: spellingFindingsByCategory.editorReview,
        builtinSpellingFindingCount: spellingFindingsByCategory.spelling,
        loanwordFindingCount: spellingFindingsByCategory.loanword,
        consistencyFindingCount: consistencyTabFindingsTotal,
        consistencyFindCount: consistencyFindingsByType.find,
        consistencyUnifyCount: consistencyFindingsByType.unify,
        consistencyCommonStringCount: consistencyFindingsByType.commonString,
        bonBojoFindingCount: consistencyFindingsByType.bonBojo,
      });
      const result = await onSaveCriteriaPreset(criteriaNameInput, {
        projectContextSnapshot: patch,
      });
      if (typeof result === 'string' && result) {
        setCriteriaNameInput(criteriaNameForInput(result));
        setCriteriaSaveModalName(result);
        setCriteriaSaveModalOpen(true);
        setCriteriaPickerOpen(false);
      }
    } finally {
      setCriteriaSavePending(false);
    }
  }, [
    criteriaSavePending,
    criteriaNameInput,
    activeRuleSet?.savedAt,
    activeRuleSet?.name,
    onSaveCriteriaPreset,
    pdf.pdf,
    pdf.pdfFileName,
    pdf.pdfByteLength,
    ruleCheck.spellingCheckDone,
    ruleCheck.consistencyCheckDone,
    spellingTabTotalFindings,
    spellingFindingsByCategory.editorReview,
    spellingFindingsByCategory.spelling,
    spellingFindingsByCategory.loanword,
    consistencyTabFindingsTotal,
    consistencyFindingsByType.find,
    consistencyFindingsByType.unify,
    consistencyFindingsByType.commonString,
    consistencyFindingsByType.bonBojo,
  ]);

  const consistencyWorkDone = ruleCheck.consistencyCheckDone;

  useEffect(() => {
    if (!onTouchActiveProjectContext || !activeRuleSet?.savedAt) return undefined;
    if (!ruleCheck.spellingCheckDone && !consistencyWorkDone) return undefined;

    const timer = window.setTimeout(() => {
      const patch = buildProjectContextWorkPatch({
        pdfFileName: pdf.pdfFileName,
        pdfPageCount: pdf.pdf?.numPages,
        pdfSizeBytes: pdf.pdfByteLength,
        spellingCheckDone: ruleCheck.spellingCheckDone,
        consistencyCheckDone: consistencyWorkDone,
        spellingFindingCount: spellingTabTotalFindings,
        editorReviewFindingCount: spellingFindingsByCategory.editorReview,
        builtinSpellingFindingCount: spellingFindingsByCategory.spelling,
        loanwordFindingCount: spellingFindingsByCategory.loanword,
        consistencyFindingCount: consistencyTabFindingsTotal,
        consistencyFindCount: consistencyFindingsByType.find,
        consistencyUnifyCount: consistencyFindingsByType.unify,
        consistencyCommonStringCount: consistencyFindingsByType.commonString,
        bonBojoFindingCount: consistencyFindingsByType.bonBojo,
      });
      // 메타 갱신만 — 이력 장부는 검수 완료 gen으로만 기입
      if (patch) onTouchActiveProjectContext(patch);
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    activeRuleSet?.savedAt,
    consistencyWorkDone,
    onTouchActiveProjectContext,
    pdf.pdf,
    pdf.pdfFileName,
    pdf.pdfByteLength,
    ruleCheck.consistencyCheckDone,
    ruleCheck.spellingCheckDone,
    spellingTabTotalFindings,
    spellingFindingsByCategory.editorReview,
    spellingFindingsByCategory.spelling,
    spellingFindingsByCategory.loanword,
    consistencyTabFindingsTotal,
    consistencyFindingsByType.find,
    consistencyFindingsByType.unify,
    consistencyFindingsByType.commonString,
    consistencyFindingsByType.bonBojo,
  ]);

  // 검수 버튼 1회 완료 → 작업 이력 1점 (이번 검수 범위만 기록)
  const lastWorkHistoryCommitGenRef = useRef(0);
  useEffect(() => {
    if (!onTouchActiveProjectContext || !activeRuleSet?.savedAt) return;
    const gen = ruleCheck.workHistoryCommitGen;
    if (!gen || gen === lastWorkHistoryCommitGenRef.current) return;
    lastWorkHistoryCommitGenRef.current = gen;

    const scope = ruleCheck.lastCompletedCheckScope;
    // 자동 검수('all')는 이번에 돈 묶음(lastAllCheckRan)을 모두 기록한다. ⑤만 돌렸으면 기록하지 않는다.
    const ran = ruleCheck.lastAllCheckRan;
    const spellingDone =
      scope === 'spelling' || (scope === 'all' && Boolean(ran?.spelling));
    const unifyRan = scope === 'all' && Boolean(ran?.unify);
    const consistencyDone =
      scope === 'consistency' ||
      (scope === 'all' && Boolean(ran?.auxiliary)) ||
      unifyRan;
    if (!spellingDone && !consistencyDone) return;

    const patch = buildProjectContextWorkPatch({
      pdfFileName: pdf.pdfFileName,
      pdfPageCount: pdf.pdf?.numPages,
      pdfSizeBytes: pdf.pdfByteLength,
      spellingCheckDone: spellingDone,
      consistencyCheckDone: consistencyDone,
      spellingFindingCount: spellingTabTotalFindings,
      editorReviewFindingCount: spellingFindingsByCategory.editorReview,
      builtinSpellingFindingCount: spellingFindingsByCategory.spelling,
      loanwordFindingCount: spellingFindingsByCategory.loanword,
      consistencyFindingCount: consistencyTabFindingsTotal,
      consistencyFindCount: consistencyFindingsByType.find,
      consistencyUnifyCount: unifyRan
        ? allCheckUnifyFindingsRef.current
        : consistencyFindingsByType.unify,
      consistencyCommonStringCount: consistencyFindingsByType.commonString,
      bonBojoFindingCount: consistencyFindingsByType.bonBojo,
    });
    if (!patch) return;
    onTouchActiveProjectContext({
      ...patch,
      commitWorkHistory: true,
    });
  }, [
    activeRuleSet?.savedAt,
    onTouchActiveProjectContext,
    pdf.pdf,
    pdf.pdfByteLength,
    pdf.pdfFileName,
    ruleCheck.lastAllCheckRan,
    ruleCheck.lastCompletedCheckScope,
    ruleCheck.workHistoryCommitGen,
    spellingFindingsByCategory.editorReview,
    spellingFindingsByCategory.spelling,
    spellingFindingsByCategory.loanword,
    spellingTabTotalFindings,
    consistencyFindingsByType.find,
    consistencyFindingsByType.unify,
    consistencyFindingsByType.commonString,
    consistencyFindingsByType.bonBojo,
    consistencyTabFindingsTotal,
  ]);

  // 유료: 검수 완료 시 결과 스냅숏 자동 저장 (실패해도 검수 UX 유지)
  const lastPaidSnapshotGenRef = useRef(0);
  useEffect(() => {
    const gen = ruleCheck.workHistoryCommitGen;
    if (!gen || gen === lastPaidSnapshotGenRef.current) return;
    lastPaidSnapshotGenRef.current = gen;

    const scope = ruleCheck.lastCompletedCheckScope;
    // 자동 검수('all')는 ①~③·④ 중 돈 쪽을 모두 저장한다. ⑤만 돌렸으면 저장하지 않는다.
    const ran = ruleCheck.lastAllCheckRan;
    const kinds =
      scope === 'all'
        ? [
            ran?.spelling ? 'spelling' : null,
            ran?.auxiliary ? 'consistency' : null,
          ].filter(Boolean)
        : scope === 'spelling' || scope === 'consistency'
          ? [scope]
          : [];
    if (!kinds.length) return;
    if (!authUid || !activeRuleSet?.savedAt || !activeSetId) return;

    for (const kind of kinds) {
      const exportOptions =
        kind === 'spelling'
          ? {
              entries: spellingTabEntriesForExport,
              formatPageLabel: pageDisplay.formatLabel,
              isInstanceVisible: ruleCheck.isInstanceVisible,
              groupVisibilityMode: ruleCheck.groupVisibilityMode,
              visibleInstanceCount: ruleCheck.visibleInstanceCount,
              cautionCriteriaCount: spellingGroupsWithFindings.cautionWithFindings,
              cautionFindingsCount: spellingFindingsByCategory.editorReview,
              builtinCriteriaCount: spellingGroupsWithFindings.builtinWithFindings,
              builtinFindingsCount: spellingFindingsByCategory.spelling,
              totalFindings: spellingTabTotalFindings,
              cautionSelected: spellingCriteriaSelection.cautionSelected,
              builtinSelected: spellingCriteriaSelection.builtinSelected,
            }
          : {
              entries: consistencyTabEntries,
              recommendEntries: unifyBuildSessionExportGroups().map((group) => ({
                group,
                source: 'consistency',
              })),
              formatPageLabel: pageDisplay.formatLabel,
              isInstanceVisible: ruleCheck.isInstanceVisible,
              groupVisibilityMode: ruleCheck.groupVisibilityMode,
              visibleInstanceCount: ruleCheck.visibleInstanceCount,
              literalCriteriaCount:
                consistencyGroupsWithFindings.literalWithFindings,
              literalFindingsCount: consistencyFindingsByType.find,
              unifyCriteriaCount: consistencyGroupsWithFindings.unifyWithFindings,
              unifyFindingsCount: consistencyFindingsByType.unify,
              commonStringCriteriaCount:
                consistencyGroupsWithFindings.commonStringWithFindings,
              commonStringFindingsCount: consistencyFindingsByType.commonString,
              auxiliaryCriteriaCount:
                consistencyGroupsWithFindings.auxiliaryWithFindings,
              auxiliaryFindingsCount: consistencyFindingsByType.bonBojo,
              totalFindings: consistencyTabTotalFindings,
              literalSelected: consistencyCriteriaSelection.literalSelected,
              unifySelected: consistencyCriteriaSelection.unifySelected,
              commonStringSelected:
                consistencyCriteriaSelection.commonStringSelected,
              auxiliarySelected: consistencyCriteriaSelection.auxiliarySelected,
              customRules,
            };

      void maybeSavePaidCheckResult({
        kind,
        uid: authUid,
        projectId: activeSetId,
        pdfFileName: pdf.pdfFileName,
        exportOptions,
      });
    }
  }, [
    activeRuleSet?.savedAt,
    activeSetId,
    authUid,
    consistencyCriteriaSelection.auxiliarySelected,
    consistencyCriteriaSelection.commonStringSelected,
    consistencyCriteriaSelection.literalSelected,
    consistencyCriteriaSelection.unifySelected,
    consistencyFindingsByType.bonBojo,
    consistencyFindingsByType.commonString,
    consistencyFindingsByType.find,
    consistencyFindingsByType.unify,
    consistencyGroupsWithFindings.auxiliaryWithFindings,
    consistencyGroupsWithFindings.commonStringWithFindings,
    consistencyGroupsWithFindings.literalWithFindings,
    consistencyGroupsWithFindings.unifyWithFindings,
    consistencyTabEntries,
    consistencyTabTotalFindings,
    customRules,
    pageDisplay.formatLabel,
    pdf.pdfFileName,
    ruleCheck.groupVisibilityMode,
    ruleCheck.isInstanceVisible,
    ruleCheck.lastAllCheckRan,
    ruleCheck.lastCompletedCheckScope,
    ruleCheck.visibleInstanceCount,
    ruleCheck.workHistoryCommitGen,
    spellingCriteriaSelection.builtinSelected,
    spellingCriteriaSelection.cautionSelected,
    spellingFindingsByCategory.editorReview,
    spellingFindingsByCategory.spelling,
    spellingGroupsWithFindings.builtinWithFindings,
    spellingGroupsWithFindings.cautionWithFindings,
    spellingTabEntries,
    spellingTabTotalFindings,
    unifyBuildSessionExportGroups,
  ]);

  const showTocResultsPanel = tocBodyCheckEnabled && tocCheck.checkDone;

  const visibleOnCurrentPage =
    tocPaneActive
      ? tocCheck.countVisibleOnPage(pdf.currentPage)
      : (() => {
          let n = ruleCheck.countVisibleOnPage(pdf.currentPage, workTab);
          if (workTab === 'consistency') {
            for (const group of unifyCandidatePreviewResults) {
              for (const inst of group.instances) {
                if (inst.pageNum === pdf.currentPage) n += 1;
              }
            }
          }
          return n;
        })();

  const allCheckRanAny = lastAllCheckRanAny(ruleCheck.lastAllCheckRan);
  const tabCheckDone = useMemo(
    () =>
      workTab === 'spelling'
        ? isSpellingResultsSlotOpen({
            spellingCheckDone: ruleCheck.spellingCheckDone,
            allCheckRanAny,
            isChecking: criteriaRunChecking,
          })
        : isTabCheckDone(
            workTab,
            ruleCheck.spellingCheckDone,
            consistencyWorkDone,
          ),
    [
      workTab,
      ruleCheck.spellingCheckDone,
      allCheckRanAny,
      criteriaRunChecking,
      consistencyWorkDone,
    ],
  );

  const unifyPreviewActive = unifyCandidatePreviewResults.length > 0;

  const pdfPageStatus = useMemo(() => {
    // 표기 통일 추천만 돌려도 하단「해당 페이지 발견」노란 원을 보여 준다
    if (!pdf.pdf || (!tabCheckDone && !unifyPreviewActive)) return null;
    const isToc = tocPaneActive;
    const tone = isToc
      ? 'consistency'
      : workTab === 'consistency'
        ? ruleCheck.activeGroup?.category === 'caution'
          ? 'caution'
          : 'builtin'
        : ruleCheck.activeGroup?.category === 'caution'
          ? 'caution'
          : 'builtin';
    return {
      currentPage: pdf.currentPage,
      visibleOnCurrentPage,
      formatPageLabel: formatMatchLabel,
      tone,
      mode: isToc ? 'toc' : 'criteria',
      printedPagesActive: pageDisplay.active,
    };
  }, [
    pdf.pdf,
    pdf.currentPage,
    tabCheckDone,
    unifyPreviewActive,
    visibleOnCurrentPage,
    formatMatchLabel,
    pageDisplay.active,
    tocPaneActive,
    workTab,
    ruleCheck.activeGroup?.category,
  ]);

  /** 둘러보기 1번 — 말풍선 읽은 뒤 손 표시 */
  const [guestGuideHandActive, setGuestGuideHandActive] = useState(false);
  const [guestNextGuideReady, setGuestNextGuideReady] = useState(() =>
    isGuestBrowseNextGuideReady(),
  );
  const [guestExportGuideReady, setGuestExportGuideReady] = useState(() =>
    isGuestBrowseExportGuideReady(),
  );
  const [guestPdfTipOpened, setGuestPdfTipOpened] = useState(false);
  const [consistencyGuideLiteralAddClicked, setConsistencyGuideLiteralAddClicked] =
    useState(false);
  const [consistencyGuideUnifyAddClicked, setConsistencyGuideUnifyAddClicked] =
    useState(false);
  const guestConsistencyPreparedRef = useRef(false);

  const guestWorkGuide = useGuestBrowseWorkGuide(authUid, {
    hasPdf: Boolean(pdf.pdf),
    pageTextsReady: pdf.pageTexts.length > 0,
    workTab,
    spellingCheckDone: ruleCheck.spellingCheckDone,
    consistencyCheckDone: ruleCheck.consistencyCheckDone,
    consistencyExportGuideReady: guestExportGuideReady,
  });
  const guideMessages = getWorkGuideMessages();

  useEffect(() => {
    setGuestNextGuideReady(isGuestBrowseNextGuideReady());
    return subscribeGuestBrowseNextGuide(() => {
      setGuestNextGuideReady(isGuestBrowseNextGuideReady());
    });
  }, []);

  useEffect(() => {
    setGuestExportGuideReady(isGuestBrowseExportGuideReady());
    return subscribeGuestBrowseExportGuide(() => {
      setGuestExportGuideReady(isGuestBrowseExportGuideReady());
    });
  }, []);

  useEffect(() => {
    if (!guestNextGuideReady) return;
    setGuestPdfTipOpened(false);
  }, [guestNextGuideReady]);

  const guestResultGuideActive =
    guestBrowseAutoRunsCriteriaCheck() &&
    guestWorkGuide.showFirstResultGuide &&
    guestNextGuideReady &&
    !guestPdfTipOpened;

  useEffect(() => {
    if (!guestResultGuideActive) return;
    const group = findGuestBrowseDemoSpellingGroup(ruleCheck.spellingResults);
    if (!group) return;
    if (ruleCheck.isSameGroupAsSelected(group, 'spelling')) return;
    ruleCheck.selectGroup(group, 'spelling');
  }, [
    guestResultGuideActive,
    ruleCheck.spellingResults,
    ruleCheck.isSameGroupAsSelected,
    ruleCheck.selectGroup,
  ]);

  const handleGuestHighlightTipOpen = useCallback(() => {
    if (!guestBrowseAutoRunsCriteriaCheck()) return;
    setGuestPdfTipOpened(true);
  }, []);

  const handleGuestHighlightTipConfirm = useCallback(() => {
    if (!guestBrowseAutoRunsCriteriaCheck()) return;
    if (!guestWorkGuide.showFirstResultGuide) return;
    guestWorkGuide.dismiss(WORK_GUIDE_KEYS.FIRST_RESULT);
  }, [guestWorkGuide.showFirstResultGuide, guestWorkGuide.dismiss]);

  const handleGuestHighlightTipDismiss = useCallback(() => {
    if (!guestBrowseAutoRunsCriteriaCheck()) return;
    setGuestPdfTipOpened(false);
  }, []);

  const dismissPreUploadGuide = useCallback(() => {
    guestWorkGuide.dismiss(WORK_GUIDE_KEYS.PRE_UPLOAD);
  }, [guestWorkGuide.dismiss]);

  const openThumbStripAfterDemo = useCallback(() => {
    if (guestBrowseHidesThumbStrip()) return;
    setThumbStripOpen(true);
  }, []);

  const handleGuestDemoPdfError = useCallback(
    (message) => {
      pdf.setLoadError(message);
    },
    [pdf.setLoadError],
  );

  useGuestBrowseDemoPdf({
    isRestoring: session.isRestoring,
    hasPdf: Boolean(pdf.pdf),
    uid: authUid,
    authReady,
    loadPdfFile: session.loadPdfFile,
    dismissPreUpload: dismissPreUploadGuide,
    onLoaded: openThumbStripAfterDemo,
    onError: handleGuestDemoPdfError,
  });

  const showSpellingResultsSlot = tabCheckDone;
  const unifyAllCheckResultOpen = isUnifyAllCheckResultOpen({
    tabCheckDone,
    // 찾기까지 끝나 건수가 올라왔으면 onCompleted 상태가 늦어도 ⑤ 칸을 연다
    lastRunIncludesUnify:
      lastRunIncludesUnify ||
      Boolean(ruleCheck.lastAllCheckRan?.unify && unifyFindStats.searched),
  });
  const unifyHeaderToggleRef = useRef(
    /** @type {((nextVisible: boolean) => void) | null} */ (null),
  );
  const [unifyHeaderAllVisible, setUnifyHeaderAllVisible] = useState(true);
  const runAllCheckWithSelection = useCallback(() => {
    setConsistencyFocus('rules');
    setLastConsistencyPane('rules');
    // ⑤ 헤더 체크박스는 결과 PDF 표시 전용 — 자동 검수의 ⑤ 포함 여부와 묶지 않는다
    // (결과에서 표시를 끄면 다음 자동 검수에서 ⑤가 통째로 빠지던 문제).
    const includeUnify = true;
    allCheckRunningRef.current = true;
    allCheckUnifyFindingsRef.current = 0;
    // 취소·중단되면 바꾸지 않는다 — 검수가 실제로 끝났을 때만 ⑤ 포함 여부를 바꾼다.
    void ruleCheck
      .runAllCheck({
        includeUnify,
        manualGroups: manuscript.manualGroups,
        onCompleted: (info) => {
          const unify = info?.unify;
          // 실제 찾기까지 끝난 경우만 ⑤ 칸을 연다(미등록·건너뜀이면 빈 0칸을 두지 않음).
          const unifyOk = Boolean(includeUnify && unify?.ok);
          setLastRunIncludesUnify(unifyOk);
          if (!unifyOk) {
            setUnifyFindStats({ searched: false, itemCount: 0, findings: 0 });
            setUnifyResultSnapshot(null);
            return;
          }
          setUnifyFindStats({
            searched: true,
            itemCount: unify?.itemCount ?? 0,
            findings: unify?.findings ?? 0,
          });
        },
      })
      .finally(() => {
        allCheckRunningRef.current = false;
      });
  }, [ruleCheck.runAllCheck, unifyHeaderAllVisible, manuscript.manualGroups]);

  const handleCriteriaSpellingCheck = useCallback(() => {
    markGuestBrowseCriteriaClick();
    // 2번만 기준 검수 클릭으로 다음. 1번은 확인 버튼.
    if (guestWorkGuide.showSpellingStartCheckGuide) {
      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.SPELLING_START_CHECK);
    }
    runAllCheckWithSelection();
  }, [
    guestWorkGuide.dismiss,
    guestWorkGuide.showSpellingStartCheckGuide,
    runAllCheckWithSelection,
  ]);

  /** 둘러보기 1번 — 「기준 검수」에 손 표시. 확인 뒤 검수 전까지 유지 */
  const guestCriteriaHand =
    isGuestBrowseActive() &&
    Boolean(pdf.pdf) &&
    !ruleCheck.spellingCheckDone &&
    (guestWorkGuide.showLeftCriteriaGuide || !guestWorkGuide.workGuideOpen);

  useEffect(() => {
    if (!guestCriteriaHand) {
      setGuestGuideHandActive(false);
      return undefined;
    }

    const handTimer = window.setTimeout(() => {
      setGuestGuideHandActive(true);
    }, 1400);

    return () => {
      window.clearTimeout(handTimer);
      setGuestGuideHandActive(false);
    };
  }, [guestCriteriaHand]);

  /** 4번 — ⑤ 표기 통일 칸 펼침 */
  useEffect(() => {
    if (!isGuestBrowseActive()) return;
    if (!guestWorkGuide.showConsistencyGuide) return;
    const el = document.getElementById('all-check-unify-find');
    if (el instanceof HTMLDetailsElement) el.open = true;
  }, [guestWorkGuide.showConsistencyGuide]);

  const applyUnifyFindRules = useCallback(
    (nextRules, extra) => {
      const count = countActiveRules({
        builtInEnabled,
        cautionEnabled,
        customRules: nextRules,
      });
      if (isOverMaxRules(count)) {
        alert(maxRulesExceededMessage(count));
        return false;
      }
      onCustomRulesChange(nextRules, extra);
      return true;
    },
    [builtInEnabled, cautionEnabled, onCustomRulesChange],
  );

  /** 다시 검수 — 결과 비우고 맞춤법 탭 검수 항목·기준 설정으로 복귀 */
  const handleSpellingRecheckFromScratch = useCallback(() => {
    clearSpellingTabWork();
  }, [clearSpellingTabWork]);

  const handleRunDirectWorkUnifyFind = useCallback(async () => {
    if (guestWorkGuide.showAuxiliaryVerbGuide) {
      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO);
    }
    setConsistencyFocus('rules');
    setLastConsistencyPane('rules');
    await ruleCheck.runConsistencyUnifyCheck();
  }, [
    guestWorkGuide.showAuxiliaryVerbGuide,
    guestWorkGuide.dismiss,
    ruleCheck.runConsistencyUnifyCheck,
  ]);

  const handleRunDirectWorkLiteralFind = useCallback(async () => {
    if (guestWorkGuide.showAuxiliaryVerbGuide) {
      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO);
    }
    setConsistencyFocus('rules');
    setLastConsistencyPane('rules');
    await ruleCheck.runConsistencyLiteralCheck();
  }, [
    guestWorkGuide.showAuxiliaryVerbGuide,
    guestWorkGuide.dismiss,
    ruleCheck.runConsistencyLiteralCheck,
  ]);

  function switchTab(tab) {
    setWorkTab(tab);
    ruleCheck.syncSelectionForTab(tab);
  }

  /** 5번 말풍선 전에 직접 편집 탭으로 전환 */
  useEffect(() => {
    if (!guestWorkGuide.requestConsistencyTab) return;
    if (guestBrowseAutoRunsCriteriaCheck() && !guestConsistencyPreparedRef.current) {
      guestConsistencyPreparedRef.current = true;
      onCustomRulesChange(prepareGuestBrowseConsistencyRules(customRules));
      onGlobalExcludePhrasesChange([]);
    }
    if (workTab === 'consistency') return;
    setWorkTab('consistency');
    ruleCheck.syncSelectionForTab('consistency');
  }, [
    guestWorkGuide.requestConsistencyTab,
    workTab,
    ruleCheck.syncSelectionForTab,
    customRules,
    onCustomRulesChange,
    onGlobalExcludePhrasesChange,
  ]);

  /** 6번 말풍선 전에 자동 검수 탭으로 복귀 */
  useEffect(() => {
    if (!guestWorkGuide.requestSpellingTab) return;
    if (workTab === 'spelling') return;
    setWorkTab('spelling');
    ruleCheck.syncSelectionForTab('spelling');
  }, [
    guestWorkGuide.requestSpellingTab,
    workTab,
    ruleCheck.syncSelectionForTab,
  ]);

  useEffect(() => {
    if (!guestWorkGuide.showConsistencyGuide) {
      setConsistencyGuideUnifyAddClicked(false);
    }
  }, [guestWorkGuide.showConsistencyGuide]);

  useEffect(() => {
    if (!guestWorkGuide.showConsistencyLiteralGuide) {
      setConsistencyGuideLiteralAddClicked(false);
    }
  }, [guestWorkGuide.showConsistencyLiteralGuide]);

  const handleConsistencyLiteralAddGuideClick = useCallback(() => {
    if (!guestWorkGuide.showConsistencyLiteralGuide) return;
    setConsistencyGuideLiteralAddClicked(true);
  }, [guestWorkGuide.showConsistencyLiteralGuide]);

  const handleConsistencyUnifyAddGuideClick = useCallback(() => {
    if (!guestWorkGuide.showConsistencyGuide) return;
    setConsistencyGuideUnifyAddClicked(true);
  }, [guestWorkGuide.showConsistencyGuide]);

  const handleConsistencyUnifyPinGuideClick = useCallback(
    (tailWord) => {
      // 회원은 말풍선「확인」으로만 본보조로 진행.
      if (isGuestBrowseActive()) return;
      if (!guestWorkGuide.showConsistencyUnifyPinGuide) return;
      if (tailWord !== GUEST_BROWSE_UNIFY_PIN_TAIL) return;
      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN);
    },
    [guestWorkGuide.showConsistencyUnifyPinGuide, guestWorkGuide.dismiss],
  );

  const handleConsistencyUnifySeriesSpacingGuide = useCallback(() => {
    if (isGuestBrowseActive()) return;
    if (!guestWorkGuide.showConsistencyUnifyPinGuide) return;
    guestWorkGuide.dismiss(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN);
  }, [guestWorkGuide.showConsistencyUnifyPinGuide, guestWorkGuide.dismiss]);

  const goToPdfPage = (pageNum) => {
    if (!pdf.pdf) return;
    const page = clampPageNumber(pageNum, pdf.pdf.numPages);
    if (tocPaneActive) {
      tocCheck.goToPage(page);
    } else {
      ruleCheck.goToPage(page);
    }
  };
  goToPdfPageRef.current = goToPdfPage;

  useEffect(() => {
    if (!import.meta.env.DEV || pdf.pdf) return undefined;
    const params = new URLSearchParams(window.location.search);
    const devPdf = params.get('devPdf');
    if (!devPdf) return undefined;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/${devPdf}`);
        if (!res.ok || cancelled) return;
        const buf = await res.arrayBuffer();
        const file = new File(
          [buf],
          devPdf.split('/').pop() ?? 'sample.pdf',
          { type: 'application/pdf' },
        );
        const doc = await pdf.loadPdfFromFile(file);
        if (cancelled) return;
        setThumbStripOpen(true);
        const devPage = Number.parseInt(params.get('devPage') ?? '', 10);
        if (Number.isFinite(devPage) && devPage > 0) {
          ruleCheck.goToPage(
            Math.min(doc.numPages, Math.max(1, devPage)),
          );
        }
      } catch {
        /* ignore dev sample load */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf.pdf, pdf.loadPdfFromFile, ruleCheck]);

  const toggleThumbStrip = () => {
    setThumbStripOpen((open) => {
      const next = !open;
      persistThumbStripOpenPreference(next);
      return next;
    });
  };

  const ruleCheckInstanceVisibilityProps = useMemo(() => {
    const manuals = manuscript.manualGroups;
    const isInstanceVisible = (source, group, inst) => {
      if (
        group?.category !== 'manual' &&
        !inst?.manual &&
        coveredByManualFinding(inst, manuals)
      ) {
        return false;
      }
      return ruleCheck.isInstanceVisible(source, group, inst);
    };
    const visibleInstanceCount = (source, group) => {
      if (group?.category === 'manual') {
        return ruleCheck.visibleInstanceCount(source, group);
      }
      return (group?.instances ?? []).filter((inst) =>
        isInstanceVisible(source, group, inst),
      ).length;
    };
    const groupVisibilityMode = (source, group) => {
      if (group?.category === 'manual') {
        return ruleCheck.groupVisibilityMode(source, group);
      }
      const n = group?.instances?.length ?? 0;
      const v = visibleInstanceCount(source, group);
      if (n === 0) return ruleCheck.groupVisibilityMode(source, group);
      if (v === 0) return 'hidden';
      if (v < n) return 'partial';
      return ruleCheck.groupVisibilityMode(source, group);
    };
    return {
      groupVisibilityMode,
      visibleInstanceCount,
      isInstanceVisible,
      onToggleInstanceVisibility: ruleCheck.toggleInstanceVisibility,
      onSetInstancesVisibility: ruleCheck.setInstancesVisibility,
      onSelectInstance: ruleCheck.selectInstance,
    };
  }, [
    manuscript.manualGroups,
    ruleCheck.groupVisibilityMode,
    ruleCheck.visibleInstanceCount,
    ruleCheck.isInstanceVisible,
    ruleCheck.toggleInstanceVisibility,
    ruleCheck.setInstancesVisibility,
    ruleCheck.selectInstance,
  ]);

  const isGroupVisibleWithManuals = useCallback(
    (source, group) => {
      if (group?.category === 'manual') {
        return ruleCheck.isGroupVisible(source, group);
      }
      const instances = group?.instances ?? [];
      if (instances.length === 0) {
        return ruleCheck.isGroupVisible(source, group);
      }
      const visible = instances.filter((inst) => {
        if (
          !inst?.manual &&
          coveredByManualFinding(inst, manuscript.manualGroups)
        ) {
          return false;
        }
        return ruleCheck.isInstanceVisible(source, group, inst);
      }).length;
      if (visible === 0) return false;
      return ruleCheck.isGroupVisible(source, group);
    },
    [
      ruleCheck.isGroupVisible,
      ruleCheck.isInstanceVisible,
      manuscript.manualGroups,
    ],
  );

  const tocInstanceVisibilityProps = useMemo(
    () => ({
      groupVisibilityMode: tocCheck.groupVisibilityMode,
      visibleInstanceCount: tocCheck.visibleInstanceCount,
      isInstanceVisible: tocCheck.isInstanceVisible,
      onToggleInstanceVisibility: tocCheck.toggleInstanceVisibility,
      onSelectInstance: tocCheck.selectInstance,
    }),
    [
      tocCheck.groupVisibilityMode,
      tocCheck.visibleInstanceCount,
      tocCheck.isInstanceVisible,
      tocCheck.toggleInstanceVisibility,
      tocCheck.selectInstance,
    ],
  );

  const [proofreadPdfBusy, setProofreadPdfBusy] = useState(false);

  /** 「검수 결과 다운로드(EXCEL, PDF)」 — 1차 한도 확인 → 2차 형식 선택 */
  const handleResultsDownload = useCallback(
    async (exportTab = 'spelling') => {
      if (exportTab === 'consistency' && guestWorkGuide.showRuleSetSaveGuide) {
        guestWorkGuide.dismiss(WORK_GUIDE_KEYS.RULE_SET_SAVE);
      }
      if (isGuestEntryActive()) {
        void showAppAlert({ message: GUEST_ENTRY_OWN_FILE_MESSAGE });
        return;
      }
      if (guestBrowseBlocksResultExport()) {
        void showAppAlert({
          title: '검수 결과 다운로드',
          message:
            '둘러보기에서는 검수 결과를 저장할 수 없습니다.\n로그인 후 이용해 주세요.',
        });
        return;
      }
      if (!spellingExportEnabled) return;

      const recommendEntries = unifyBuildSessionExportGroups().map((group) => ({
        group,
        source: 'consistency',
      }));
      if (
        exportTab === 'consistency' &&
        !ruleCheck.consistencyCheckDone &&
        recommendEntries.length === 0
      ) {
        void showAppAlert({
          title: '검수 결과 다운로드',
          message:
            '표기 통일 추천 찾기 또는 기준 검수가 끝난 뒤 받을 수 있습니다.',
        });
        return;
      }

      let format;
      try {
        format = await chooseProofreadExportFormat();
      } catch (err) {
        console.error('검수 결과 다운로드 형식 선택 오류:', err);
        void showAppAlert({
          title: '검수 결과 다운로드',
          message:
            '형식을 고르는 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.',
        });
        return;
      }
      if (!format) return;

      if (format !== 'xlsx') {
        if (!pdf.pdf || proofreadPdfBusy) return;
      }

      /** PDF·EXCEL 모두 한도 차감 전에 배포 청크를 올린다 */
      let pdfModules = null;
      let pdfExportInput = null;
      if (format === 'xlsx') {
        const excelChunk = await tryLoadDeployChunk(() => import('exceljs'));
        if (!excelChunk.ok) {
          void showAppAlert({
            title: '검수 결과 다운로드',
            message: STALE_DEPLOY_REFRESH_MESSAGE,
          });
          return;
        }
      } else {
        try {
          pdfModules = await Promise.all([
            import('../lib/pdfAnnotExport/exportProofreadPdf.js'),
            import('../lib/pdfAnnotExport/writeAnnotatedPdf.js'),
            import('../lib/pdfAnnotExport/collectAnnotFindings.js'),
          ]);
        } catch {
          void showAppAlert({
            title: '검수 결과 다운로드',
            message: STALE_DEPLOY_REFRESH_MESSAGE,
          });
          return;
        }
        const mode =
          format === 'indesignReplace' ? 'indesignReplace' : 'proof';
        pdfExportInput = {
          pdfDoc: pdf.pdf,
          pageTexts: pdf.pageTexts,
          spellingEntries:
            ruleCheck.spellingCheckDone || manuscript.manualGroups.length > 0
              ? spellingTabEntriesForExport
              : [],
          consistencyEntries: ruleCheck.consistencyCheckDone
            ? consistencyTabEntries
            : [],
          unifyGroups: unifyBuildSessionExportGroups(),
          isInstanceVisible:
            ruleCheckInstanceVisibilityProps.isInstanceVisible,
          pdfFileName: pdf.pdfFileName,
          mode,
          layoutMarks:
            mode === 'indesignReplace' ? manuscript.layoutMarks ?? [] : [],
        };
        const title =
          mode === 'indesignReplace'
            ? '인디자인 주석 내보내기용 PDF 다운로드'
            : '교정용 PDF 다운로드';
        const hasFindings =
          pdfModules[2].collectAnnotFindings(pdfExportInput).length > 0 ||
          (mode === 'indesignReplace' &&
            (manuscript.layoutMarks?.length ?? 0) > 0);
        if (!hasFindings) {
          await showAppAlert({
            title,
            message: '교정본에 넣을 검수 결과가 없습니다.',
          });
          return;
        }
      }

      const exportQuotaOptions = {
        authEmail,
        exportTab: format === 'xlsx' ? 'combined' : exportTab,
        skipConfirm: true,
      };
      const available = await assertBetaDailyExportAvailableOrAlert(
        authUid,
        exportQuotaOptions,
      );
      if (!available) return;

      if (format === 'xlsx') {
        try {
          /** 맞춤법·표기 통일을 한 xlsx로 합쳐 받는다(어느 탭에서 눌러도 같은 파일) */
          const { downloaded } = await exportCombinedResults({
            spellingOptions: {
              entries: spellingTabEntriesForExport,
              formatPageLabel: pageDisplay.formatLabel,
              isInstanceVisible: ruleCheck.isInstanceVisible,
              groupVisibilityMode: ruleCheck.groupVisibilityMode,
              visibleInstanceCount: ruleCheck.visibleInstanceCount,
              cautionCriteriaCount:
                spellingGroupsWithFindings.cautionWithFindings,
              cautionFindingsCount: spellingFindingsByCategory.editorReview,
              builtinCriteriaCount:
                spellingGroupsWithFindings.builtinWithFindings,
              builtinFindingsCount: spellingFindingsByCategory.spelling,
              loanwordCriteriaCount:
                spellingGroupsWithFindings.loanwordWithFindings,
              loanwordFindingsCount: spellingFindingsByCategory.loanword,
              totalFindings: spellingTabTotalFindings,
              cautionSelected: spellingCriteriaSelection.cautionSelected,
              builtinSelected: spellingCriteriaSelection.builtinSelected,
              loanwordSelected: spellingCriteriaSelection.loanwordSelected,
              pdfFileName: pdf.pdfFileName,
              pdfPages: pdf.pdf?.numPages,
              pageTexts: pdf.pageTexts,
            },
            consistencyOptions: {
              entries: ruleCheck.consistencyCheckDone
                ? consistencyTabEntries
                : [],
              recommendEntries,
              formatPageLabel: pageDisplay.formatLabel,
              isInstanceVisible: ruleCheck.isInstanceVisible,
              groupVisibilityMode: ruleCheck.groupVisibilityMode,
              visibleInstanceCount: ruleCheck.visibleInstanceCount,
              literalCriteriaCount:
                consistencyGroupsWithFindings.literalWithFindings,
              literalFindingsCount: consistencyFindingsByType.find,
              unifyCriteriaCount: consistencyGroupsWithFindings.unifyWithFindings,
              unifyFindingsCount: consistencyFindingsByType.unify,
              commonStringCriteriaCount:
                consistencyGroupsWithFindings.commonStringWithFindings,
              commonStringFindingsCount: consistencyFindingsByType.commonString,
              auxiliaryCriteriaCount:
                consistencyGroupsWithFindings.auxiliaryWithFindings,
              auxiliaryFindingsCount: consistencyFindingsByType.bonBojo,
              totalFindings: ruleCheck.consistencyCheckDone
                ? consistencyTabTotalFindings
                : 0,
              literalSelected: consistencyCriteriaSelection.literalSelected,
              unifySelected: consistencyCriteriaSelection.unifySelected,
              commonStringSelected:
                consistencyCriteriaSelection.commonStringSelected,
              auxiliarySelected: consistencyCriteriaSelection.auxiliarySelected,
              customRules,
              pdfFileName: pdf.pdfFileName,
              pdfPages: pdf.pdf?.numPages,
              pageTexts: pdf.pageTexts,
            },
            filename: buildProofreadExportFilename(
              pdf.pdfFileName,
              proofreadExportLabelForKind('combined'),
            ),
            ran: ruleCheck.lastAllCheckRan
              ? {
                  ...ruleCheck.lastAllCheckRan,
                  unify: Boolean(
                    lastRunIncludesUnify && ruleCheck.lastAllCheckRan.unify,
                  ),
                }
              : undefined,
          });
          if (!downloaded) {
            await showAppAlert({
              title: '검수 결과 다운로드',
              message: '내보낼 검수 결과가 없습니다.',
            });
          } else {
            await assertBetaDailyExportOrAlert(authUid, exportQuotaOptions);
          }
        } catch (err) {
          console.error('엑셀보내기 오류:', err);
          if (isStaleChunkImportError(err)) {
            void showAppAlert({
              title: '검수 결과 다운로드',
              message: STALE_DEPLOY_REFRESH_MESSAGE,
            });
            return;
          }
          const detail =
            err instanceof Error && err.message.trim()
              ? `\n(${err.message.trim()})`
              : '';
          void showAppAlert({
            title: '검수 결과 다운로드',
            message: `엑셀 파일을 만드는 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.${detail}`,
          });
        }
        return;
      }

      /** @type {'proof' | 'indesignReplace'} */
      const mode = pdfExportInput.mode;
      const title =
        mode === 'indesignReplace'
          ? '인디자인 주석 내보내기용 PDF 다운로드'
          : '교정용 PDF 다운로드';

      setProofreadPdfBusy(true);
      try {
        const [{ exportProofreadPdf }, { PdfAnnotExportError }] = pdfModules;
        try {
          const result = await exportProofreadPdf(pdfExportInput);
          if (!result.total) {
            await showAppAlert({
              title,
              message:
                mode === 'indesignReplace' && result.notice
                  ? result.notice
                  : '교정본에 넣을 검수 결과가 없습니다.',
            });
            return;
          }
          await assertBetaDailyExportOrAlert(authUid, exportQuotaOptions);
          if (mode === 'indesignReplace' && result.notice) {
            await showAppAlert({ title, message: result.notice });
          }
        } catch (err) {
          if (err instanceof PdfAnnotExportError) {
            await showAppAlert({ title, message: err.message });
            return;
          }
          throw err;
        }
      } catch (err) {
        console.error('PDF 교정본 오류:', err);
        void showAppAlert({
          title: '검수 결과 다운로드',
          message:
            'PDF를 만드는 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.',
        });
      } finally {
        setProofreadPdfBusy(false);
      }
    },
    [
      guestWorkGuide.showRuleSetSaveGuide,
      guestWorkGuide.dismiss,
      spellingExportEnabled,
      authUid,
      authEmail,
      pdf.pdf,
      pdf.pageTexts,
      pdf.pdfFileName,
      proofreadPdfBusy,
      pageDisplay.formatLabel,
      ruleCheck.isInstanceVisible,
      ruleCheckInstanceVisibilityProps.isInstanceVisible,
      ruleCheck.groupVisibilityMode,
      ruleCheck.visibleInstanceCount,
      ruleCheck.spellingCheckDone,
      ruleCheck.consistencyCheckDone,
      spellingTabEntries,
      consistencyTabEntries,
      unifyBuildSessionExportGroups,
      spellingGroupsWithFindings.cautionWithFindings,
      spellingGroupsWithFindings.builtinWithFindings,
      spellingGroupsWithFindings.loanwordWithFindings,
      spellingFindingsByCategory.editorReview,
      spellingFindingsByCategory.spelling,
      spellingFindingsByCategory.loanword,
      spellingTabTotalFindings,
      spellingCriteriaSelection.cautionSelected,
      spellingCriteriaSelection.builtinSelected,
      spellingCriteriaSelection.loanwordSelected,
      consistencyGroupsWithFindings.literalWithFindings,
      consistencyGroupsWithFindings.unifyWithFindings,
      consistencyGroupsWithFindings.commonStringWithFindings,
      consistencyGroupsWithFindings.auxiliaryWithFindings,
      consistencyFindingsByType.find,
      consistencyFindingsByType.unify,
      consistencyFindingsByType.commonString,
      consistencyFindingsByType.bonBojo,
      consistencyTabTotalFindings,
      consistencyCriteriaSelection.literalSelected,
      consistencyCriteriaSelection.unifySelected,
      consistencyCriteriaSelection.commonStringSelected,
      consistencyCriteriaSelection.auxiliarySelected,
      customRules,
      lastRunIncludesUnify,
      ruleCheck.lastAllCheckRan,
    ],
  );

  const isSameSpellingGroupAsSelected = (group, source) => {
    if (
      source === 'spelling' &&
      (group?.category === 'manual' || group?.category === SEARCH_CATEGORY) &&
      ruleCheck.spellingSelected
    ) {
      return group.instances.some((inst) => instancesMatch(inst, ruleCheck.spellingSelected));
    }
    return ruleCheck.isSameGroupAsSelected(group, source);
  };

  const spellingListOpen =
    ruleCheck.spellingCheckDone ||
    allCheckRanAny ||
    manuscript.searchGroups.length > 0;
  const autoCheckEntries = useMemo(
    () => [
      ...spellingTabEntries,
      ...consistencyTabEntries.filter((entry) =>
        isAuxiliaryResultGroup(entry.group),
      ),
    ],
    [spellingTabEntries, consistencyTabEntries],
  );
  const autoCheckTotalFindings = useMemo(
    () => countTabTotalFindings(autoCheckEntries),
    [autoCheckEntries],
  );
  const spellingResultsPanel =
    workTab === 'spelling' && spellingListOpen ? (
      <CheckResultsPanel
        entries={autoCheckEntries}
        viewSource="spelling"
        currentPage={pdf.currentPage}
        activeGroup={ruleCheck.activeGroup}
        totalFindings={autoCheckTotalFindings}
        ruleCount={autoCheckEntries.length}
        spellingCheckDone={spellingListOpen}
        isGroupVisible={isGroupVisibleWithManuals}
        onToggleVisibility={ruleCheck.toggleResultVisibility}
        {...ruleCheckInstanceVisibilityProps}
        isSameGroupAsSelected={isSameSpellingGroupAsSelected}
        selectedInstance={ruleCheck.selectedInstance}
        onSelectGroup={(group, source) => {
          setConsistencyFocus('rules');
          setLastConsistencyPane('rules');
          ruleCheck.selectGroup(group, source);
        }}
        onSelectPageInGroup={(pageNum, instances, source) => {
          setConsistencyFocus('rules');
          setLastConsistencyPane('rules');
          ruleCheck.selectPageInGroup(pageNum, instances, source);
        }}
        formatPageLabel={formatMatchLabel}
        onRemoveManualInstance={manuscript.removeManual}
        customRules={customRules}
        hasUnifyBundle={unifyAllCheckResultOpen}
        unifyFindingCount={unifyFindStats.itemCount}
        ran={ruleCheck.lastAllCheckRan}
        showCounts={!criteriaRunChecking}
      />
    ) : null;

  const showPdfViewer = useMemo(
    () => shouldShowPdfViewer(Boolean(pdf.pdf)),
    [pdf.pdf],
  );

  // 자동 로드가 실제로 도는 동안만 「준비 중」(복원 중·오류면 대기/업로드 UI)
  const guestBrowsePreparingDemo =
    guestBrowseAllowsDemoPdfAutoLoad() &&
    !showPdfViewer &&
    !pdf.loadError;

  const centerRunLabel = useMemo(
    () => getCenterRunLabel(pdf.isProcessing, pdf.progress),
    [pdf.isProcessing, pdf.progress],
  );

  const spellingTabLayoutClassName = useMemo(
    () => getSpellingTabLayoutClassName(tabCheckDone),
    [tabCheckDone],
  );

  const spellingCalibrationEl = loanwordConverterEnabled ? (
    <div
      className="spelling-tab-layout__calibration"
      data-work-guide-step="3"
    >
      {!isGuestBrowseActive() && guestWorkGuide.showLoanwordIntroGuide ? (
        <TooltipGuide
          storageKey={guestWorkGuide.storageKey(
            WORK_GUIDE_KEYS.LOANWORD_INTRO,
          )}
          placement="right"
          bubbleType="left"
          useFixedLayer
          offsetX={8}
          offsetY={0}
          bubbleGuideStep="0"
          pinned={guestWorkGuide.pinAll}
          showConfirm
          message={<guideMessages.SpellingTabIntroMessage />}
          onDismiss={() =>
            guestWorkGuide.dismiss(WORK_GUIDE_KEYS.LOANWORD_INTRO)
          }
        >
          <LoanwordConverter
            guideSpotlight
            authUid={authUid}
            authEmail={authEmail}
          />
        </TooltipGuide>
      ) : (
        <LoanwordConverter
          authUid={authUid}
          authEmail={authEmail}
        />
      )}
    </div>
  ) : null;

  const manuscriptToolboxInner = (
    <div
      className="pdf-work-pane__toolbox"
      data-work-guide="manuscript-toolbox"
    >
      <ManuscriptToolbox
        mode={manuscript.mode}
        onModeChange={manuscript.setMode}
        query={manuscript.query}
        onQueryChange={manuscript.setQuery}
        onSearch={() => {
          manuscript.runSearch();
        }}
        onPrevHit={manuscript.goPrevHit}
        onNextHit={manuscript.goNextHit}
        hitCount={manuscript.hits.length}
        hitPosition={manuscript.hitPosition}
        draft={manuscript.draft}
        replace={manuscript.replace}
        onReplaceChange={manuscript.setReplace}
        tip={manuscript.tip}
        onTipChange={manuscript.setTip}
        onCommit={async () => {
          if (!manuscript.editing) {
            if (!(await assertReplaceListAllowedOrAlert(authUid, authEmail))) {
              return;
            }
          }
          manuscript.commitManual();
        }}
        canCommit={manuscript.canCommit}
        commitBlockedReason={manuscript.commitBlockedReason}
        longRangeHint={manuscript.longRangeHint}
        editing={manuscript.editing}
        searchAttempted={manuscript.searchAttempted}
        persistNotice={manuscript.persistNotice}
        currentPageHasText={manuscript.currentPageHasText}
        manualGroups={manuscript.manualGroups}
        layoutMarks={manuscript.layoutMarks}
        onRemoveLayoutMark={manuscript.removeLayoutMark}
        formatPageLabel={formatMatchLabel}
        onSelectInstance={manuscript.beginEditManual}
        onRemoveManualInstance={manuscript.removeManual}
        isManualGroupVisible={(group) =>
          isGroupVisibleWithManuals('spelling', group)
        }
        onToggleManualVisibility={(group) =>
          ruleCheck.toggleResultVisibility('spelling', group)
        }
        manualGroupVisibilityMode={(group) =>
          ruleCheck.groupVisibilityMode('spelling', group)
        }
      />
    </div>
  );

  const manuscriptToolboxEl =
    isGuestBrowseActive() && guestWorkGuide.showLeftCriteriaGuide ? (
      <TooltipGuide
        storageKey={guestWorkGuide.storageKey(WORK_GUIDE_KEYS.LEFT_CRITERIA)}
        placement="bottom"
        bubbleType="left"
        useFixedLayer
        alignToBubble={WORK_GUIDE_1_ALIGN}
        bubbleGuideStep="1"
        offsetX={0}
        offsetY={0}
        pinned={guestWorkGuide.pinAll}
        showConfirm
        message={<guideMessages.LeftCriteriaMessage />}
        onDismiss={() =>
          guestWorkGuide.dismiss(WORK_GUIDE_KEYS.LEFT_CRITERIA)
        }
      >
        {manuscriptToolboxInner}
      </TooltipGuide>
    ) : isGuestBrowseActive() && guestWorkGuide.showDirectWorkToolboxGuide ? (
      <TooltipGuide
        storageKey={guestWorkGuide.storageKey(
          WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX,
        )}
        placement="bottom"
        bubbleType="left"
        useFixedLayer
        alignToBubble={WORK_GUIDE_5_ALIGN}
        bubbleGuideStep="5"
        offsetX={0}
        offsetY={0}
        pinned={guestWorkGuide.pinAll}
        showConfirm
        message={<guideMessages.DirectWorkToolboxMessage />}
        onDismiss={() => {
          guestWorkGuide.dismiss(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX);
          switchTab('consistency');
        }}
      >
        {manuscriptToolboxInner}
      </TooltipGuide>
    ) : (
      manuscriptToolboxInner
    );

  const auxiliaryCriteriaEl = (
    <AuxiliaryVerbCriteriaSection
      customRules={customRules}
      onApplyRules={applyUnifyFindRules}
      headingNumber={4}
      auxiliaryVerbGuide={
        guestWorkGuide.showAuxiliaryVerbGuide
          ? {
              storageKey: guestWorkGuide.storageKey(
                WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO,
              ),
              alignToBubbleChain: WORK_GUIDE_5_ALIGN_CHAIN,
              pinned: guestWorkGuide.pinAll,
              showConfirm: !isGuestBrowseActive(),
              message: <guideMessages.AuxiliaryVerbMessage />,
              onDismiss: () =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO),
            }
          : null
      }
    />
  );

  const spellingRunRowEl = (
    <div
      className="spelling-tab-layout__run-row"
      data-work-guide-step="2"
    >
      <div className="spelling-tab-layout__run-row-actions">
        <PanelSectionRunButton
          label="다시 검수"
          onClick={handleSpellingRecheckFromScratch}
          disabled={
            pdf.pageTexts.length === 0 ||
            !(ruleCheck.spellingCheckDone || allCheckRanAny) ||
            pdf.isProcessing ||
            checkSessionBlocked
          }
          isProcessing={pdf.isProcessing}
          processingLabel={CHECK_BUSY_ELLIPSIS}
        />
      </div>
      {spellingExportEnabled ? (
        <div className="spelling-tab-layout__run-row-actions--export">
          {isGuestBrowseActive() && guestWorkGuide.showRuleSetSaveGuide ? (
            <TooltipGuide
              storageKey={guestWorkGuide.storageKey(
                WORK_GUIDE_KEYS.RULE_SET_SAVE,
              )}
              placement="bottom"
              bubbleType="left"
              useFixedLayer
              alignToBubble={WORK_GUIDE_6_ALIGN}
              bubbleGuideStep="6"
              offsetX={0}
              offsetY={0}
              pinned={guestWorkGuide.pinAll}
              showConfirm
              message={<guideMessages.RuleSetSaveMessage />}
              onDismiss={() =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.RULE_SET_SAVE)
              }
            >
              <button
                type="button"
                className="btn-add panel-section-run-btn btn-export-results"
                data-work-guide="spelling-export"
                onClick={() => void handleResultsDownload('spelling')}
                disabled={
                  !(
                    ruleCheck.spellingCheckDone ||
                    allCheckRanAny ||
                    manuscript.manualGroups.length > 0
                  ) || proofreadPdfBusy
                }
                title="엑셀·디자인용 PDF 중 형식을 골라 받습니다"
              >
                {proofreadPdfBusy
                  ? 'PDF 만드는 중…'
                  : '결과 파일 다운로드'}
              </button>
            </TooltipGuide>
          ) : (
            <button
              type="button"
              className="btn-add panel-section-run-btn btn-export-results"
              data-work-guide="spelling-export"
              onClick={() => void handleResultsDownload('spelling')}
              disabled={
                !(
                  ruleCheck.spellingCheckDone ||
                  allCheckRanAny ||
                  manuscript.manualGroups.length > 0
                ) || proofreadPdfBusy
              }
              title="엑셀·디자인용 PDF 중 형식을 골라 받습니다"
            >
              {proofreadPdfBusy
                ? 'PDF 만드는 중…'
                : '결과 파일 다운로드'}
            </button>
          )}
        </div>
      ) : null}
      <div className="spelling-tab-layout__run-row-actions spelling-tab-layout__run-row-actions--end">
        <span
          className="spelling-tab-layout__criteria-run-wrap"
          data-work-guide-criteria-run
        >
          {guestWorkGuide.showSpellingStartCheckGuide ? (
            <TooltipGuide
              storageKey={guestWorkGuide.storageKey(
                WORK_GUIDE_KEYS.SPELLING_START_CHECK,
              )}
              placement="bottom"
              bubbleType="left"
              useFixedLayer
              offsetX={0}
              offsetY={0}
              alignToBubble={
                isGuestBrowseActive()
                  ? WORK_GUIDE_2_ALIGN
                  : WORK_GUIDE_MEMBER_1_ALIGN
              }
              bubbleGuideStep={isGuestBrowseActive() ? '2' : '1c'}
              pinned={guestWorkGuide.pinAll}
              showConfirm={!isGuestBrowseActive()}
              message={<guideMessages.SpellingStartCheckMessage />}
              onDismiss={() =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.SPELLING_START_CHECK)
              }
            >
              <span className="guide-auto-click-wrap">
                <PanelSectionRunButton
                  label="기준 검수"
                  className="panel-section-run-btn--primary"
                  onClick={handleCriteriaSpellingCheck}
                  disabled={criteriaRunBlocked}
                  isProcessing={criteriaRunChecking}
                  processingLabel={CHECK_BUSY_ELLIPSIS}
                  title={criteriaRunDisabledReason || undefined}
                />
              </span>
            </TooltipGuide>
          ) : (
            <PanelSectionRunButton
              label="기준 검수"
              className="panel-section-run-btn--primary"
              onClick={handleCriteriaSpellingCheck}
              disabled={criteriaRunBlocked}
              isProcessing={criteriaRunChecking}
              processingLabel={CHECK_BUSY_ELLIPSIS}
              title={criteriaRunDisabledReason || undefined}
            />
          )}
        </span>
        {guestCriteriaHand ? (
          <GuideClickHand active={guestGuideHandActive} align="label-gap" />
        ) : null}
        {!isGuestBrowseActive() && guestWorkGuide.showLeftCriteriaGuide ? (
          <GuideClickHand
            active
            anchorSelector='[data-work-guide="criteria-tip"]'
            align="center"
          />
        ) : null}
        {guestWorkGuide.showFirstResultGuide &&
        guestNextGuideReady &&
        (!guestBrowseAutoRunsCriteriaCheck() || !guestPdfTipOpened) ? (
          <div className="work-guide-step-2">
            <TooltipGuide
              storageKey={guestWorkGuide.storageKey(WORK_GUIDE_KEYS.FIRST_RESULT)}
              placement="left"
              bubbleType="left"
              useFixedLayer
              alignToBubbleChain={WORK_GUIDE_3_ALIGN_CHAIN}
              bubbleGuideStep="3"
              offsetX={0}
              offsetY={0}
              pinned={guestWorkGuide.pinAll}
              showConfirm
              message={<guideMessages.FirstResultMessage />}
              onDismiss={() =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.FIRST_RESULT)
              }
            >
              <span
                className="work-guide-anchor work-guide-anchor--guide-result"
                aria-hidden
              />
            </TooltipGuide>
            {guestResultGuideActive ? (
              <GuideClickHand
                active
                anchorSelector="[data-work-guide-pdf-highlight]"
                align="center"
              />
            ) : null}
          </div>
        ) : null}
        {isGuestBrowseActive() && guestWorkGuide.showConsistencyGuide ? (
          <div className="work-guide-step-4">
            <TooltipGuide
              storageKey={guestWorkGuide.storageKey(
                WORK_GUIDE_KEYS.CONSISTENCY_INTRO,
              )}
              placement="right"
              bubbleType="left"
              useFixedLayer
              alignToBubble={WORK_GUIDE_4_ALIGN}
              bubbleGuideStep="4"
              offsetX={0}
              offsetY={0}
              pinned={guestWorkGuide.pinAll}
              showConfirm
              message={<guideMessages.ConsistencyIntroMessage />}
              onDismiss={() =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)
              }
            >
              <span
                className="work-guide-anchor work-guide-anchor--unify-folder"
                aria-hidden
              />
            </TooltipGuide>
          </div>
        ) : null}
        <GuideClickHand
          active={
            guestBrowseAutoRunsCriteriaCheck() &&
            guestWorkGuide.showFirstResultGuide &&
            guestPdfTipOpened
          }
          anchorSelector='[data-work-guide="pdf-tip-confirm"]'
        />
      </div>
    </div>
  );

  const greetingInner = guestBrowseHidesGreetingText() ? null : (
    <>
      {greetingName && activeSavedRuleSetNameDisplay ? (
        <>
          <span className="pdf-work-pane__greeting-name">{greetingName}</span>
          님{' '}
          <span className="pdf-work-pane__greeting-criteria">
            {formatProjectDialogLabel(activeSavedRuleSetNameDisplay)}
          </span>{' '}
          프로젝트를 진행중입니다
        </>
      ) : greetingName ? (
        <>
          <span className="pdf-work-pane__greeting-name">{greetingName}</span>
          님 안녕하세요
        </>
      ) : (
        '안녕하세요'
      )}
    </>
  );

  const greetingClassName = `pdf-work-pane__greeting${
    greetingName && activeSavedRuleSetNameDisplay
      ? ' pdf-work-pane__greeting--active-project'
      : ''
  }`;

  const greetingAnchor = (
    <span className="work-guide-anchor work-guide-anchor--greeting">
      <p className={greetingClassName}>{greetingInner}</p>
    </span>
  );

  const greetingParagraph =
    !isGuestBrowseActive() && guestWorkGuide.showRuleSetSaveGuide ? (
      <TooltipGuide
        storageKey={guestWorkGuide.storageKey(WORK_GUIDE_KEYS.RULE_SET_SAVE)}
        placement="bottom"
        bubbleType="left"
        useFixedLayer
        alignToBubble={WORK_GUIDE_EXPORT_ALIGN}
        bubbleGuideStep="6"
        offsetX={0}
        offsetY={0}
        pinned={guestWorkGuide.pinAll}
        showConfirm
        message={<guideMessages.RuleSetSaveMessage />}
        onDismiss={() => guestWorkGuide.dismiss(WORK_GUIDE_KEYS.RULE_SET_SAVE)}
      >
        {greetingAnchor}
      </TooltipGuide>
    ) : !isGuestBrowseActive() && guestWorkGuide.showConsistencyGuide ? (
      <TooltipGuide
        storageKey={guestWorkGuide.storageKey(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)}
        placement="bottom"
        bubbleType="left"
        useFixedLayer
        alignToBubble={{
          selector: '.work-guide-anchor--greeting',
          leftFromTargetLeft: 0,
          topFromTargetTop: 120,
        }}
        bubbleGuideStep="4"
        offsetX={0}
        offsetY={8}
        pinned={guestWorkGuide.pinAll}
        showConfirm
        message={<guideMessages.ConsistencyIntroMessage />}
        onDismiss={() =>
          guestWorkGuide.dismiss(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)
        }
      >
        {greetingAnchor}
      </TooltipGuide>
    ) : !isGuestBrowseActive() &&
      guestWorkGuide.showConsistencyUnifyPinGuide ? (
      <TooltipGuide
        storageKey={guestWorkGuide.storageKey(
          WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN,
        )}
        placement="bottom"
        bubbleType="left"
        useFixedLayer
        alignToBubble={WORK_GUIDE_UNIFY_PIN_MEMBER_ALIGN}
        bubbleGuideStep="4b"
        offsetX={0}
        offsetY={8}
        pinned={guestWorkGuide.pinAll}
        showConfirm
        message={<guideMessages.ConsistencyUnifyPinMessage />}
        onDismiss={() =>
          guestWorkGuide.dismiss(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN)
        }
      >
        {greetingAnchor}
      </TooltipGuide>
    ) : (
      greetingAnchor
    );

  return (
    <div className="layout-main">
      <div className="layout-main__workspace">
      <aside
        className={[
          'panel-left',
          `panel-left--${workTab}`,
          guestWorkGuide.workGuideOpen ? 'panel-left--work-guide' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={panelStyle}
      >
        <header className="panel-header panel-header--tabs">
          <div className="panel-header-toolbar">
            <CriteriaHoverTip tip="홈 화면으로">
              <button
                type="button"
                className="btn-ghost btn-ghost--compact panel-header-home"
                onClick={() => void openWelcomeGuarded()}
                aria-label="홈 화면으로"
              >
                <House size={18} />
              </button>
            </CriteriaHoverTip>
            {guestBrowseHidesProjectSaveUi() ? null : (
            <div className="panel-left__criteria-save">
              <div
                className="panel-left__criteria-picker"
                ref={criteriaPickerRef}
              >
                <label className="sr-only" htmlFor="panel-left-criteria-name">
                  프로젝트 이름
                </label>
                <div className="panel-left__criteria-picker-field">
                  <input
                    id="panel-left-criteria-name"
                    type="text"
                    className="panel-left__criteria-name"
                    value={criteriaNameInput}
                    onChange={(event) =>
                      setCriteriaNameInput(event.target.value)
                    }
                    onFocus={() => {
                      if (projectPickerRuleSets.length > 0) {
                        setCriteriaPickerOpen(true);
                      }
                    }}
                    placeholder="프로젝트 이름"
                    maxLength={60}
                    autoComplete="off"
                    disabled={criteriaSavePending}
                    role="combobox"
                    aria-expanded={criteriaPickerOpen}
                    aria-controls="panel-left-criteria-picker-list"
                    aria-autocomplete="list"
                  />
                  <button
                    type="button"
                    className="panel-left__criteria-picker-toggle"
                    aria-label="저장한 기준 목록 열기"
                    aria-expanded={criteriaPickerOpen}
                    aria-controls="panel-left-criteria-picker-list"
                    disabled={projectPickerRuleSets.length === 0}
                    onClick={() => setCriteriaPickerOpen((open) => !open)}
                  >
                    <ChevronDown size={16} aria-hidden />
                  </button>
                </div>
                {criteriaPickerOpen && projectPickerRuleSets.length > 0 ? (
                  <ul
                    id="panel-left-criteria-picker-list"
                    className="panel-left__criteria-picker-menu custom-scrollbar"
                    role="listbox"
                    aria-label="저장한 기준"
                  >
                    {projectPickerRuleSets.map((set) => {
                      const isActive = set.id === activeSetId;
                      const label = (set.name || '이름 없는 기준').trim();
                      const savedLabel = formatRuleSetSavedDate(set.savedAt);
                      return (
                        <li
                          key={set.id}
                          role="presentation"
                          className="panel-left__criteria-picker-item"
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            className={`panel-left__criteria-picker-option${isActive ? ' panel-left__criteria-picker-option--active' : ''}`}
                            onClick={() => selectSavedCriteria(set)}
                          >
                            <span className="panel-left__criteria-picker-option-name">
                              {label}
                            </span>
                            {savedLabel ? (
                              <span className="panel-left__criteria-picker-option-date">
                                {savedLabel}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
              <div className="panel-left__criteria-actions">
                <CriteriaHoverTip
                  tip={criteriaSavePending ? '저장 중…' : '프로젝트 저장'}
                >
                  {isGuestBrowseActive() &&
                  guestWorkGuide.showProjectSaveGuide ? (
                    <TooltipGuide
                      storageKey={guestWorkGuide.storageKey(
                        WORK_GUIDE_KEYS.PROJECT_SAVE,
                      )}
                      placement="bottom"
                      bubbleType="left"
                      useFixedLayer
                      alignToBubble={WORK_GUIDE_7_ALIGN}
                      bubbleGuideStep="7"
                      offsetX={0}
                      offsetY={8}
                      pinned={guestWorkGuide.pinAll}
                      showConfirm
                      confirmLabel="끝내기"
                      message={<guideMessages.ProjectSaveMessage />}
                      onDismiss={() => {
                        guestWorkGuide.dismiss(WORK_GUIDE_KEYS.PROJECT_SAVE);
                        trackGuestBrowseCompleted();
                      }}
                    >
                      <button
                        type="button"
                        className="panel-left__save-rules"
                        data-work-guide="save-rules"
                        onClick={() => {
                          void handleSaveCriteria();
                        }}
                        disabled={criteriaSavePending}
                        aria-busy={criteriaSavePending}
                        aria-label={
                          criteriaSavePending
                            ? '프로젝트 저장 중'
                            : '프로젝트 저장'
                        }
                      >
                        {criteriaSavePending ? (
                          <Loader2
                            size={16}
                            aria-hidden
                            className="panel-left__save-rules-spinner"
                          />
                        ) : (
                          <Save size={16} aria-hidden />
                        )}
                      </button>
                    </TooltipGuide>
                  ) : (
                    <button
                      type="button"
                      className="panel-left__save-rules"
                      data-work-guide="save-rules"
                      onClick={() => {
                        if (guestWorkGuide.showRuleSetSaveGuide) {
                          guestWorkGuide.dismiss(WORK_GUIDE_KEYS.RULE_SET_SAVE);
                        }
                        void handleSaveCriteria();
                      }}
                      disabled={criteriaSavePending}
                      aria-busy={criteriaSavePending}
                      aria-label={
                        criteriaSavePending
                          ? '프로젝트 저장 중'
                          : '프로젝트 저장'
                      }
                    >
                      {criteriaSavePending ? (
                        <Loader2
                          size={16}
                          aria-hidden
                          className="panel-left__save-rules-spinner"
                        />
                      ) : (
                        <Save size={16} aria-hidden />
                      )}
                    </button>
                  )}
                </CriteriaHoverTip>
                <CriteriaHoverTip tip="프로젝트 삭제">
                  <button
                    type="button"
                    className="panel-left__delete-rules"
                    onClick={() => handleDeleteCriteria(activeSetId)}
                    aria-label="프로젝트 삭제"
                    disabled={!activeRuleSet?.savedAt}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </CriteriaHoverTip>
                <CriteriaHoverTip tip="프로젝트 관리">
                  <button
                    type="button"
                    className="panel-left__open-projects"
                    onClick={() => {
                      if (isGuestEntryActive()) return;
                      onOpenMyPageWindow('projects');
                    }}
                    aria-label="프로젝트 관리"
                  >
                    <Inbox size={16} aria-hidden />
                  </button>
                </CriteriaHoverTip>
              </div>
            </div>
            )}
          </div>
          <nav className="work-tabs" aria-label="검수 종류">
            <button
              type="button"
              className={`work-tab work-tab--spelling ${workTab === 'spelling' ? 'active' : ''}`}
              data-work-guide="auto-check-tab"
              onClick={() => switchTab('spelling')}
            >
              자동 검수
            </button>
            <button
              type="button"
              className={`work-tab work-tab--consistency ${workTab === 'consistency' ? 'active' : ''}`}
              data-work-guide="direct-edit-tab"
              onClick={() => switchTab('consistency')}
            >
              직접 편집
            </button>
          </nav>
        </header>

        <div
          className={spellingTabLayoutClassName}
          hidden={workTab !== 'spelling'}
          aria-hidden={workTab !== 'spelling'}
        >
            <div className="panel-left-work-scroll spelling-tab-scroll custom-scrollbar">
              {spellingRunRowEl}
              {showSpellingResultsSlot ? (
                <div className="spelling-tab-scroll__results">
                  {spellingResultsPanel}
                </div>
              ) : criteriaRunChecking && ruleCheck.allCheckTimeline ? (
                <AllCheckProgressReveal
                  steps={ruleCheck.allCheckTimeline.steps}
                  statuses={ruleCheck.allCheckTimeline.statuses}
                  counts={{
                    spelling: spellingFindingsByCategory.spelling,
                    loanword: spellingFindingsByCategory.loanword,
                    caution: spellingFindingsByCategory.editorReview,
                    auxiliary: consistencyFindingsByType.bonBojo,
                    unify: unifyFindStats.itemCount,
                  }}
                />
              ) : !tabCheckDone ? (
                !isGuestBrowseActive() &&
                guestWorkGuide.showLeftCriteriaGuide ? (
                  <TooltipGuide
                    storageKey={guestWorkGuide.storageKey(
                      WORK_GUIDE_KEYS.LEFT_CRITERIA,
                    )}
                    placement="right"
                    bubbleType="left"
                    useFixedLayer
                    offsetX={8}
                    offsetY={0}
                    bubbleGuideStep="1"
                    pinned={guestWorkGuide.pinAll}
                    showConfirm
                    message={<guideMessages.LeftCriteriaMessage />}
                    onDismiss={() =>
                      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.LEFT_CRITERIA)
                    }
                  >
                    <div className="work-guide-criteria-anchor">
                      <ResizableBuiltinSpelling
                        builtInEnabled={builtInEnabled}
                        onBuiltInToggle={onBuiltInToggle}
                        onBuiltInSetAll={onBuiltInSetAll}
                        cautionEnabled={cautionEnabled}
                        onCautionToggle={onCautionToggle}
                        onCautionSetAll={onCautionSetAll}
                        spacingFolderEnabled={spacingFolderEnabled}
                        onSpacingFolderToggle={onSpacingFolderToggle}
                        onSpacingFolderSetAll={onSpacingFolderSetAll}
                        fillPanel
                        guideSpotlight
                        afterCaution={auxiliaryCriteriaEl}
                      />
                    </div>
                  </TooltipGuide>
                ) : (
                  <ResizableBuiltinSpelling
                    builtInEnabled={builtInEnabled}
                    onBuiltInToggle={onBuiltInToggle}
                    onBuiltInSetAll={onBuiltInSetAll}
                    cautionEnabled={cautionEnabled}
                    onCautionToggle={onCautionToggle}
                    onCautionSetAll={onCautionSetAll}
                    spacingFolderEnabled={spacingFolderEnabled}
                    onSpacingFolderToggle={onSpacingFolderToggle}
                    onSpacingFolderSetAll={onSpacingFolderSetAll}
                    fillPanel
                    guideSpotlight={
                      !isGuestBrowseActive() &&
                      guestWorkGuide.showSpellingStartCheckGuide
                    }
                    afterCaution={auxiliaryCriteriaEl}
                  />
                )
              ) : null}
              {isUnifyCandidateFindEnabled() ? (
                // 검수 뒤에는 이번 검수에 넣은 묶음만 보인다. ⑤를 빼고 돌렸으면 숨기되, 찾기 실행 함수가 등록돼 있어야 하므로 내리지 않는다.
                // 검수 중 ⑤는 AllCheckProgressReveal에 두고, 여기는 기준/결과 칸용으로만 둔다.
                <div
                  hidden={
                    criteriaRunChecking ||
                    (tabCheckDone && !lastRunIncludesUnify)
                  }
                >
                <ResultsCategoryFolder
                  id="unifyFind"
                  detailsId="all-check-unify-find"
                  className="all-check-unify-find"
                  number={ALL_CHECK_TIMELINE_STEPS[4].number}
                  label={
                    unifyAllCheckResultOpen ? (
                      '표기 통일'
                    ) : (
                      <>
                        표기 통일
                        <span
                          className="loanword-converter__free-badge"
                          aria-label="추천"
                        >
                          BEST
                        </span>
                      </>
                    )
                  }
                  selectAll={
                    <label
                      className="results-category__select-all"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={unifyHeaderAllVisible}
                        onChange={() => {
                          const next = !unifyHeaderAllVisible;
                          setUnifyHeaderAllVisible(next);
                          unifyHeaderToggleRef.current?.(next);
                        }}
                        aria-label="표기 통일 PDF 표시"
                      />
                    </label>
                  }
                  meta={
                    unifyAllCheckResultOpen ? (
                      <ResultsCategoryMeta
                        findings={
                          <span
                            className="result-findings-count-circle results-category__findings"
                            aria-label={`${unifyFindStats.itemCount}세트`}
                          >
                            {unifyFindStats.itemCount}
                          </span>
                        }
                      />
                    ) : (
                      <ResultsCategoryWaitingMeta>
                        명사 · 단위명사
                      </ResultsCategoryWaitingMeta>
                    )
                  }
                >
                  <UnifyCandidateFindPanel
                    headerSelectAllToggleRef={unifyHeaderToggleRef}
                    inResultsSlot={unifyAllCheckResultOpen}
                    onListStats={setUnifyFindStats}
                    restoredResult={unifyResultSnapshot}
                    onResultSnapshot={handleUnifyResultSnapshot}
                    hasPdf={pdf.pageTexts.length > 0}
                    pageTexts={pdf.pageTexts}
                    isProcessing={pdf.isProcessing}
                    customRules={customRules}
                    onApplyRules={applyUnifyFindRules}
                    consistencyDecisions={consistencyDecisions}
                    decisionByUid={decisionByUid}
                    authUid={authUid}
                    authEmail={authEmail}
                    onBetaQuotaConsumed={() => void betaQuota.refresh()}
                    checkQuotaBlocked={checkSessionBlocked}
                    currentPage={pdf.currentPage}
                    selectedInstance={ruleCheck.consistencySelected}
                    onSelectInstance={(inst) => {
                      setConsistencyFocus('rules');
                      setLastConsistencyPane('rules');
                      ruleCheck.selectInstance(inst, 'consistency', {
                        deferPage: true,
                      });
                    }}
                    onListReady={({
                      clusters,
                      chosenByKey,
                      hiddenKeys,
                      focusInst,
                      previewOnly,
                    }) => {
                      if (!previewOnly) {
                        setUnifyListClusters(
                          Array.isArray(clusters) ? clusters : [],
                        );
                      }
                      const page =
                        focusInst?.pageNum != null
                          ? Number(focusInst.pageNum)
                          : pdf.currentPage;
                      unifyPreviewPublish(
                        page,
                        clusters,
                        chosenByKey,
                        hiddenKeys,
                      );
                      if (focusInst) {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectInstance(focusInst, 'consistency', {
                          deferPage: true,
                        });
                      }
                      if (
                        !previewOnly &&
                        onTouchActiveProjectContext &&
                        activeRuleSet?.savedAt
                      ) {
                        const unifyFindings = countUnifyClusterFindings(
                          clusters,
                          hiddenKeys,
                        );
                        // 자동 검수 안에서 돈 ⑤는 자동 검수 한 줄에 합친다(이력 두 줄 방지).
                        if (allCheckRunningRef.current) {
                          allCheckUnifyFindingsRef.current = unifyFindings;
                          return;
                        }
                        const patch = buildProjectContextWorkPatch({
                          pdfFileName: pdf.pdfFileName,
                          pdfPageCount: pdf.pdf?.numPages,
                          pdfSizeBytes: pdf.pdfByteLength,
                          consistencyCheckDone: true,
                          consistencyFindingCount: unifyFindings,
                          consistencyUnifyCount: unifyFindings,
                          consistencyFindCount: 0,
                          consistencyCommonStringCount: 0,
                          bonBojoFindingCount: 0,
                        });
                        if (patch) {
                          onTouchActiveProjectContext({
                            ...patch,
                            commitWorkHistory: true,
                          });
                        }
                      }
                    }}
                    onChosenChange={unifyPreviewRemap}
                    onApplyChosenToManualList={
                      manuscript.addUnifyChosenToManualList
                    }
                    manualListCount={manuscript.manualGroups.length}
                    onPreviewClear={unifyPreviewClear}
                    onPreviewHiddenChange={unifyPreviewSetHidden}
                    formatPageLabel={formatMatchLabel}
                    onFindButtonClick={handleConsistencyUnifyAddGuideClick}
                    seriesSpacingGuideAttr={
                      guestWorkGuide.showConsistencyUnifyPinGuide &&
                      unifyPreviewActive
                        ? 'unify-series-spacing'
                        : undefined
                    }
                    onSeriesSpacingGuideSelect={
                      handleConsistencyUnifySeriesSpacingGuide
                    }
                  />
                </ResultsCategoryFolder>
                </div>
              ) : null}
              {tocBodyCheckEnabled ? (
                <TocBodySetupPanel
                  textareaRows={7}
                  tocBodyText={tocBodyText}
                  onTocBodyTextChange={onTocBodyTextChange}
                  tocBodyExcludePages={tocBodyExcludePages}
                  onTocBodyExcludePagesChange={onTocBodyExcludePagesChange}
                  tocBodyTotalPages={tocBodyTotalPages}
                  onTocBodyTotalPagesChange={onTocBodyTotalPagesChange}
                  tocBodyStartPage={tocBodyStartPage}
                  onTocBodyStartPageChange={onTocBodyStartPageChange}
                  printedPagesActive={pageDisplay.active}
                  currentSystemPage={pdf.currentPage}
                  currentPrintedLabel={formatMatchLabel(pdf.currentPage)}
                  previewPrintedLabel={
                    pageDisplay.active
                      ? formatJumpText(pdf.currentPage)
                      : formatMatchPreview(pdf.currentPage)
                  }
                  twoPageLayout={twoPage.layout}
                  firstPageSingle={pageDisplay.firstPageSingle}
                  onFirstPageSingleChange={pageDisplay.setFirstPageSingle}
                  onCalibrateFromInput={handleCalibrateFromInput}
                  onRunCheck={async () => {
                    tocCheck.clearTocCheckState();
                    setConsistencyFocus('toc');
                    setLastConsistencyPane('toc');
                    await tocCheck.runCheck();
                  }}
                  hasPdf={pdf.pageTexts.length > 0}
                  isProcessing={pdf.isProcessing}
                  checkQuotaBlocked={checkSessionBlocked}
                >
                  {showTocResultsPanel && tocCheck.editorialSheet?.rows?.length ? (
                    <EditorialSheetGrid
                      sheet={tocCheck.editorialSheet}
                      issues={tocCheck.results}
                      activeFilePage={pdf.currentPage}
                      facingFilePage={facingPageNum}
                      onSelectPrintPage={(printPage) => {
                        const index = tocCheck.editorialSheet?.index;
                        const filePage = index
                          ? filePageForPrint(index, printPage)
                          : null;
                        if (filePage != null) {
                          pdf.setCurrentPage(filePage);
                        }
                      }}
                    />
                  ) : null}
                  {showTocResultsPanel ? (
                    <TocBodyResultsPanel
                      sections={tocBodyResultSections}
                      currentPage={pdf.currentPage}
                      isGroupVisible={tocCheck.isGroupVisible}
                      onToggleVisibility={tocCheck.toggleGroupVisibility}
                      {...tocInstanceVisibilityProps}
                      isSameGroupAsSelected={tocCheck.isGroupSelected}
                      selectedInstance={tocCheck.selected}
                      onSelectGroup={(group) => {
                        setConsistencyFocus('toc');
                        setLastConsistencyPane('toc');
                        tocCheck.selectGroup(group);
                      }}
                      onSelectPageInGroup={(pageNum, instances) => {
                        setConsistencyFocus('toc');
                        setLastConsistencyPane('toc');
                        tocCheck.selectPageInGroup(pageNum, instances);
                      }}
                      formatPageLabel={formatMatchLabel}
                      canOpenTocPagesWindow={
                        parseTocBodyExcludePages(tocBodyExcludePages).size >
                          0 &&
                        Boolean(pdf.pdfBufferRef?.current || pdf.pdf)
                      }
                      onOpenTocPagesWindow={async () => {
                        const result = await openTocPagesInNewWindow(
                          async () =>
                            pdf.pdfBufferRef?.current ??
                            (pdf.pdf ? await pdf.pdf.getData() : null),
                          pdf.pageTexts,
                          tocBodyExcludePages,
                          formatMatchLabel,
                        );
                        if (!result.ok) {
                          await showAppAlert({
                            title: '목차 페이지 새 창 보기',
                            message: result.reason,
                          });
                        }
                      }}
                    />
                  ) : null}
                </TocBodySetupPanel>
              ) : (
                <section
                  className="consistency-section-box consistency-toc-section consistency-toc-section--disabled"
                  aria-labelledby="consistency-toc-heading"
                >
                  <p
                    id="consistency-toc-heading"
                    className="printed-page-setup__title consistency-panel-section-title panel-criteria-heading"
                  >
                    편집배열표 & 목차 - 본문 일치 확인
                    <span className="consistency-toc-section__dev-badge">개발중</span>
                  </p>
                  <p className="hint consistency-toc-section__hint">
                    열심히 준비하고 있어요 · ฅ•ω•ฅ
                  </p>
                </section>
              )}
            </div>
          </div>

        <div
          className="panel-left-work-scroll custom-scrollbar"
          hidden={workTab !== 'consistency'}
          aria-hidden={workTab !== 'consistency'}
        >
            {spellingCalibrationEl}
            <div
              className="consistency-rules-scroll custom-scrollbar"
            >
              <ConsistencyPanel
                  showFindPanel={false}
                  showAuxiliaryPanel={false}
                  onFindRun={handleRunDirectWorkLiteralFind}
                  onUnifyFindRun={handleRunDirectWorkUnifyFind}
                  unifyResults={
                    <CheckResultsPanel
                      embedded
                      entries={directWorkUnifyEntries}
                      viewSource="consistency"
                      currentPage={pdf.currentPage}
                      activeGroup={ruleCheck.consistencyActiveGroup}
                      totalFindings={countTabTotalFindings(
                        directWorkUnifyEntries,
                      )}
                      ruleCount={directWorkUnifyEntries.length}
                      spellingCheckDone={ruleCheck.consistencyCheckDone}
                      isGroupVisible={ruleCheck.isGroupVisible}
                      onToggleVisibility={ruleCheck.toggleResultVisibility}
                      {...ruleCheckInstanceVisibilityProps}
                      isSameGroupAsSelected={ruleCheck.isSameGroupAsSelected}
                      selectedInstance={ruleCheck.consistencySelected}
                      onSelectGroup={(group, source) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectGroup(group, source);
                      }}
                      onSelectPageInGroup={(pageNum, instances, source) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectPageInGroup(pageNum, instances, source);
                      }}
                      formatPageLabel={formatMatchLabel}
                      customRules={customRules}
                    />
                  }
                  findResults={
                    <CheckResultsPanel
                      embedded
                      entries={directWorkFindEntries}
                      viewSource="consistency"
                      currentPage={pdf.currentPage}
                      activeGroup={ruleCheck.consistencyActiveGroup}
                      totalFindings={countTabTotalFindings(
                        directWorkFindEntries,
                      )}
                      ruleCount={directWorkFindEntries.length}
                      spellingCheckDone={ruleCheck.consistencyCheckDone}
                      isGroupVisible={ruleCheck.isGroupVisible}
                      onToggleVisibility={ruleCheck.toggleResultVisibility}
                      {...ruleCheckInstanceVisibilityProps}
                      isSameGroupAsSelected={ruleCheck.isSameGroupAsSelected}
                      selectedInstance={ruleCheck.consistencySelected}
                      onSelectGroup={(group, source) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectGroup(group, source);
                      }}
                      onSelectPageInGroup={(pageNum, instances, source) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectPageInGroup(pageNum, instances, source);
                      }}
                      formatPageLabel={formatMatchLabel}
                      customRules={customRules}
                    />
                  }
                  findRunDisabled={
                    pdf.pageTexts.length === 0 ||
                    pdf.isProcessing ||
                    checkSessionBlocked
                  }
                  guideSpotlight={
                    !isGuestBrowseActive() && guestWorkGuide.showConsistencyGuide
                  }
                  auxiliaryVerbGuide={null}
                  consistencyUnifyPinGuide={null}
                  seriesSpacingGuideActive={
                    Boolean(
                      guestWorkGuide.showConsistencyUnifyPinGuide &&
                        unifyPreviewActive,
                    )
                  }
                  guidePinTailWord={
                    guestWorkGuide.showConsistencyUnifyPinGuide
                      ? GUEST_BROWSE_UNIFY_PIN_TAIL
                      : null
                  }
                  onGuidePinClick={handleConsistencyUnifyPinGuideClick}
                  onSeriesSpacingGuideSelect={
                    handleConsistencyUnifySeriesSpacingGuide
                  }
                  manualList={
                    <ManualListCard
                      manualGroups={manuscript.manualGroups}
                      layoutMarks={manuscript.layoutMarks}
                      tocGroups={tocCheck.results}
                      originGroups={[
                        ...(ruleCheck.spellingResults ?? []),
                        ...(ruleCheck.consistencyResults ?? []),
                      ]}
                      formatPageLabel={formatMatchLabel}
                      currentPage={pdf.currentPage}
                      selectedInstance={ruleCheck.selectedInstance}
                      onSelectInstance={(inst) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        manuscript.beginEditManual(inst);
                        ruleCheck.selectInstance(inst, 'spelling');
                      }}
                      onHighlightInstance={(inst) => {
                        setConsistencyFocus('rules');
                        setLastConsistencyPane('rules');
                        ruleCheck.selectInstance(inst, 'spelling');
                      }}
                      onSelectToc={(inst) => {
                        setConsistencyFocus('toc');
                        setLastConsistencyPane('toc');
                        tocCheck.selectInstance(inst);
                      }}
                      onGoToPage={(pageNum) => {
                        // 수정 리스트 조판 줄은 쪽만 옮긴다. 자동 검수 선택(ruleCheck.goToPage)은 건드리지 않는다.
                        if (!pdf.pdf) return;
                        pdf.setCurrentPage(clampPageNumber(pageNum, pdf.pdf.numPages));
                      }}
                      onRemoveManualInstance={manuscript.removeManual}
                      onRemoveLayoutMark={manuscript.removeLayoutMark}
                    />
                  }
                  onLiteralAddButtonClick={handleConsistencyLiteralAddGuideClick}
                  onUnifyAddButtonClick={handleConsistencyUnifyAddGuideClick}
                  customRules={customRules}
                  consistencyDecisions={consistencyDecisions}
                  decisionByUid={decisionByUid}
                  onCustomRulesChange={onCustomRulesChange}
                  globalExcludePhrases={globalExcludePhrases}
                  onGlobalExcludePhrasesChange={onGlobalExcludePhrasesChange}
                  builtInEnabled={builtInEnabled}
                  cautionEnabled={cautionEnabled}
                  hasPdf={pdf.pageTexts.length > 0}
                  pageTexts={pdf.pageTexts}
                  isProcessing={pdf.isProcessing}
                  checkQuotaBlocked={checkSessionBlocked}
                  authUid={authUid}
                  authEmail={authEmail}
                  onBetaQuotaConsumed={() => void betaQuota.refresh()}
                  currentPage={pdf.currentPage}
                  selectedInstance={ruleCheck.consistencySelected}
                  onSelectUnifyCandidateInstance={(inst) => {
                    setConsistencyFocus('rules');
                    setLastConsistencyPane('rules');
                    ruleCheck.selectInstance(inst, 'consistency', {
                      deferPage: true,
                    });
                  }}
                  onUnifyListReady={({
                    clusters,
                    chosenByKey,
                    hiddenKeys,
                    focusInst,
                    previewOnly,
                  }) => {
                    const page =
                      focusInst?.pageNum != null
                        ? Number(focusInst.pageNum)
                        : pdf.currentPage;
                    unifyPreviewPublish(
                      page,
                      clusters,
                      chosenByKey,
                      hiddenKeys,
                    );
                    if (focusInst) {
                      setConsistencyFocus('rules');
                      setLastConsistencyPane('rules');
                      ruleCheck.selectInstance(focusInst, 'consistency', {
                        deferPage: true,
                      });
                    }
                    // 표기 통일(추천 찾기) 버튼 완료도 작업 이력 1점
                    if (
                      !previewOnly &&
                      onTouchActiveProjectContext &&
                      activeRuleSet?.savedAt
                    ) {
                      const unifyFindings = countUnifyClusterFindings(
                        clusters,
                        hiddenKeys,
                      );
                      const patch = buildProjectContextWorkPatch({
                        pdfFileName: pdf.pdfFileName,
                        pdfPageCount: pdf.pdf?.numPages,
                        pdfSizeBytes: pdf.pdfByteLength,
                        consistencyCheckDone: true,
                        consistencyFindingCount: unifyFindings,
                        consistencyUnifyCount: unifyFindings,
                        consistencyFindCount: 0,
                        consistencyCommonStringCount: 0,
                        bonBojoFindingCount: 0,
                      });
                      if (patch) {
                        onTouchActiveProjectContext({
                          ...patch,
                          commitWorkHistory: true,
                        });
                      }
                    }
                  }}
                  onUnifyChosenChange={unifyPreviewRemap}
                  onApplyUnifyChosenToManualList={
                    manuscript.addUnifyChosenToManualList
                  }
                  onUnifyPreviewClear={unifyPreviewClear}
                  onUnifyPreviewHiddenChange={unifyPreviewSetHidden}
                  formatPageLabel={formatMatchLabel}
                />
            </div>
          </div>

      </aside>

      <div
        ref={handleRef}
        className="layout-col-resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={panelStyle.width}
        aria-valuemin={PANEL_LEFT_MIN_WIDTH}
        aria-valuemax={PANEL_LEFT_MAX_WIDTH}
        aria-label="좌우 패널 너비 조절"
        onPointerDown={startDrag}
      >
        <CriteriaHoverTip tip="드래그하여 너비 조절">
          <span className="layout-col-resize-grip" aria-hidden>
            ⋮
          </span>
        </CriteriaHoverTip>
      </div>

      <main className="panel-right">
        <div className="pdf-work-pane">
          <header className="pdf-work-pane__header">
            <div className="pdf-work-pane__topbar">
              <div className="pdf-work-pane__chrome-start">
                {pdf.pdf ? manuscriptToolboxEl : null}
              </div>
              {showPdfViewer ? (
                <div className="pdf-work-pane__zoom-axis">
                  <PdfZoomBar
                    zoomPercent={pdfZoom.zoomPercent}
                    canZoomIn={pdfZoom.canZoomIn}
                    canZoomOut={pdfZoom.canZoomOut}
                    onZoomIn={pdfZoom.zoomIn}
                    onZoomOut={pdfZoom.zoomOut}
                    onZoomPercentChange={pdfZoom.setZoomFromPercent}
                  />
                </div>
              ) : null}
              <GuideClickHand
                active={
                  guestWorkGuide.showConsistencyGuide &&
                  !consistencyGuideUnifyAddClicked
                }
                anchorSelector='[data-work-guide="unify-find"]'
              />
              <GuideClickHand
                active={
                  guestWorkGuide.showConsistencyUnifyPinGuide &&
                  unifyPreviewActive
                }
                anchorSelector='[data-work-guide="unify-series-spacing"]'
                align="center"
              />
              <GuideClickHand
                active={
                  isGuestBrowseActive() &&
                  guestWorkGuide.showConsistencyLiteralGuide &&
                  !consistencyGuideLiteralAddClicked
                }
                anchorSelector='[data-work-guide="literal-add"]'
              />
              <GuideClickHand
                active={guestWorkGuide.showAuxiliaryVerbGuide}
                anchorSelector='[data-work-guide="consistency-criteria-run"]'
              />
              <GuideClickHand
                active={
                  isGuestBrowseActive() && guestWorkGuide.showRuleSetSaveGuide
                }
                anchorSelector='[data-work-guide="consistency-export"]'
              />
              <GuideClickHand
                active={
                  !isGuestBrowseActive() && guestWorkGuide.showRuleSetSaveGuide
                }
                anchorSelector='[data-work-guide="save-rules"]'
                align="center"
              />
              <div className="pdf-work-pane__chrome-end">
              <div className="pdf-work-pane__header-meta">
                {showDecemberCouponNotice ? (
                  <p
                    className="pdf-work-pane__coupon-notice"
                    title={`${greetingName ? `${greetingName}님, ` : ''}검수 쿠폰이 반영중입니다`}
                  >
                    쿠폰 반영 중
                  </p>
                ) : null}
              </div>
              <div className="pdf-work-pane__topbar-actions">
                <span className="pdf-work-pane__aux-btn-wrap">
                  <CriteriaHoverTip tip="마이페이지">
                    <button
                      type="button"
                      className="pdf-work-pane__aux-btn pdf-work-pane__aux-btn--icon"
                      aria-label="마이페이지"
                      onClick={() => {
                        if (isGuestEntryActive()) return;
                        rewardNotice.dismiss();
                        onOpenMyPageWindow();
                      }}
                    >
                      <UserRound size={16} aria-hidden />
                    </button>
                  </CriteriaHoverTip>
                  {rewardNotice.visible ? (
                    <span
                      className="pdf-work-pane__aux-notice"
                      aria-label="새 배지 확인"
                    />
                  ) : null}
                </span>
                <CriteriaHoverTip tip="새 업로드">
                  <button
                    type="button"
                    className="pdf-work-pane__aux-btn pdf-work-pane__aux-btn--icon"
                    aria-label="새 업로드"
                    onClick={() => {
                      // 둘러보기(배포): 로그인 안내 / 로컬 DEV·로그인: 작업 종료 확인 후 대기 화면
                      if (isGuestEntryActive()) {
                        void showAppAlert({
                          message: GUEST_ENTRY_OWN_FILE_MESSAGE,
                        });
                        return;
                      }
                      if (
                        isGuestBrowseActive() &&
                        !guestBrowseAllowsLocalDevExtras()
                      ) {
                        void showAppAlert({
                          message: '로그인 후 새 업로드를 이용할 수 있습니다',
                        });
                        return;
                      }
                      void handleEndWorkGuarded();
                    }}
                  >
                    <FilePlus size={16} aria-hidden />
                  </button>
                </CriteriaHoverTip>
                {!isGuestBrowseActive() && guestWorkGuide.showWorkExitGuide ? (
                  <TooltipGuide
                    storageKey={guestWorkGuide.storageKey(WORK_GUIDE_KEYS.WORK_EXIT)}
                    placement="bottom"
                    bubbleType="left"
                    useFixedLayer
                    alignToBubble={WORK_GUIDE_MEMBER_EXIT_ALIGN}
                    bubbleGuideStep="7"
                    offsetX={0}
                    offsetY={8}
                    pinned={guestWorkGuide.pinAll}
                    showConfirm
                    message={<guideMessages.WorkExitMessage />}
                    onDismiss={() => {
                      guestWorkGuide.dismiss(WORK_GUIDE_KEYS.WORK_EXIT);
                    }}
                  >
                    <span className="work-guide-anchor work-guide-anchor--logout">
                      <CriteriaHoverTip tip="메인 화면으로">
                        <button
                          type="button"
                          className="pdf-work-pane__aux-btn pdf-work-pane__aux-btn--icon"
                          aria-label="메인 화면으로"
                          onClick={() => {
                            void logoutGuarded();
                          }}
                        >
                          <LogOut size={16} aria-hidden />
                        </button>
                      </CriteriaHoverTip>
                    </span>
                  </TooltipGuide>
                ) : (
                  <span className="work-guide-anchor work-guide-anchor--logout">
                    <CriteriaHoverTip
                      tip={
                        isGuestBrowseActive() ||
                        isGuestEntryActive() ||
                        authUid
                          ? '로그아웃'
                          : '메인 화면으로'
                      }
                    >
                      <button
                        type="button"
                        className="pdf-work-pane__aux-btn pdf-work-pane__aux-btn--icon"
                        aria-label={
                          isGuestBrowseActive() ||
                          isGuestEntryActive() ||
                          authUid
                            ? '로그아웃'
                            : '메인 화면으로'
                        }
                        onClick={() => {
                          void logoutGuarded();
                        }}
                      >
                        <LogOut size={16} aria-hidden />
                      </button>
                    </CriteriaHoverTip>
                  </span>
                )}
                {feedbackThankYouOpen ? (
                  <TooltipGuide
                    storageKey={guestWorkGuide.storageKey(
                      WORK_GUIDE_KEYS.FEEDBACK_QUOTA_THANK,
                    )}
                    placement="bottom"
                    bubbleType="left"
                    useFixedLayer
                    offsetX={-100}
                    offsetY={8}
                    message={
                      <>
                        {FEEDBACK_SUBMIT_THANK_BUBBLE_LINES.map((line) => (
                          <span
                            key={line}
                            className="tooltip-guide__message-line tooltip-guide__message-line--stacked"
                          >
                            {line}
                          </span>
                        ))}
                      </>
                    }
                    onDismiss={() => {
                      onFeedbackThankYouDismiss();
                    }}
                  >
                    <button
                      type="button"
                      className="ruleset-panel__feedback"
                      onClick={() => {
                        trackFeedbackOpened();
                        openFeedbackFormForUser(authUid);
                      }}
                    >
                      <MessageSquare size={16} aria-hidden />
                      피드백
                    </button>
                  </TooltipGuide>
                ) : (
                  <button
                    type="button"
                    className="ruleset-panel__feedback"
                    onClick={() => {
                      trackFeedbackOpened();
                      openFeedbackFormForUser(authUid);
                    }}
                  >
                    <MessageSquare size={16} aria-hidden />
                    피드백
                  </button>
                )}
              </div>
              </div>
            </div>
          </header>
          <div className="pdf-work-pane__content">
            {ruleCheck.allCheckTimeline ? (
              <CheckAllTimeline
                estimatedMinutes={ruleCheck.allCheckTimeline.estimatedMinutes}
                pageCount={ruleCheck.allCheckTimeline.pageCount}
                steps={ruleCheck.allCheckTimeline.steps}
                statuses={ruleCheck.allCheckTimeline.statuses}
                runningIndex={ruleCheck.allCheckTimeline.runningIndex}
              />
            ) : (
            <>
            {!showPdfViewer ? (
              guestBrowsePreparingDemo ? (
                <div
                  className="pdf-center-stage pdf-center-stage--guest-prep"
                  role="status"
                  aria-live="polite"
                >
                  <p className="pdf-center-stage__guest-prep-label">
                    {pdf.progressLabel || '샘플 원고 준비 중…'}
                  </p>
                </div>
              ) : (
              <>
            <PdfCenterStage
              fileRef={pdf.fileRef}
              onOpenPicker={openPickerGuarded}
              onFileChange={handleFileChangeGuarded}
              onLoadPdfFile={loadPdfFileGuarded}
              onClearSession={handleClearSessionGuarded}
              onRunCheck={runAllCheckWithSelection}
              showRunButton={workTab === 'spelling' || workTab === 'consistency'}
              isProcessing={pdf.isProcessing}
              progressLabel={pdf.progressLabel}
              progress={pdf.progress}
              pdf={pdf.pdf}
              pdfFileName={pdf.pdfFileName}
              isDemoSample={isOnboardingSamplePdfName(pdf.pdfFileName)}
              pdfByteLength={pdf.pdfByteLength ?? undefined}
              pageTextsLength={pdf.pageTexts.length}
              loadError={pdf.loadError}
              sessionHint={session.sessionHint}
              runLabel={centerRunLabel}
              showReady={Boolean(pdf.pdf)}
              isRestoring={session.isRestoring}
              checkQuotaBlocked={checkSessionBlocked}
              showUploadGuide={guestWorkGuide.showPreUploadGuide}
              uploadGuideStorageKey={guestWorkGuide.storageKey(
                WORK_GUIDE_KEYS.PRE_UPLOAD,
              )}
              uploadGuidePinned={guestWorkGuide.pinAll}
              uploadGuideMessage={
                isGuestBrowseActive() ? (
                  '처음 할 일은 이거다냥'
                ) : (
                  <guideMessages.PreUploadMessage />
                )
              }
              uploadGuideSpotlight={
                !isGuestBrowseActive() && guestWorkGuide.showPreUploadGuide
              }
              uploadGuideShowConfirm={!isGuestBrowseActive()}
              onUploadGuideDismiss={() =>
                guestWorkGuide.dismiss(WORK_GUIDE_KEYS.PRE_UPLOAD)
              }
            />
                {!isGuestBrowseActive() && guestWorkGuide.showPreUploadGuide ? (
                  <GuideClickHand
                    active
                    anchorSelector='[data-work-guide="pdf-open"]'
                    align="center"
                  />
                ) : null}
              </>
              )
            ) : twoPage.pair ? (
                <PdfSpreadPair
                  shared={{
                    pdf: pdf.pdf,
                    showPageMeta: false,
                    textLayerEnabled: manuscript.textLayerEnabled,
                    textHitMode: manuscript.textHitMode,
                    onTextSelected: manuscript.onTextSelected,
                    onTextSelectionCancel: manuscript.cancelTextSelection,
                    onOverlayEdit: manuscript.openManualFromOverlay,
                    zoomFactor: pdfZoom.zoomFactor,
                    onZoomFactorChange: pdfZoom.setZoomFactor,
                    guideHighlightActive: guestResultGuideActive,
                    onHighlightTipOpen: handleGuestHighlightTipOpen,
                    onHighlightTipConfirm: handleGuestHighlightTipConfirm,
                    onHighlightTipDismiss: handleGuestHighlightTipDismiss,
                    tipConfirmGuideAttr:
                      guestBrowseAutoRunsCriteriaCheck() &&
                      guestWorkGuide.showFirstResultGuide
                        ? 'pdf-tip-confirm'
                        : undefined,
                  }}
                  leftPage={twoPage.left}
                  rightPage={twoPage.right}
                  leftData={pageDataForViewer(twoPage.left)}
                  rightData={pageDataForViewer(twoPage.right)}
                  leftHighlights={highlightsForViewerPage(twoPage.left)}
                  rightHighlights={highlightsForViewerPage(twoPage.right)}
                />
              ) : (
                <PdfViewer
                  key={`pdf-${pdf.pdf.numPages}`}
                  pdf={pdf.pdf}
                  pageNum={pdf.currentPage}
                  pageData={pdf.currentPageData}
                  highlights={[
                    ...highlights.pageHighlights,
                    ...manuscript.previewPageHighlights,
                  ]}
                  showPageMeta={false}
                  textLayerEnabled={manuscript.textLayerEnabled}
                  textHitMode={manuscript.textHitMode}
                  onTextSelected={manuscript.onTextSelected}
                  onTextSelectionCancel={manuscript.cancelTextSelection}
                  onOverlayEdit={manuscript.openManualFromOverlay}
                  zoomFactor={pdfZoom.zoomFactor}
                  onZoomFactorChange={pdfZoom.setZoomFactor}
                  guideHighlightActive={guestResultGuideActive}
                  onHighlightTipOpen={handleGuestHighlightTipOpen}
                  onHighlightTipConfirm={handleGuestHighlightTipConfirm}
                  onHighlightTipDismiss={handleGuestHighlightTipDismiss}
                  tipConfirmGuideAttr={
                    guestBrowseAutoRunsCriteriaCheck() &&
                    guestWorkGuide.showFirstResultGuide
                      ? 'pdf-tip-confirm'
                      : undefined
                  }
                />
              )}
              <PdfPreviewBar
                currentPage={pdf.currentPage || 1}
                numPages={pdf.pdf?.numPages ?? 1}
                onGoToPage={goToPdfPage}
                onGoPrevPage={
                  twoPage.enabled
                    ? () => goToPdfPage(twoPage.stepPage(-1))
                    : undefined
                }
                onGoNextPage={
                  twoPage.enabled
                    ? () => goToPdfPage(twoPage.stepPage(1))
                    : undefined
                }
                canGoPrevPage={twoPage.enabled ? twoPage.canStepPrev : undefined}
                canGoNextPage={twoPage.enabled ? twoPage.canStepNext : undefined}
                spreadNav={twoPage.pair}
                pdf={pdf.pdf}
                formatPageLabel={formatMatchLabel}
                thumbStripOpen={
                  !pdf.pdf || guestBrowseHidesThumbStrip()
                    ? false
                    : thumbStripOpen
                }
                onToggleThumbStrip={
                  !pdf.pdf || guestBrowseHidesThumbStrip()
                    ? undefined
                    : toggleThumbStrip
                }
                printedPagesEnabled={pageDisplay.enabled}
                printedPagesActive={pageDisplay.active}
                formatPageText={formatJumpText}
                toSystemPageFromInput={toJumpSystemPage}
                pageStatus={pdfPageStatus}
                showHighlightLegend={
                  ruleCheck.spellingCheckDone ||
                  allCheckRanAny ||
                  unifyPreviewActive
                }
                pageMatch={{
                  currentSystemPage: pdf.currentPage || 1,
                  active: pageDisplay.active,
                  currentPrintedLabel: formatMatchLabel(pdf.currentPage),
                  previewPrintedLabel: pageDisplay.active
                    ? formatJumpText(pdf.currentPage)
                    : formatMatchPreview(pdf.currentPage),
                  firstPageSingle: pageDisplay.firstPageSingle,
                  onFirstPageSingleChange: pageDisplay.setFirstPageSingle,
                  onCalibrateFromInput: handleCalibrateFromInput,
                  twoPageViewEnabled: twoPage.enabled,
                  onTwoPageViewChange: twoPage.setEnabled,
                  twoPageLayout: twoPage.layout,
                  twoPageLayoutOverride: twoPage.layoutOverride,
                  onTwoPageLayoutOverrideChange:
                    handleTwoPageLayoutOverrideChange,
                  guideSpotlight:
                    !isGuestBrowseActive() &&
                    guestWorkGuide.showFirstResultGuide &&
                    guestNextGuideReady,
                }}
              />
            </>
          )}
          </div>
        </div>
      </main>
      </div>

      <CriteriaSaveModal
        open={criteriaSaveModalOpen}
        projectName={criteriaSaveModalName}
        onClose={() => setCriteriaSaveModalOpen(false)}
      />
    </div>
  );
}
