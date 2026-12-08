/**
 * 오픈베타 검수 한도 기간 정책. 지급·표시·확인 창·쿠폰 실행은 여기만 본다.
 * nowMs는 UTC epoch. KST는 서버 시간대 설정이 아니라 UTC+9 고정 오프셋이다.
 * 쓰기(지급·쿠폰 실행)는 Firestore 규칙의 request.time이 최종이다.
 */

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** KST 날짜 ID, 끝 날짜 포함 */
export const QUOTA_PROMO_START_DAY_ID = '2026-12-01';
export const QUOTA_PROMO_END_DAY_ID = '2026-12-31';

/** 12-01 00:00 KST = 전날 15:00 UTC. 끝은 미만(01-01 00:00 KST). */
export const QUOTA_PROMO_START_UTC_MS = Date.parse('2026-11-30T15:00:00.000Z');
export const QUOTA_PROMO_END_UTC_MS = Date.parse('2026-12-31T15:00:00.000Z');

/** 피드백 사용권 등록 — KST 날짜, 끝 날짜 포함 */
export const FEEDBACK_USAGE_REGISTER_START_DAY_ID = '2027-01-01';
export const FEEDBACK_USAGE_REGISTER_END_DAY_ID = '2027-01-31';
/** 01-01 00:00 KST = 2026-12-31 15:00 UTC. 끝은 미만(02-01 00:00 KST). */
export const FEEDBACK_USAGE_REGISTER_START_UTC_MS = Date.parse(
  '2026-12-31T15:00:00.000Z',
);
export const FEEDBACK_USAGE_REGISTER_END_UTC_MS = Date.parse(
  '2027-01-31T15:00:00.000Z',
);

/**
 * Q4: 빈 칸(무료권·쿠폰) 지급을 시작하는 KST 날짜.
 * `null`이면 지급하지 않는다(지금 라이브와 같음). 1월 전 체크에서 이 값만 바꾼다.
 * @type {string | null}
 */
export const TRIAL_GRANT_RESUME_DAY_ID = null;

/** 공지·카톡에 넣는 12월 캠페인 코드. 링크 `coupon=` 과 입력창에 같다. */
export const DECEMBER_PROMO_CODE = '2026수고했어';

const DECEMBER_PROMO_CODE_ALIASES = [DECEMBER_PROMO_CODE, '수고했어 2026'];

/** @typedef {'limited' | 'promo_unlimited' | 'dev'} QuotaMode */

/**
 * @param {number} [nowMs] UTC epoch ms
 * @returns {string} YYYY-MM-DD (KST)
 */
export function kstDayIdFromUtcMs(nowMs = Date.now()) {
  return new Date(Number(nowMs) + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * 12월 캠페인 등록이 열려 있는가. 한도를 풀지 않는다.
 * @param {number} [nowMs]
 */
export function isDecemberCampaignOpen(nowMs = Date.now()) {
  const t = Number(nowMs);
  if (!Number.isFinite(t)) return false;
  return t >= QUOTA_PROMO_START_UTC_MS && t < QUOTA_PROMO_END_UTC_MS;
}

/**
 * @param {unknown} raw
 */
export function normalizeDecemberPromoCode(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, '');
}

/**
 * @param {unknown} raw
 */
export function isDecemberPromoCode(raw) {
  const n = normalizeDecemberPromoCode(raw);
  if (!n) return false;
  return DECEMBER_PROMO_CODE_ALIASES.some(
    (alias) => normalizeDecemberPromoCode(alias) === n,
  );
}

/**
 * 12월 코드가 아닌 입력. 난수 쿠폰인지는 Firestore eventListCodes가 판정한다.
 * @param {unknown} raw
 */
export function isEventListCouponCode(raw) {
  if (isDecemberPromoCode(raw)) return false;
  return Boolean(normalizeDecemberPromoCode(raw));
}

/**
 * 달력만으로 무제한이 되지 않는다. 12월도 기본은 limited.
 * @param {number} [nowMs] UTC epoch ms — 테스트·서버가 주입. 클라이언트 표시용 기본값은 Date.now()
 * @param {{ devRelaxed?: boolean }} [flags] dev는 환경 플래그만. 한도 값으로 추론하지 않는다
 * @returns {{ mode: QuotaMode }}
 */
export function getQuotaPolicy(nowMs = Date.now(), flags = {}) {
  if (flags.devRelaxed === true) return { mode: 'dev' };
  return { mode: 'limited' };
}

/**
 * 하위 호환 이름. 12월 **등록 창**이지 전원 무제한이 아니다.
 * @param {number} [nowMs]
 * @param {{ devRelaxed?: boolean }} [flags]
 */
export function isPromoUnlimitedPeriod(nowMs = Date.now(), flags = {}) {
  if (flags.devRelaxed === true) return false;
  return isDecemberCampaignOpen(nowMs);
}

/**
 * 빈 칸 지급을 열지. 12월 캠페인이거나 재개일이 없으면 false.
 * @param {number} [nowMs]
 */
export function isTrialGrantOpen(nowMs = Date.now()) {
  if (isDecemberCampaignOpen(nowMs)) return false;
  const resume = TRIAL_GRANT_RESUME_DAY_ID;
  if (typeof resume !== 'string' || resume.length === 0) return false;
  return kstDayIdFromUtcMs(nowMs) >= resume;
}

/**
 * 피드백 사용권 등록 기간인가. 반개구간 [01-01 00:00 KST, 02-01 00:00 KST).
 * @param {number} [nowMs]
 */
export function isFeedbackUsageRegisterPeriod(nowMs = Date.now()) {
  const t = Number(nowMs);
  if (!Number.isFinite(t)) return false;
  return (
    t >= FEEDBACK_USAGE_REGISTER_START_UTC_MS &&
    t < FEEDBACK_USAGE_REGISTER_END_UTC_MS
  );
}

/**
 * 다음 KST 자정(UTC ms). 캐시 TTL을 날짜 경계 앞에서 끊을 때 쓴다.
 * @param {number} [nowMs]
 */
export function nextKstMidnightUtcMs(nowMs = Date.now()) {
  const dayId = kstDayIdFromUtcMs(nowMs);
  const [year, month, day] = dayId.split('-').map(Number);
  return Date.UTC(year, month - 1, day + 1) - KST_OFFSET_MS;
}

/**
 * 마지막 서버 시각에서 다음 정책 경계까지. 폴백 보정이 이 시간을 넘기면 모름(limited).
 * 시작·끝은 반개구간 [START, END).
 * @param {number} nowMs
 */
export function msUntilNextPolicyBoundary(nowMs) {
  const t = Number(nowMs);
  if (!Number.isFinite(t)) return 0;
  if (t < QUOTA_PROMO_START_UTC_MS) return QUOTA_PROMO_START_UTC_MS - t;
  if (t < QUOTA_PROMO_END_UTC_MS) return QUOTA_PROMO_END_UTC_MS - t;
  return 0;
}
