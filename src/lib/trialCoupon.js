/**
 * 24시간 무료권 · 7일 무제한 쿠폰 — 날짜·시각 계산만 하는 순수 함수.
 * 무료권은 「시각」 기준(시작 시각 + N시간), 쿠폰은 「한국 날짜」 기준(실행한 날 포함 N일). 섞지 않는다.
 * 저장·Firestore는 trialCouponStore.js.
 */
import {
  QUOTA_PROMO_END_DAY_ID,
  QUOTA_PROMO_START_UTC_MS,
  isDecemberCampaignOpen,
} from './quotaPolicy.js';

/** 기한 숫자는 여기 한 곳에서만 바꾼다. */
export const TRIAL_POLICY = Object.freeze({
  /** 배포 후 처음 로그인하는 순간부터 무제한인 시간(시각 기준) */
  freePassHours: 24,
  /** 쿠폰 실행일 포함 무제한인 일수(한국 날짜 기준) */
  couponUnlimitedDays: 7,
  /** 쿠폰 받은 날로부터 실행할 수 있는 일수(한국 날짜 기준) */
  couponClaimWindowDays: 30,
});

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DAY_ID_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @typedef {{
 *   freePassStartedAtMs: number | null,
 *   couponGrantedDayId: string | null,
 *   couponActivatedDayId: string | null,
 *   codeCouponEligibleAtMs: number | null,
 *   codeCouponRegisteredAtMs: number | null,
 *   codeCouponEndDayId: string | null,
 *   decPromoRegisteredAtMs: number | null,
 *   decPromoEndDayId: string | null,
 * }} TrialState
 */

/** @returns {TrialState} */
export function emptyTrialState() {
  return {
    freePassStartedAtMs: null,
    couponGrantedDayId: null,
    couponActivatedDayId: null,
    codeCouponEligibleAtMs: null,
    codeCouponRegisteredAtMs: null,
    codeCouponEndDayId: null,
    decPromoRegisteredAtMs: null,
    decPromoEndDayId: null,
  };
}

/**
 * Firestore·localStorage 값을 안전하게 TrialState로.
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {TrialState}
 */
export function normalizeTrialState(raw) {
  const started = Number(raw?.freePassStartedAtMs);
  const granted = raw?.couponGrantedDayId;
  const activated = raw?.couponActivatedDayId;
  const eligible = Number(raw?.codeCouponEligibleAtMs);
  const registered = Number(raw?.codeCouponRegisteredAtMs);
  const usageEnd = raw?.codeCouponEndDayId;
  const decPromo = Number(raw?.decPromoRegisteredAtMs);
  const decPromoEnd = raw?.decPromoEndDayId;
  return {
    freePassStartedAtMs:
      Number.isFinite(started) && started > 0 ? Math.floor(started) : null,
    couponGrantedDayId:
      typeof granted === 'string' && DAY_ID_RE.test(granted) ? granted : null,
    couponActivatedDayId:
      typeof activated === 'string' && DAY_ID_RE.test(activated)
        ? activated
        : null,
    codeCouponEligibleAtMs:
      Number.isFinite(eligible) && eligible > 0 ? Math.floor(eligible) : null,
    codeCouponRegisteredAtMs:
      Number.isFinite(registered) && registered > 0
        ? Math.floor(registered)
        : null,
    codeCouponEndDayId:
      typeof usageEnd === 'string' && DAY_ID_RE.test(usageEnd) ? usageEnd : null,
    decPromoRegisteredAtMs:
      Number.isFinite(decPromo) && decPromo > 0 ? Math.floor(decPromo) : null,
    decPromoEndDayId:
      typeof decPromoEnd === 'string' && DAY_ID_RE.test(decPromoEnd)
        ? decPromoEnd
        : null,
  };
}

/**
 * 한국 날짜 `YYYY-MM-DD`.
 * @param {number} [nowMs]
 */
