/**
 * ?window=mypage 보조 창: 프로필·배지·베타 안내.
 * App이 authSession·authReady만 전달.
 * 메인 작업창과 분리된 읽기·설정 UI (검수 플로우 끝단).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Pencil } from 'lucide-react';
import { returnToWorkspace } from '../lib/returnToWorkspace.js';
import { openGuideWindow } from '../lib/openGuideWindow.js';
import { openHangulOrthographyWindow } from '../lib/openHangulOrthographyWindow.js';
import {
  readCouponQueryFromSearch,
  rememberDecemberPromoLinkFromSearch,
} from '../lib/openMyPageWindow.js';
import { showAppAlert } from '../lib/appDialog.js';
import CriteriaHoverTip from './CriteriaHoverTip.jsx';
import {
  resolveSessionEmail,
  resolveSessionEmailAsync,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebaseAuth.js';
import { getLocalUserPlan, getUserProfile } from '../lib/userProfileStorage.js';
import {
  daysSinceJoin,
  syncProfileBadges,
} from '../lib/badgeGrants.js';
import {
  getBadgeCollectionStats,
  getUserBadgeCollection,
  syncBadgeShowcase,
} from '../lib/userBadges.js';
import {
  resolveQuotaAuthEmail,
  isBetaQuotaAdminExempt,
} from '../lib/betaDailyQuota.js';
import { clearRewardNotice } from '../lib/rewardNotice.js';
import { getEarnedBadgeIds } from '../lib/userBadges.js';
import { useBetaDailyQuota } from '../hooks/useBetaDailyQuota.js';
import { useUserProfileSync } from '../hooks/useUserProfileSync.js';
import PaidPlanAdminSection from './PaidPlanAdminSection.jsx';
import {
  isRuleSetsCloudEnabled,
  saveRuleSetsCloud,
} from '../lib/ruleSetsCloud.js';
import {
  loadActiveSetId,
  loadRuleSets,
  saveActiveSetId,
  saveRuleSets,
} from '../lib/ruleSetsStorage.js';
import BadgeCollectionGrid from './BadgeCollectionGrid.jsx';
import TrialCouponCard from './TrialCouponCard.jsx';
import ProjectHubEditorPage from './projectHub/ProjectHubEditorPage.jsx';
import ProjectHubEditorShell from './projectHub/ProjectHubEditorShell.jsx';
import ProjectHubLibraryPanel from './projectHub/ProjectHubLibraryPanel.jsx';
import { isMyPageProjectHubEnabled, isIndiyaGuidebookNavEnabled } from '../lib/featureFlags.js';
import { FAQ_ITEMS } from '../lib/faqItems.js';
import { isTrialUnlimitedNowLocal } from '../lib/trialCouponLocal.js';
import './my-page.css';
import './project-hub-settings.css';
import './projectHub/project-library.css';

const SIDEBAR_NAV = [
  { id: 'profile', label: '회원 정보' },
  { id: 'projects', label: '나의 프로젝트' },
  { id: 'guide', label: '인디야 도움말', opensGuide: true },
  { id: 'orthography', label: '한글 맞춤법', opensOrthography: true },
];

function showPaidAdminNav(isAdmin) {
  return Boolean(import.meta.env.DEV) && Boolean(isAdmin);
}

/** @returns {'overview' | 'projects' | 'profile' | 'paid-admin'} */
function readInitialMypageNav(isAdmin = false) {
  try {
    const params = new URLSearchParams(window.location.search);
    const section = params.get('mypageSection');
    if (section) return resolveMypageNav(section, isAdmin);
    if (params.get('coupon')) return 'profile';
  } catch {
    /* ignore */
  }
  return 'overview';
}

/**
 * @param {string} nav
 * @param {boolean} [isAdmin]
 */
function resolveMypageNav(nav, isAdmin = false) {
  if (nav === 'home') return 'overview';
  if (nav === 'badges') return 'profile';
  if (nav === 'paid-admin') return showPaidAdminNav(isAdmin) ? 'paid-admin' : 'overview';
  if (nav === 'overview' || nav === 'projects' || nav === 'profile') {
    return nav;
  }
  return 'overview';
}

