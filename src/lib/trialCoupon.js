/**
 * 가입 7일 무제한 · 7일 무제한 쿠폰 — 날짜 계산만 하는 순수 함수.
 * 가입 무제한·쿠폰은 모두 「한국 날짜」 기준(당일 포함 N일). 저장·Firestore는 trialCouponStore.js.
 */
import {
  QUOTA_PROMO_END_DAY_ID,
  QUOTA_PROMO_START_UTC_MS,
  isDecemberCampaignOpen,
  isDecemberPromoCode,
  normalizeDecemberPromoCode,
} from './quotaPolicy.js';

/** 기한 숫자는 여기 한 곳에서만 바꾼다. */
export const TRIAL_POLICY = Object.freeze({
  /** 가입일 포함 무제한인 일수(한국 날짜 기준) */
  joinUnlimitedDays: 7,
  /** 쿠폰 실행일 포함 무제한인 일수(한국 날짜 기준) */
  couponUnlimitedDays: 7,
  /** 쿠폰 받은 날로부터 실행할 수 있는 일수(한국 날짜 기준) */
  couponClaimWindowDays: 30,
  /** 한 계정이 가질 수 있는 쿠폰 장수 상한 */
  maxCoupons: 50,
});

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DAY_ID_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @typedef {{
 *   id: string,
 *   grantedDayId: string,
 *   activatedDayId: string | null,
 *   eventCode?: string,
 * }} TrialCouponItem
 *
 * @typedef {{
 *   freePassStartedAtMs: number | null,
 *   coupons: TrialCouponItem[],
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
    coupons: [],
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
  const eligible = Number(raw?.codeCouponEligibleAtMs);
  const registered = Number(raw?.codeCouponRegisteredAtMs);
  const usageEnd = raw?.codeCouponEndDayId;
  const decPromo = Number(raw?.decPromoRegisteredAtMs);
  const decPromoEnd = raw?.decPromoEndDayId;
  const coupons = listTrialCoupons({ coupons: raw?.coupons });
  const first = coupons[0] ?? null;
  return {
    freePassStartedAtMs:
      Number.isFinite(started) && started > 0 ? Math.floor(started) : null,
    coupons,
    couponGrantedDayId: first?.grantedDayId ?? null,
    couponActivatedDayId: first?.activatedDayId ?? null,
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
 * 쿠폰 한 장 정규화.
 * @param {unknown} raw
 * @returns {TrialCouponItem | null}
 */
export function normalizeCouponItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const granted = raw.grantedDayId;
  if (typeof granted !== 'string' || !DAY_ID_RE.test(granted)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;
  const activated = raw.activatedDayId;
  const eventCode = normalizeDecemberPromoCode(raw.eventCode);
  return {
    id,
    grantedDayId: granted,
    activatedDayId:
      typeof activated === 'string' && DAY_ID_RE.test(activated)
        ? activated
        : null,
    ...(eventCode ? { eventCode } : {}),
  };
}

/**
 * 쿠폰 목록. 예전 trialCouponGrantedDayId 칸은 읽지 않는다.
 * @param {Partial<TrialState> | null | undefined} state
 * @returns {TrialCouponItem[]}
 */
export function listTrialCoupons(state) {
  const raw = state?.coupons;
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw
    .map((item) => normalizeCouponItem(item))
    .filter(Boolean)
    .slice(0, TRIAL_POLICY.maxCoupons);
}

/**
 * 가입 무제한 마지막 날 — 가입일 포함 N일.
 * @param {number} startedAtMs
 */
export function joinUnlimitedEndDayId(startedAtMs) {
  return addDaysToDayId(
    kstDayIdFromMs(startedAtMs),
    TRIAL_POLICY.joinUnlimitedDays - 1,
  );
}

/**
 * 가입 7일 무제한 진행 중인가 — 한국 날짜 기준(가입일 포함).
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isFreePassActive(state, nowMs = Date.now()) {
  const started = state?.freePassStartedAtMs;
  if (started == null) return false;
  const today = kstDayIdFromMs(nowMs);
  const startDay = kstDayIdFromMs(started);
  if (today < startDay) return false;
  return today <= joinUnlimitedEndDayId(started);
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
/**
 * 쿠폰 한 장의 상태 — 한국 날짜 기준.
 * @param {TrialCouponItem | null | undefined} item
 * @param {number} [nowMs]
 * @returns {{
 *   phase: CouponPhase,
 *   claimDeadlineDayId: string | null,
 *   activeEndDayId: string | null,
 * }}
 */
export function getCouponItemStatus(item, nowMs = Date.now()) {
  const today = kstDayIdFromMs(nowMs);
  const granted = item?.grantedDayId ?? null;
  const activated = item?.activatedDayId ?? null;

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
 * 쿠폰 상태 — 사용 중이면 그 장, 아니면 실행 가능한 장, 없으면 첫 장.
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @returns {{
 *   phase: CouponPhase,
 *   claimDeadlineDayId: string | null,
 *   activeEndDayId: string | null,
 * }}
 */
export function getCouponStatus(state, nowMs = Date.now()) {
  const coupons = listTrialCoupons(state);
  if (!coupons.length) {
    return { phase: 'none', claimDeadlineDayId: null, activeEndDayId: null };
  }
  const active = coupons.find(
    (item) => getCouponItemStatus(item, nowMs).phase === 'active',
  );
  if (active) return getCouponItemStatus(active, nowMs);
  const unclaimed = coupons.find(
    (item) => getCouponItemStatus(item, nowMs).phase === 'unclaimed',
  );
  if (unclaimed) return getCouponItemStatus(unclaimed, nowMs);
  return getCouponItemStatus(coupons[0], nowMs);
}

/**
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function isAnyCouponActive(state, nowMs = Date.now()) {
  return listTrialCoupons(state).some(
    (item) => getCouponItemStatus(item, nowMs).phase === 'active',
  );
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
  if (isAnyCouponActive(state, nowMs)) return true;
  return isFeedbackUsageActive(state, nowMs);
}

/**
 * 이 장을 지금 실행할 수 있는가. 다른 장이 사용 중이면 막는다.
 * @param {TrialState} state
 * @param {string} couponId
 * @param {number} [nowMs]
 */
export function canActivateCouponItem(state, couponId, nowMs = Date.now()) {
  const id = String(couponId ?? '').trim();
  if (!id) return false;
  if (isAnyCouponActive(state, nowMs)) return false;
  const item = listTrialCoupons(state).find((row) => row.id === id);
  return getCouponItemStatus(item, nowMs).phase === 'unclaimed';
}

/**
 * 실행 가능한 쿠폰이 있고, 사용 중인 쿠폰이 없을 때.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function canActivateCoupon(state, nowMs = Date.now()) {
  if (isAnyCouponActive(state, nowMs)) return false;
  return listTrialCoupons(state).some(
    (item) => getCouponItemStatus(item, nowMs).phase === 'unclaimed',
  );
}

/**
 * 실행할 첫 번째 쿠폰 id.
 * @param {TrialState} state
 * @param {number} [nowMs]
 */
export function firstActivatableCouponId(state, nowMs = Date.now()) {
  if (isAnyCouponActive(state, nowMs)) return '';
  const item = listTrialCoupons(state).find(
    (row) => getCouponItemStatus(row, nowMs).phase === 'unclaimed',
  );
  return item?.id ?? '';
}

/**
 * 쿠폰 1매를 목록 끝에 붙인다.
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @param {string} [couponId]
 * @returns {Partial<TrialState>}
 */
export function appendTrialCoupon(
  state,
  nowMs = Date.now(),
  couponId = '',
  extra = {},
) {
  const coupons = listTrialCoupons(state);
  if (coupons.length >= TRIAL_POLICY.maxCoupons) return {};
  const id =
    String(couponId ?? '').trim() ||
    `c-${kstDayIdFromMs(nowMs)}-${nowMs.toString(36)}-${coupons.length}`;
  const eventCode = normalizeDecemberPromoCode(extra?.eventCode);
  return {
    coupons: [
      ...coupons,
      {
        id,
        grantedDayId: kstDayIdFromMs(nowMs),
        activatedDayId: null,
        ...(eventCode ? { eventCode } : {}),
      },
    ],
  };
}

/**
 * @param {TrialState} state
 * @param {unknown} code
 */
export function alreadyHasEventListCode(state, code) {
  const n = normalizeDecemberPromoCode(code);
  if (!n) return false;
  return listTrialCoupons(state).some((item) => item.eventCode === n);
}

/**
 * 이벤트 코드 → 쿠폰 목록 1장. 12월 코드는 받지 않는다.
 * @param {TrialState} state
 * @param {unknown} code
 * @param {number} [nowMs]
 * @returns {{ ok: true, already: boolean, state: TrialState } | { ok: false, reason: 'invalid_code' | 'full', state: TrialState }}
 */
export function registerEventListCouponInState(state, code, nowMs = Date.now()) {
  if (isDecemberPromoCode(code) || !normalizeDecemberPromoCode(code)) {
    return { ok: false, reason: 'invalid_code', state };
  }
  if (alreadyHasEventListCode(state, code)) {
    return { ok: true, already: true, state };
  }
  const patch = appendTrialCoupon(state, nowMs, '', {
    eventCode: normalizeDecemberPromoCode(code),
  });
  if (!patch.coupons) {
    return { ok: false, reason: 'full', state };
  }
  return {
    ok: true,
    already: false,
    state: normalizeTrialState({ ...state, ...patch }),
  };
}

/**
 * 지정한 쿠폰을 오늘 실행한다.
 * @param {TrialState} state
 * @param {string} couponId
 * @param {number} [nowMs]
 * @returns {Partial<TrialState> | null}
 */
export function activateTrialCouponInState(state, couponId, nowMs = Date.now()) {
  if (!canActivateCouponItem(state, couponId, nowMs)) return null;
  const dayId = kstDayIdFromMs(nowMs);
  return {
    coupons: listTrialCoupons(state).map((item) =>
      item.id === couponId ? { ...item, activatedDayId: dayId } : item,
    ),
  };
}

/**
 * 비어 있는 가입 시작 시각만 채운다. 이미 있는 칸은 건드리지 않는다.
 * @param {TrialState} state
 * @param {number} [nowMs]
 * @returns {Partial<TrialState>}
 */
export function planTrialGrant(state, nowMs = Date.now()) {
  /** @type {Partial<TrialState>} */
  const patch = {};
  if (state?.freePassStartedAtMs == null) patch.freePassStartedAtMs = nowMs;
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
  const title = `${days}일 무제한 쿠폰`;
  const anyActive = isAnyCouponActive(state, nowMs);
  const items = listTrialCoupons(state).map((item) => {
    const coupon = getCouponItemStatus(item, nowMs);
    const canActivate =
      coupon.phase === 'unclaimed' && !anyActive;
    let status = '';
    if (coupon.phase === 'unclaimed' && coupon.claimDeadlineDayId) {
      status = `${title} · ${formatDayIdMonthDay(coupon.claimDeadlineDayId)}까지 실행 가능`;
    } else if (coupon.phase === 'active' && coupon.activeEndDayId) {
      status = `사용 중 · ${formatDayIdMonthDay(coupon.activeEndDayId)}까지`;
    } else if (coupon.phase === 'used') {
      status = '사용 완료';
    } else if (coupon.phase === 'expired') {
      status = '기한 만료';
    }
    return {
      id: item.id,
      phase: coupon.phase,
      status,
      canActivate,
      claimDeadlineDayId: coupon.claimDeadlineDayId,
      activeEndDayId: coupon.activeEndDayId,
    };
  });
  const summary = items.find((item) => item.phase === 'active')
    ?? items.find((item) => item.phase === 'unclaimed')
    ?? items[0]
    ?? null;
  const started = state?.freePassStartedAtMs;
  const freePassLine =
    isFreePassActive(state, nowMs) && started != null
      ? `${TRIAL_POLICY.joinUnlimitedDays}일 무제한 사용권 · ${formatDayIdMonthDay(joinUnlimitedEndDayId(started))}까지`
      : null;

  return {
    phase: summary?.phase ?? 'none',
    title,
    status: summary?.status ?? '',
    canActivate: summary?.canActivate ?? false,
    freePassLine,
    items,
  };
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
    reregisterNotice: '',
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
