/**
 * 12월 쿠폰 등록 — Cloud Functions 없이 Firestore 규칙이 허용하는 두 칸만 쓴다.
 * 로컬 시각만으로 무제한을 주지 않는다. 종료일·serverTimestamp 는 규칙이 막는다.
 */
import {
  QUOTA_PROMO_END_DAY_ID,
  QUOTA_PROMO_START_UTC_MS,
  isDecemberCampaignOpen,
  isDecemberPromoCode,
} from './quotaPolicy.js';

export const DEC_PROMO_END_DAY_FIELD = 'decPromoEndDayId';
export const DEC_PROMO_REGISTERED_AT_FIELD = 'decPromoRegisteredAt';

/**
 * @param {unknown} value
 * @returns {number | null}
 */
export function timestampToMs(value) {
  if (value && typeof value.toMillis === 'function') {
    const ms = Number(value.toMillis());
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

/**
 * @param {Record<string, unknown> | undefined} data
 * @param {unknown} code
 * @param {number} [nowMs]
 * @returns {{
 *   ok: true,
 *   already: boolean,
 *   endDayId: string,
 *   registeredAtMs: number | null,
 *   fields?: { decPromoEndDayId: string },
 * } | { ok: false, reason: string }}
 */
export function decideDecemberPromoClientRegister(
  data,
  code,
  nowMs = Date.now(),
) {
  if (!isDecemberPromoCode(code)) {
    return { ok: false, reason: 'invalid_code' };
  }
  const endDayId =
    typeof data?.[DEC_PROMO_END_DAY_FIELD] === 'string'
      ? data[DEC_PROMO_END_DAY_FIELD]
      : null;
  if (endDayId) {
    return {
      ok: true,
      already: true,
      endDayId,
      registeredAtMs: timestampToMs(data?.[DEC_PROMO_REGISTERED_AT_FIELD]),
    };
  }
  if (!isDecemberCampaignOpen(nowMs)) {
    return {
      ok: false,
      reason: nowMs < QUOTA_PROMO_START_UTC_MS ? 'period_before' : 'period_after',
    };
  }
  return {
    ok: true,
    already: false,
    endDayId: QUOTA_PROMO_END_DAY_ID,
    registeredAtMs: null,
    fields: {
      [DEC_PROMO_END_DAY_FIELD]: QUOTA_PROMO_END_DAY_ID,
    },
  };
}

/**
 * Firestore 규칙 decemberPromoFirstCreate / FirstUpdate 와 같은 두 칸.
 * @param {{ decPromoEndDayId: string }} fields
 * @param {unknown} registeredAt
 */
export function decemberPromoRuleWrite(fields, registeredAt) {
  return {
    [DEC_PROMO_END_DAY_FIELD]: fields.decPromoEndDayId,
    [DEC_PROMO_REGISTERED_AT_FIELD]: registeredAt,
  };
}