/** @param {() => void} onOpen */
function handleOverviewNavKeyDown(onOpen) {
  return (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  };
}

/** @type {ReadonlyArray<{ name: string, description: string, tabLimit: number }>} */
const MEMBER_BENEFIT_TIERS = [
  {
    name: '오픈베타 테스터',
    description:
      '매일 맞춤법·표기 통일 각 [1회] 제공(미사용 일일분은 다음날로 넘어가지 않음). 12월은 공지·카카오톡 링크로 등록한 계정만 31일까지 무제한. 1월부터는 유료.',
    tabLimit: 1,
  },
  {
    name: '비밀 연구원',
    description:
      '1월부터는 유료입니다. 피드백 7일 사용권은 부가 혜택입니다.',
    tabLimit: 2,
  },
];

const USAGE_PAGE_LIMIT = 20;

/**
 * @param {number | null | undefined} loginAtMs
 * @param {number} [limit]
 */
function getRecentUsageEntries(loginAtMs, limit = USAGE_PAGE_LIMIT) {
  /** @type {Array<{ atMs: number, label: string }>} */
  const entries = [];
  if (loginAtMs && Number.isFinite(loginAtMs)) {
    entries.push({ atMs: loginAtMs, label: '로그인' });
  }
  return entries
    .sort((a, b) => b.atMs - a.atMs)
    .slice(0, limit);
}

function RecentUsageTable({ entries }) {
  if (!entries.length) {
    return (
      <p className="mypage__empty-desc mypage__usage-empty">
        최근 이용 내역이 없습니다.
      </p>
    );
  }

  return (
    <table className="mypage__table">
      <thead>
        <tr>
          <th scope="col">날짜</th>
          <th scope="col">내용</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={`${entry.atMs}-${entry.label}`}>
            <td>{formatMypageUsageDate(entry.atMs)}</td>
            <td>{entry.label}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatMypageUsageDate(timestampMs) {
  if (!timestampMs || !Number.isFinite(timestampMs)) return '—';
  return new Date(timestampMs).toLocaleDateString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: 'numeric',
    day: 'numeric',
  });
}

/**
 * @param {ReturnType<typeof useBetaDailyQuota>} quota
 * @param {string} [uid]
 */
function resolveMemberBenefitTier(quota, uid = '') {
  const secretResearcher = MEMBER_BENEFIT_TIERS[1];
  if (quota.hasFeedbackBonusToday) return secretResearcher;

  const earned = getEarnedBadgeIds(uid.trim());
  if (earned.has('slot-2')) return secretResearcher;

  const match =
    MEMBER_BENEFIT_TIERS.find(
      (tier) => tier.tabLimit === (quota.dailyLimit ?? quota.tabLimit),
    ) ?? MEMBER_BENEFIT_TIERS[0];
  return match;
}

/**
 * @param {number} remaining
 * @param {number} [_tabLimit]
 */
function formatQuotaUsageLabel(remaining, _tabLimit) {
  const left =
    remaining <= 0 ? '사용 가능 횟수 소진' : `${remaining}회 남음`;
  return left;
}

/**
 * @param {{
 *   quota: ReturnType<typeof useBetaDailyQuota>,
 *   authUid?: string,
 *   loginAtMs?: number | null,
 *   onOpen?: () => void,
 * }} props
 */
