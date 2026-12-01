/**
 * 오픈베타 12월 무제한 기간 (로그인 회원 전체, KST 기준 자동 종료).
 * 기간 중에는 검수·내보내기 일일 한도를 걸지 않고, 무료권·쿠폰도 지급하지 않는다.
 * 기간 판정은 betaDailyQuota.isBetaQuotaBaseEnforcedForUser 한 곳에서만 쓴다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** KST 기간 시작·끝 (YYYY-MM-DD, 끝 날짜 포함) */
export const BETA_UNLIMITED_START_DAY_ID = '2026-12-01';
export const BETA_UNLIMITED_END_DAY_ID = '2026-12-31';

/**
 * @param {number} [nowMs]
 * @returns {boolean}
 */
export function isBetaUnlimitedPeriodNow(nowMs = Date.now()) {
  const dayId = new Date(nowMs + KST_OFFSET_MS).toISOString().slice(0, 10);
  return dayId >= BETA_UNLIMITED_START_DAY_ID && dayId <= BETA_UNLIMITED_END_DAY_ID;
}
