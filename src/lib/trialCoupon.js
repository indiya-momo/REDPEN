/**
 * 24시간 무료권 · 7일 무제한 쿠폰 — 날짜·시각 계산만 하는 순수 함수.
 * 무료권은 「시각」 기준(시작 시각 + N시간), 쿠폰은 「한국 날짜」 기준(실행한 날 포함 N일). 섞지 않는다.
 * 저장·Firestore는 trialCouponStore.js.
 */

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
 * }} TrialState
 */

/** @returns {TrialState} */
export function emptyTrialState() {
  return {
    freePassStartedAtMs: null,
    couponGrantedDayId: null,
    couponActivatedDayId: null,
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
  return {
    freePassStartedAtMs:
      Number.isFinite(started) && started > 0 ? Math.floor(started) : null,
    couponGrantedDayId:
      typeof granted === 'string' && DAY_ID_RE.test(granted) ? granted : null,
    couponActivatedDayId:
      typeof activated === 'string' && DAY_ID_RE.test(activated)
        ? activated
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
 * 지금 검수 무제한인가 — 무료권 진행 중이거나 쿠폰 사용 중.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isTrialUnlimitedNow(state, nowMs = Date.now()) {
  if (isFreePassActive(state, nowMs)) return true;
  return getCouponStatus(state, nowMs).phase === 'active';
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