function MemberOverviewCard({ quota, authUid = '', loginAtMs = null, onOpen }) {
  const tier = useMemo(
    () => (quota.loading ? null : resolveMemberBenefitTier(quota, authUid)),
    [quota, authUid],
  );

  const recentLine = useMemo(() => {
    const [latest] = getRecentUsageEntries(loginAtMs, 1);
    if (!latest) return '최근 이용 내역이 없습니다.';
    return `${formatMypageUsageDate(latest.atMs)} ${latest.label}`;
  }, [loginAtMs]);

  return (
    <section
      className={`mypage__card mypage__member-overview${onOpen ? ' mypage__card--nav-link' : ''}`}
      aria-labelledby="mypage-benefits-title"
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={onOpen ? handleOverviewNavKeyDown(onOpen) : undefined}
    >
      <div className="mypage__card-head mypage__member-overview-head">
        <h2 id="mypage-benefits-title" className="mypage__card-title">
          회원 정보
        </h2>
        {quota.loading ? (
          <span className="mypage__tier-badge mypage__tier-badge--loading">
            불러오는 중…
          </span>
        ) : tier ? (
          <CriteriaHoverTip tip={tier.description} variant="wrap">
            <span
              className="mypage__tier-badge"
              aria-label={`회원 등급: ${tier.name}. ${tier.description}`}
            >
              <span className="mypage__tier-badge__icon" aria-hidden>
                ★
              </span>
              {tier.name}
            </span>
          </CriteriaHoverTip>
        ) : null}
      </div>

      <div inert={onOpen ? true : undefined}>
        {quota.loading ? (
          <p className="mypage__benefits-note">회원 등급과 검수 한도를 불러오는 중…</p>
        ) : quota.quotaMode === 'dev' ? (
          <p className="mypage__benefits-note">
            개발 환경 — 검수 한도가 적용되지 않습니다.
          </p>
        ) : !quota.enforced ? (
          <p className="mypage__benefits-note">
            {isTrialUnlimitedNowLocal(authUid)
              ? '등록한 사용권이 적용 중입니다. 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다. 1월부터는 유료입니다.'
              : '검수 한도가 적용되지 않습니다.'}
          </p>
        ) : (
          <dl className="mypage__quota-stats" aria-label="오늘 검수 한도">
            <div
              className={`mypage__quota-stat${quota.spellingRemaining <= 0 ? ' mypage__quota-stat--depleted' : ''}`}
            >
              <dt>맞춤법</dt>
              <dd className="mypage__quota-usage">
                {formatQuotaUsageLabel(
                  quota.spellingRemaining,
                  quota.spellingTabLimit ?? quota.tabLimit,
                )}
              </dd>
            </div>
            <div
              className={`mypage__quota-stat${quota.consistencyRemaining <= 0 ? ' mypage__quota-stat--depleted' : ''}`}
            >
              <dt>표기 통일</dt>
              <dd className="mypage__quota-usage">
                {formatQuotaUsageLabel(
                  quota.consistencyRemaining,
                  quota.consistencyTabLimit ?? quota.tabLimit,
                )}
              </dd>
            </div>
          </dl>
        )}

        {!quota.loading ? (
          <p className="mypage__benefits-recent mypage__benefits-recent--sub">
            {recentLine}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function BadgeCollectionTitleRow({ titleId, titleClassName, earnedCount, totalLabel }) {
  return (
    <div className="mypage__badge-title-row">
      <h2 id={titleId} className={titleClassName}>
        배지 모음집
      </h2>
      <p className="mypage__badge-count" aria-live="polite">
        획득 {earnedCount}/{totalLabel}
      </p>
    </div>
  );
}

function BadgeCollectionCard({ badges, earnedCount, totalLabel }) {
  return (
    <section
      className="mypage__card mypage__badge-card"
      aria-labelledby="mypage-badge-title"
    >
      <div className="mypage__badge-head">
        <BadgeCollectionTitleRow
          titleId="mypage-badge-title"
          titleClassName="mypage__card-title"
          earnedCount={earnedCount}
          totalLabel={totalLabel}
        />
        <p className="mypage__badge-lead">
          이벤트·활동으로 모은 배지를 확인할 수 있습니다.
        </p>
      </div>
      <BadgeCollectionGrid badges={badges} />
    </section>
  );
}

function OverviewBadgePanel({ badges, earnedCount, totalLabel, onOpen }) {
  return (
    <div className="mypage__badge-column">
      <section
        className="mypage__card mypage__badge-card mypage__card--badge-preview mypage__card--nav-link"
        aria-labelledby="mypage-badge-overview-title"
        role={onOpen ? 'button' : undefined}
        tabIndex={onOpen ? 0 : undefined}
        onClick={onOpen}
        onKeyDown={onOpen ? handleOverviewNavKeyDown(onOpen) : undefined}
      >
        <div inert={onOpen ? true : undefined}>
          <div className="mypage__badge-head">
            <BadgeCollectionTitleRow
              titleId="mypage-badge-overview-title"
              titleClassName="mypage__card-title"
              earnedCount={earnedCount}
              totalLabel={totalLabel}
            />
            <p className="mypage__badge-lead">
              이벤트·활동으로 모은 배지를 확인할 수 있습니다.
            </p>
          </div>
          <BadgeCollectionGrid badges={badges} />
        </div>
      </section>
    </div>
  );
}

function MyPageOverviewSection({
  quota,
  authUid,
  loginAtMs,
  badges,
  earnedCount,
  totalLabel,
  projectUid,
  projectEmail,
  profileSyncDone,
  onOpenProfile,
  onOpenProjects,
}) {
  return (
    <div className="mypage__overview">
      <MemberOverviewCard
        quota={quota}
        authUid={authUid}
        loginAtMs={loginAtMs}
        onOpen={onOpenProfile}
      />
      <TrialCouponCard uid={authUid} />
      {isMyPageProjectHubEnabled() ? (
        <ProjectHubLibraryPanel
          uid={projectUid}
          email={projectEmail}
          profileSyncDone={profileSyncDone}
          onSelectCard={onOpenProjects}
          onOpenSection={() => onOpenProjects()}
        />
      ) : (
        <ProjectHubPlaceholderSection />
      )}
      <div className="mypage__overview-secondary">
        <OverviewBadgePanel
          badges={badges}
          earnedCount={earnedCount}
          totalLabel={totalLabel}
          onOpen={onOpenProfile}
        />
        <MyPageFaq />
      </div>
    </div>
  );
}

function ProjectHubPageSection({
  uid,
  email,
  entryCardId,
  onEntryApplied,
  profileSyncDone,
}) {
  return (
    <ProjectHubEditorShell>
      {isMyPageProjectHubEnabled() ? (
        <ProjectHubEditorPage
          uid={uid}
          email={email}
          entryCardId={entryCardId}
          onEntryApplied={onEntryApplied}
          profileSyncDone={profileSyncDone}
        />
      ) : (
        <ProjectHubPlaceholderSection />
      )}
    </ProjectHubEditorShell>
  );
}

function ProjectHubPlaceholderSection() {
  return (
    <section
      className="mypage__card mypage__project-hub mypage__card--disabled"
      aria-labelledby="mypage-project-hub-title"
      aria-disabled="true"
    >
      <div className="mypage__project-hub-head">
        <div className="mypage__project-hub-title-row">
          <h1 id="mypage-project-hub-title" className="mypage__page-title">
            나의 프로젝트
          </h1>
        </div>
      </div>
      <div className="mypage__empty mypage__empty--disabled">
        <p className="mypage__empty-title">
          프로젝트 관리 화면을 준비하고 있습니다.
        </p>
        <p className="mypage__empty-desc">
          지금은 검수 화면에서 프로젝트를 저장·전환할 수 있습니다.
        </p>
      </div>
    </section>
  );
}

function InquiryPlaceholderCard() {
  return (
    <section
      className="mypage__card mypage__card--disabled"
      aria-labelledby="mypage-inquiry-title"
      aria-disabled="true"
    >
      <div className="mypage__card-head">
        <h2 id="mypage-inquiry-title" className="mypage__card-title">
          문의
        </h2>
        <span className="mypage__card-soon">준비 중</span>
      </div>
      <div className="mypage__empty mypage__empty--disabled">
        <p className="mypage__empty-title">문의 내역 기능을 준비 중입니다.</p>
        <p className="mypage__empty-desc">
          궁금한 점은 자주 묻는 질문을 먼저 확인해 주세요.
        </p>
      </div>
    </section>
  );
}

function MyPageFaq() {
  return (
    <aside className="mypage__faq" aria-labelledby="mypage-faq-title">
      <section className="mypage__card mypage__faq-card">
        <h2 id="mypage-faq-title" className="mypage__card-title">
          자주 묻는 질문과 답변
        </h2>
        <div className="mypage__faq-list">
          {FAQ_ITEMS.map((item) => (
            <details key={item.id} className="mypage__faq-item">
              <summary className="mypage__faq-question">{item.question}</summary>
              <p className="mypage__faq-answer">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </aside>
  );
}

function ProfileSection({
  displayName,
  email,
  daysWithMomo,
  loginAtMs,
  badges,
  earnedCount,
  totalLabel,
  uid,
}) {
  const recentUsage = useMemo(
    () => getRecentUsageEntries(loginAtMs),
    [loginAtMs],
  );

  return (
    <div className="mypage__main-inner mypage__main-inner--section">
      <h1 className="mypage__page-title">회원 정보</h1>
      <section
        className="mypage__card mypage__profile-card"
        aria-labelledby="mypage-profile-title"
      >
        <h2 id="mypage-profile-title" className="mypage__card-title">
          계정 정보
        </h2>
        <dl className="mypage__profile-fields">
          <div className="mypage__profile-row">
            <dt>닉네임</dt>
            <dd>{displayName}</dd>
          </div>
          <div className="mypage__profile-row">
            <dt>이메일</dt>
            <dd>
              {email ? (
                email
              ) : (
                <span className="mypage__profile-value--muted">
                  Google 로그인 이메일을 불러오지 못했습니다. 로그아웃 후 다시
                  로그인해 주세요.
                </span>
              )}
            </dd>
          </div>
          {daysWithMomo != null ? (
            <div className="mypage__profile-row">
              <dt>이용 기간</dt>
              <dd>모모와 함께한 {daysWithMomo}일</dd>
            </div>
          ) : null}
        </dl>
        <p className="mypage__profile-note">
          이메일은 Google 로그인 계정이며, 인디야에서 변경할 수 없습니다.
        </p>
      </section>

      <section className="mypage__card" aria-labelledby="mypage-usage-title">
        <div className="mypage__card-head">
          <h2 id="mypage-usage-title" className="mypage__card-title">
            이용 내역
          </h2>
        </div>
        <RecentUsageTable entries={recentUsage} />
      </section>

      <TrialCouponCard uid={uid} />

      <BadgeCollectionCard
        badges={badges}
        earnedCount={earnedCount}
        totalLabel={totalLabel}
      />

      <InquiryPlaceholderCard />
    </div>
  );
}

/**
 * @param {{
 *   authSession: ReturnType<import('../lib/firebaseAuth.js').getCurrentUserSession>,
 *   authReady: boolean,
 * }} props
 */
export default function MyPageWindowScreen({ authSession, authReady }) {
  const [activeNav, setActiveNav] = useState(() => readInitialMypageNav(false));
  const [projectsEntryCardId, setProjectsEntryCardId] = useState(
    /** @type {string | null} */ (null),
  );
  const [badgeRev, setBadgeRev] = useState(0);
  const [guestLoginBusy, setGuestLoginBusy] = useState(false);
  const { profileRev, profileSyncDone, bumpProfileRev } = useUserProfileSync(
    authSession?.uid ?? '',
  );
  const hasCouponLink = Boolean(readCouponQueryFromSearch());

  const quotaEmail = useMemo(
    () => resolveQuotaAuthEmail(authSession),
    [authSession],
  );
  const isAdmin = isBetaQuotaAdminExempt(
    authSession?.uid ?? '',
    quotaEmail,
  );
  const resolvedNav = resolveMypageNav(activeNav, isAdmin);
  const sidebarNav = useMemo(() => {
    const base = isIndiyaGuidebookNavEnabled()
      ? SIDEBAR_NAV
      : SIDEBAR_NAV.filter((item) => item.id !== 'guide');
    if (!showPaidAdminNav(isAdmin)) return base;
    return [...base, { id: 'paid-admin', label: '유료 회원 등록' }];
  }, [isAdmin]);

  useEffect(() => {
    rememberDecemberPromoLinkFromSearch();
  }, []);

  useEffect(() => {
    if (activeNav !== resolvedNav) {
      setActiveNav(resolvedNav);
    }
  }, [activeNav, resolvedNav]);

  const profile = authSession?.uid ? getUserProfile(authSession.uid) : null;
  const displayName = useMemo(() => {
    void profileRev;
    const nickname = profile?.nickname?.trim();
    if (nickname) return nickname;
    const name = authSession?.displayName?.trim();
    if (name) return name;
    return '게스트';
  }, [authSession?.displayName, profile?.nickname, profileRev]);

  const [email, setEmail] = useState(() => resolveSessionEmail(authSession));

  useEffect(() => {
    const sync = resolveSessionEmail(authSession);
    setEmail(sync);
    if (sync || !authSession?.uid) return undefined;
    let cancelled = false;
    void resolveSessionEmailAsync(authSession).then((resolved) => {
      if (!cancelled && resolved) setEmail(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [authSession]);

  const daysWithMomo = useMemo(() => {
    const joinedMs = authSession?.createdAtMs ?? profile?.completedAt ?? null;
    return daysSinceJoin(joinedMs);
  }, [authSession?.createdAtMs, profile?.completedAt]);

  const badges = useMemo(
    () => getUserBadgeCollection(authSession?.uid ?? ''),
    [authSession?.uid, badgeRev],
  );

  const badgeStats = useMemo(
    () => getBadgeCollectionStats(authSession?.uid ?? ''),
    [authSession?.uid, badgeRev],
  );

  const loginAtMs = useMemo(
    () =>
      authSession?.lastSignInMs ??
      authSession?.createdAtMs ??
      profile?.completedAt ??
      null,
    [authSession?.lastSignInMs, authSession?.createdAtMs, profile?.completedAt],
  );

  const userPlan = useMemo(() => {
    void profileRev;
    return getLocalUserPlan(authSession?.uid ?? '');
  }, [authSession?.uid, profileRev]);
  const quota = useBetaDailyQuota(
    authSession?.uid ?? '',
    quotaEmail,
    userPlan,
  );

  useEffect(() => {
    const uid = authSession?.uid?.trim();
    if (uid) clearRewardNotice(uid);
  }, [authSession?.uid]);

  useEffect(() => {
    const uid = authSession?.uid?.trim();
    if (!uid || quota.loading) return;
    let changed = syncProfileBadges(uid, {
      tenureDays: daysWithMomo,
      hasBoostApprovedToday: quota.hasBoostApprovedToday,
    });
    if (syncBadgeShowcase(uid, quotaEmail)) changed = true;
    if (changed) setBadgeRev((rev) => rev + 1);
  }, [
    authSession?.uid,
    daysWithMomo,
    quota.loading,
    quota.hasBoostApprovedToday,
    quotaEmail,
  ]);

  async function handleLogout() {
    const uid = authSession?.uid?.trim() ?? '';
    if (uid) {
      const sets = loadRuleSets(uid);
      const activeId = loadActiveSetId(uid);
      saveRuleSets(sets, uid);
      if (activeId) saveActiveSetId(activeId, uid);
      if (isRuleSetsCloudEnabled()) {
        try {
          await saveRuleSetsCloud(uid, sets, activeId);
        } catch (e) {
          console.warn('기준 클라우드 저장 실패 (로그아웃)', e);
        }
      }
    }
    await signOutUser();
    const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
    window.location.replace(url.toString());
  }

  const handleSidebarBack = useCallback(() => {
    returnToWorkspace();
  }, []);

  const handleGuestGoogleSignIn = useCallback(async () => {
    if (guestLoginBusy) return;
    rememberDecemberPromoLinkFromSearch();
    setGuestLoginBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      await showAppAlert({
        title: '로그인',
        message:
          typeof err?.message === 'string' && err.message.trim()
            ? err.message
            : '로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.',
      });
    } finally {
      setGuestLoginBusy(false);
    }
  }, [guestLoginBusy]);

  if (!authReady) {
    return (
      <div className="mypage mypage--boot">
        <main className="mypage__main">
          <div className="app-loading" role="status" aria-live="polite">
            <p>로그인 정보를 확인하는 중…</p>
          </div>
        </main>
      </div>
    );
  }

  if (!authSession?.uid) {
    return (
      <div className="mypage mypage--guest">
        <main className="mypage__main">
          <div className="mypage__guest-card">
            <p>
              {hasCouponLink
                ? '로그인하면 쿠폰을 등록할 수 있습니다.'
                : '로그인 후 마이페이지를 이용할 수 있습니다.'}
            </p>
            <div className="mypage__guest-actions">
              <button
                type="button"
                className="mypage__guest-login"
                onClick={() => void handleGuestGoogleSignIn()}
                disabled={guestLoginBusy}
              >
                {guestLoginBusy ? '로그인 중…' : 'Google로 로그인'}
              </button>
              <CriteriaHoverTip tip="검수 화면으로">
                <button
                  type="button"
                  className="mypage__back mypage__back--icon"
                  onClick={returnToWorkspace}
                  aria-label="검수 화면으로"
                >
                  <ArrowLeft size={18} aria-hidden />
                </button>
              </CriteriaHoverTip>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isProjectHubEditor = resolvedNav === 'projects';

  return (
    <div className={`mypage${isProjectHubEditor ? ' mypage-proto' : ''}`}>
      <aside className="mypage__sidebar" aria-label="마이페이지 메뉴">
        <header className="mypage__sidebar-head">
          <p className="mypage__eyebrow">MY PAGE</p>
          <div className="mypage__title-row">
            <button
              type="button"
              className="mypage__title-btn"
              onClick={() => setActiveNav('overview')}
            >
              마이페이지
            </button>
            <CriteriaHoverTip tip="검수 화면으로">
              <button
                type="button"
                className="mypage__back mypage__back--icon"
                onClick={handleSidebarBack}
                aria-label="검수 화면으로"
              >
                <Pencil size={18} aria-hidden />
              </button>
            </CriteriaHoverTip>
          </div>
        </header>
        <div className="mypage__user">
          <p className="mypage__user-name">
            <span>{displayName} 님</span>
            {daysWithMomo != null ? (
              <span className="mypage__user-tenure">
                모모와 함께한 {daysWithMomo}일
              </span>
            ) : null}
          </p>
        </div>
        <nav aria-label="계정 메뉴">
          <ul className="mypage__nav">
            {sidebarNav.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`mypage__nav-btn${!item.opensGuide && !item.opensOrthography && resolvedNav === resolveMypageNav(item.id, isAdmin) ? ' mypage__nav-btn--active' : ''}${item.disabled ? ' mypage__nav-btn--disabled' : ''}`}
                  onClick={() => {
                    if (item.disabled) return;
                    if (item.opensGuide) {
                      openGuideWindow();
                      return;
                    }
                    if (item.opensOrthography) {
                      openHangulOrthographyWindow();
                      return;
                    }
                    if (item.id === 'projects') {
                      setProjectsEntryCardId(null);
                    }
                    setActiveNav(item.id);
                  }}
                  disabled={item.disabled}
                  aria-disabled={item.disabled || undefined}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" className="mypage__logout" onClick={() => void handleLogout()}>
          로그아웃
        </button>
      </aside>

      <main
        className={`mypage__main${isProjectHubEditor ? ' mypage-proto__main mypage-proto__main--editor' : ''}`}
      >
        {resolvedNav === 'overview' ? (
          <MyPageOverviewSection
            quota={quota}
            authUid={authSession.uid}
            loginAtMs={loginAtMs}
            badges={badges}
            earnedCount={badgeStats.earnedCount}
            totalLabel={badgeStats.totalLabel}
            projectUid={authSession.uid}
            projectEmail={quotaEmail}
            profileSyncDone={profileSyncDone}
            onOpenProfile={() => setActiveNav('profile')}
            onOpenProjects={(cardId) => {
              setProjectsEntryCardId(cardId ?? null);
              setActiveNav('projects');
            }}
          />
        ) : resolvedNav === 'projects' ? (
          <ProjectHubPageSection
            uid={authSession.uid}
            email={quotaEmail}
            entryCardId={projectsEntryCardId}
            onEntryApplied={() => setProjectsEntryCardId(null)}
            profileSyncDone={profileSyncDone}
          />
        ) : resolvedNav === 'profile' ? (
          <ProfileSection
            displayName={displayName}
            email={email}
            daysWithMomo={daysWithMomo}
            loginAtMs={loginAtMs}
            badges={badges}
            earnedCount={badgeStats.earnedCount}
            totalLabel={badgeStats.totalLabel}
            uid={authSession.uid}
          />
        ) : resolvedNav === 'paid-admin' && showPaidAdminNav(isAdmin) ? (
          <PaidPlanAdminSection
            authUid={authSession.uid}
            onSelfPlanChanged={bumpProfileRev}
          />
        ) : null}
      </main>
    </div>
  );
}
