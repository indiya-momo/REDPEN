/**
 * Cloud Function용 기간 정책. src/lib/quotaPolicy.js 와 같은 UTC+9 고정 오프셋.
 * nowMs는 함수 런타임 Date.now() (UTC).
 * 달력만으로 무제한이 되지 않는다.
 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const QUOTA_PROMO_START_DAY_ID = '2026-12-01';
const QUOTA_PROMO_END_DAY_ID = '2026-12-31';
const QUOTA_PROMO_START_UTC_MS = Date.parse('2026-11-30T15:00:00.000Z');
const QUOTA_PROMO_END_UTC_MS = Date.parse('2026-12-31T15:00:00.000Z');
const FEEDBACK_USAGE_REGISTER_START_UTC_MS = Date.parse(
  '2026-12-31T15:00:00.000Z',
);
const FEEDBACK_USAGE_REGISTER_END_UTC_MS = Date.parse(
  '2027-01-31T15:00:00.000Z',
);
const DECEMBER_PROMO_CODE = '2026수고했어';
const DECEMBER_PROMO_CODE_ALIASES = [DECEMBER_PROMO_CODE, '수고했어 2026'];

function kstDayIdFromUtcMs(nowMs) {
  return new Date(Number(nowMs) + KST_OFFSET_MS).toISOString().slice(0, 10);
}

function isDecemberCampaignOpen(nowMs) {
  const t = Number(nowMs);
  if (!Number.isFinite(t)) return false;
  return t >= QUOTA_PROMO_START_UTC_MS && t < QUOTA_PROMO_END_UTC_MS;
}

function normalizeDecemberPromoCode(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, '');
}

function isDecemberPromoCode(raw) {
  const n = normalizeDecemberPromoCode(raw);
  if (!n) return false;
  return DECEMBER_PROMO_CODE_ALIASES.some(
    (alias) => normalizeDecemberPromoCode(alias) === n,
  );
}

function getQuotaPolicy(nowMs) {
  return { mode: 'limited', serverNowMs: nowMs };
}

function isFeedbackUsageRegisterPeriod(nowMs) {
  const t = Number(nowMs);
  if (!Number.isFinite(t)) return false;
  return (
    t >= FEEDBACK_USAGE_REGISTER_START_UTC_MS &&
    t < FEEDBACK_USAGE_REGISTER_END_UTC_MS
  );
}

module.exports = {
  getQuotaPolicy,
  kstDayIdFromUtcMs,
  isDecemberCampaignOpen,
  isDecemberPromoCode,
  normalizeDecemberPromoCode,
  isFeedbackUsageRegisterPeriod,
  DECEMBER_PROMO_CODE,
  QUOTA_PROMO_START_DAY_ID,
  QUOTA_PROMO_END_DAY_ID,
  QUOTA_PROMO_START_UTC_MS,
  QUOTA_PROMO_END_UTC_MS,
  FEEDBACK_USAGE_REGISTER_START_UTC_MS,
  FEEDBACK_USAGE_REGISTER_END_UTC_MS,
};