export function kstDayIdFromMs(nowMs = Date.now()) {
  const kst = new Date(nowMs + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 날짜 id에 일수를 더한다(한국 달력 기준, 시각 무관).
 * @param {string} dayId
 * @param {number} days
 */
export function addDaysToDayId(dayId, days) {
  const [y, m, d] = dayId.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + days * DAY_MS;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * 「○월 ○일」
 * @param {string} dayId
 */
export function formatDayIdMonthDay(dayId) {
  const [, m, d] = dayId.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/**
 * 2026-12-01 → 26/12/01
 * @param {string} dayId
 */
export function formatDayIdSlash(dayId) {
  const [y, m, d] = String(dayId ?? '').split('-');
  if (!y || !m || !d) return '';
  return `${y.slice(-2)}/${m}/${d}`;
}

/**
 * @param {TrialState} state
 */
export function decemberPromoRegisteredStatus(state) {
  const ms = Number(state?.decPromoRegisteredAtMs);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const start = formatDayIdSlash(kstDayIdFromMs(ms));
  const endDayId = resolveDecemberPromoEndDayId(state) || QUOTA_PROMO_END_DAY_ID;
  const end = formatDayIdSlash(endDayId);
  return `[${start} ~ ${end}(만료일) 무제한 사용 쿠폰이 등록되었습니다]`;
}

/**
 * 무료권 종료 시각(ms).
 * @param {number} startedAtMs
 */
export function freePassEndsAtMs(startedAtMs) {
  return startedAtMs + TRIAL_POLICY.freePassHours * HOUR_MS;
}

/**
 * 무료권 진행 중인가 — 시각 기준.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isFreePassActive(state, nowMs = Date.now()) {
  const started = state?.freePassStartedAtMs;
  if (started == null) return false;
  return nowMs >= started && nowMs < freePassEndsAtMs(started);
}

/**
 * 쿠폰 실행 가능 마지막 날 — 받은 날로부터 N일 후까지.
 * @param {string} grantedDayId
 */
export function couponClaimDeadlineDayId(grantedDayId) {
  return addDaysToDayId(grantedDayId, TRIAL_POLICY.couponClaimWindowDays);
}

/**
 * 쿠폰 무제한 마지막 날 — 실행한 날 포함 N일.
 * @param {string} activatedDayId
 */
export function couponActiveEndDayId(activatedDayId) {
  return addDaysToDayId(activatedDayId, TRIAL_POLICY.couponUnlimitedDays - 1);
}

/**
 * @typedef {'none' | 'unclaimed' | 'active' | 'used' | 'expired'} CouponPhase
 */

/**
 * 쿠폰 상태 — 한국 날짜 기준.
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @returns {{
 *   phase: CouponPhase,
 *   claimDeadlineDayId: string | null,
 *   activeEndDayId: string | null,
 * }}
 */
export function getCouponStatus(state, nowMs = Date.now()) {
  const today = kstDayIdFromMs(nowMs);
  const granted = state?.couponGrantedDayId ?? null;
  const activated = state?.couponActivatedDayId ?? null;

  if (activated) {
    const activeEndDayId = couponActiveEndDayId(activated);
    return {
      phase: today <= activeEndDayId ? 'active' : 'used',
      claimDeadlineDayId: granted ? couponClaimDeadlineDayId(granted) : null,
      activeEndDayId,
    };
  }
  if (!granted) {
    return { phase: 'none', claimDeadlineDayId: null, activeEndDayId: null };
  }
  const claimDeadlineDayId = couponClaimDeadlineDayId(granted);
  return {
    phase: today <= claimDeadlineDayId ? 'unclaimed' : 'expired',
    claimDeadlineDayId,
    activeEndDayId: null,
  };
}

/**
 * 피드백 사용권 7일이 진행 중인가 — 등록한 날 포함, 끝 날짜 포함.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isFeedbackUsageActive(state, nowMs = Date.now()) {
  const end = state?.codeCouponEndDayId;
  if (typeof end !== 'string' || !DAY_ID_RE.test(end)) return false;
  if (state?.codeCouponRegisteredAtMs == null) return false;
  return kstDayIdFromMs(nowMs) <= end;
}

/**
 * 한국 날짜 종료일(포함)까지 무제한인가.
 * @param {string | null | undefined} endDayId
 * @param {number} [nowMs]
 */
export function isWithinUnlimitedEndDay(endDayId, nowMs = Date.now()) {
  if (typeof endDayId !== 'string' || !DAY_ID_RE.test(endDayId)) return false;
  return kstDayIdFromMs(nowMs) <= endDayId;
}

/**
 * 서버가 적어 둔 12월 종료일. 로컬만 있는 등록 시각은 쓰지 않는다.
 * @param {TrialState} state
 */
export function resolveDecemberPromoEndDayId(state) {
  const end = state?.decPromoEndDayId;
  return typeof end === 'string' && DAY_ID_RE.test(end) ? end : null;
}

/**
 * 12월 캠페인을 이 계정에 등록했고, 오늘이 종료일 이전인가.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isDecemberPromoActive(state, nowMs = Date.now()) {
  return isWithinUnlimitedEndDay(resolveDecemberPromoEndDayId(state), nowMs);
}

/** 서버에 12월 쿠폰 종료일이 있는가. */
export function hasDecemberPromoRegistered(state) {
  return resolveDecemberPromoEndDayId(state) != null;
}

/**
 * 확인 창·다운로드 횟수 줄을 숨길지. 무제한 판정과 같다.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function shouldHideQuotaLines(state, nowMs = Date.now()) {
  return isTrialUnlimitedNow(state, nowMs);
}

/**
 * 지금 검수 무제한인가 — 12월 캠페인 등록, 무료권, 기존 쿠폰, 피드백 사용권.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isTrialUnlimitedNow(state, nowMs = Date.now()) {
  if (isDecemberPromoActive(state, nowMs)) return true;
  if (isFreePassActive(state, nowMs)) return true;
  if (getCouponStatus(state, nowMs).phase === 'active') return true;
  return isFeedbackUsageActive(state, nowMs);
}

/**
 * 쿠폰을 지금 실행할 수 있는가.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function canActivateCoupon(state, nowMs = Date.now()) {
  return getCouponStatus(state, nowMs).phase === 'unclaimed';
}

/**
 * 비어 있는 칸만 채울 값. 이미 있는 칸은 건드리지 않는다(로그인마다 재시작 금지).
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @returns {Partial<TrialState>}
 */
export function planTrialGrant(state, nowMs = Date.now()) {
  /** @type {Partial<TrialState>} */
  const patch = {};
  if (state?.freePassStartedAtMs == null) patch.freePassStartedAtMs = nowMs;
  if (!state?.couponGrantedDayId) patch.couponGrantedDayId = kstDayIdFromMs(nowMs);
  return patch;
}

/**
 * 「○월 ○일 ○시 ○분」 — 무료권 종료 시각 표시용(한국 시각).
 * @param {number} ms
 */
export function formatKstDateTime(ms) {
  const kst = new Date(ms + KST_OFFSET_MS);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${kst.getUTCHours()}시 ${String(kst.getUTCMinutes()).padStart(2, '0')}분`;
}

/**
 * 마이페이지 쿠폰 카드 문구.
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @returns {{
 *   phase: CouponPhase,
 *   title: string,
 *   status: string,
 *   canActivate: boolean,
 *   freePassLine: string | null,
 * }}
 */
export function describeTrialCoupon(state, nowMs = Date.now()) {
  const days = TRIAL_POLICY.couponUnlimitedDays;
  const title = `${days}일 무제한 사용권`;
  const coupon = getCouponStatus(state, nowMs);
  const freePassLine = isFreePassActive(state, nowMs)
    ? `${TRIAL_POLICY.freePassHours}시간 무료권 사용 중 · ${formatKstDateTime(freePassEndsAtMs(state.freePassStartedAtMs))}까지`
    : null;

  switch (coupon.phase) {
    case 'unclaimed':
      return {
        phase: coupon.phase,
        title,
        status: `${title} · ${formatDayIdMonthDay(coupon.claimDeadlineDayId)}까지 실행 가능`,
        canActivate: true,
        freePassLine,
      };
    case 'active':
      return {
        phase: coupon.phase,
        title,
        status: `사용 중 · ${formatDayIdMonthDay(coupon.activeEndDayId)}까지`,
        canActivate: false,
        freePassLine,
      };
    case 'used':
      return {
        phase: coupon.phase,
        title,
        status: '사용 완료',
        canActivate: false,
        freePassLine,
      };
    case 'expired':
      return {
        phase: coupon.phase,
        title,
        status: '기한 만료',
        canActivate: false,
        freePassLine,
      };
    default:
      return {
        phase: 'none',
        title,
        status: '',
        canActivate: false,
        freePassLine,
      };
  }
}

/**
 * 12월 캠페인 카드 줄. 쿠폰 입력창은 등록 기간에만 연다.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function describeDecemberPromo(state, nowMs = Date.now()) {
  const hint =
    '공지 또는 카카오톡에 있는 쿠폰 코드를 입력하면 2026년 12월 31일까지 맞춤법·표기 통일 검수와 검수 결과 다운로드를 횟수 제한 없이 쓸 수 있습니다. 1월부터는 유료입니다.';
  if (resolveDecemberPromoEndDayId(state)) {
    return {
      status: decemberPromoRegisteredStatus(state),
      hint,
      canRegister: false,
      reregisterNotice: '',
    };
  }
  if (!isDecemberCampaignOpen(nowMs)) {
    const t = Number(nowMs);
    if (Number.isFinite(t) && t < QUOTA_PROMO_START_UTC_MS) {
      return {
        status: '12월 1일부터 등록할 수 있습니다',
        hint,
        canRegister: false,
        reregisterNotice: '',
      };
    }
    return {
      status: '12월 사용권 등록 기간이 지났습니다.',
      hint,
      canRegister: false,
      reregisterNotice: '',
    };
  }
  return {
    status: '',
    hint,
    canRegister: true,
    reregisterNotice:
      '이 기기에서만 등록된 기록은 쓸 수 없습니다. 코드를 다시 입력해 등록해 주세요.',
  };
}

export function describeFeedbackUsage(
  state,
  nowMs = Date.now(),
  quotaMode = null,
) {
  const hint =
    '피드백을 남기면 2027년 1월 1일 ~ 1월 31일에 등록할 수 있습니다. 등록한 날부터 7일간 맞춤법·표기 통일 검수를 횟수 제한 없이 쓸 수 있습니다. 1월부터는 유료입니다.';
  const endDayId = state?.codeCouponEndDayId ?? null;
  const registered = state?.codeCouponRegisteredAtMs != null && endDayId;
  if (registered) {
    if (isFeedbackUsageActive(state, nowMs)) {
      return {
        status: `사용 중 · ${formatDayIdMonthDay(endDayId)}까지`,
        hint,
        canRegister: false,
      };
    }
    return { status: '사용 완료', hint, canRegister: false };
  }
  const eligible = state?.codeCouponEligibleAtMs != null;
  if (!eligible) {
    return {
      status: '피드백을 남기면 1월에 등록할 수 있습니다',
      hint,
      canRegister: false,
    };
  }
  if (isDecemberCampaignOpen(nowMs) || quotaMode === 'promo_unlimited') {
    return {
      status: '1월 1일부터 등록할 수 있습니다',
      hint,
      canRegister: false,
    };
  }
  const today = kstDayIdFromMs(nowMs);
  if (today < '2027-01-01') {
    return {
      status: '1월 1일부터 등록할 수 있습니다',
      hint,
      canRegister: false,
    };
  }
  if (today > '2027-01-31') {
    return {
      status: '사용권 등록 기간(2027년 1월 1일 ~ 1월 31일)이 지났습니다.',
      hint,
      canRegister: false,
    };
  }
  return {
    status: '등록 가능 · 1월 31일까지',
    hint,
    canRegister: true,
  };
}
