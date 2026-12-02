/**
 * 피드백 사용권 — 대기·등록 판정. 호출부는 Date.now()만 넘긴다.
 * 클라 nowMs는 받지 않는다.
 */
const {
  isFeedbackUsageRegisterPeriod,
  isDecemberCampaignOpen,
  isDecemberPromoCode,
  kstDayIdFromUtcMs,
  FEEDBACK_USAGE_REGISTER_START_UTC_MS,
  QUOTA_PROMO_START_UTC_MS,
  QUOTA_PROMO_END_DAY_ID,
} = require('./quotaPolicy.js');

const UNLIMITED_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_ID_RE = /^\d{4}-\d{2}-\d{2}$/;

function toPositiveMs(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

function toDayId(value) {
  return typeof value === 'string' && DAY_ID_RE.test(value) ? value : null;
}

function addDaysToDayId(dayId, days) {
  const [y, m, d] = dayId.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + days * DAY_MS;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function readUsageFields(data) {
  const raw = data && typeof data === 'object' ? data : {};
  return {
    eligibleAtMs: toPositiveMs(raw.codeCouponEligibleAtMs),
    registeredAtMs: toPositiveMs(raw.codeCouponRegisteredAtMs),
    endDayId: toDayId(raw.codeCouponEndDayId),
    decPromoRegisteredAtMs: toPositiveMs(raw.decPromoRegisteredAtMs),
    decPromoEndDayId: toDayId(raw.decPromoEndDayId),
  };
}

/**
 * 대기는 기간과 무관. 이미 있으면 그대로.
 * @param {{ eligibleAtMs: number | null, registeredAtMs: number | null }} fields
 * @param {number} nowMs
 */
function decideGrantEligible(fields, nowMs) {
  const eligibleAtMs = fields?.eligibleAtMs ?? null;
  const registeredAtMs = fields?.registeredAtMs ?? null;
  if (eligibleAtMs != null || registeredAtMs != null) {
    return {
      ok: true,
      already: true,
      eligibleAtMs: eligibleAtMs ?? registeredAtMs,
    };
  }
  return { ok: true, already: false, eligibleAtMs: nowMs };
}

/**
 * 1. 이미 등록 → 성공 (기간 밖 재시도 포함)
 * 2. 기간 밖 → 기간 오류
 * 3. 대기 없음 → not_eligible
 * 4. 등록
 * @param {{ eligibleAtMs: number | null, registeredAtMs: number | null, endDayId: string | null }} fields
 * @param {number} nowMs
 */
function decideRegister(fields, nowMs) {
  const registeredAtMs = fields?.registeredAtMs ?? null;
  const endDayId = fields?.endDayId ?? null;
  if (registeredAtMs != null) {
    return {
      ok: true,
      already: true,
      registeredAtMs,
      endDayId,
    };
  }
  if (!isFeedbackUsageRegisterPeriod(nowMs)) {
    const reason =
      Number(nowMs) < FEEDBACK_USAGE_REGISTER_START_UTC_MS
        ? 'period_before'
        : 'period_after';
    return { ok: false, reason };
  }
  if (fields?.eligibleAtMs == null) {
    return { ok: false, reason: 'not_eligible' };
  }
  const startDayId = kstDayIdFromUtcMs(nowMs);
  return {
    ok: true,
    already: false,
    registeredAtMs: nowMs,
    endDayId: addDaysToDayId(startDayId, UNLIMITED_DAYS - 1),
  };
}

/**
 * 12월 캠페인. 이미 등록이면 기간 밖 재시도도 성공.
 * @param {{
 *   decPromoRegisteredAtMs: number | null,
 *   decPromoEndDayId?: string | null,
 * }} fields
 * @param {number} nowMs
 * @param {unknown} code
 */
function decideRegisterDecember(fields, nowMs, code) {
  const registeredAtMs = fields?.decPromoRegisteredAtMs ?? null;
  const endDayId = fields?.decPromoEndDayId || QUOTA_PROMO_END_DAY_ID;
  if (registeredAtMs != null) {
    return {
      ok: true,
      already: true,
      registeredAtMs,
      endDayId,
      backfillEndDay: !fields?.decPromoEndDayId,
    };
  }
  if (!isDecemberCampaignOpen(nowMs)) {
    const reason =
      Number(nowMs) < QUOTA_PROMO_START_UTC_MS
        ? 'period_before'
        : 'period_after';
    return { ok: false, reason };
  }
  if (!isDecemberPromoCode(code)) {
    return { ok: false, reason: 'invalid_code' };
  }
  return {
    ok: true,
    already: false,
    registeredAtMs: nowMs,
    endDayId: QUOTA_PROMO_END_DAY_ID,
  };
}

module.exports = {
  UNLIMITED_DAYS,
  addDaysToDayId,
  readUsageFields,
  decideGrantEligible,
  decideRegister,
  decideRegisterDecember,
};
