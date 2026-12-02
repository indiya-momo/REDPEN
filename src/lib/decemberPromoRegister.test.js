import { describe, expect, it } from 'vitest';
import {
  DEC_PROMO_END_DAY_FIELD,
  DEC_PROMO_REGISTERED_AT_FIELD,
  decideDecemberPromoClientRegister,
  decemberPromoRuleWrite,
  timestampToMs,
} from './decemberPromoRegister.js';

const DEC_MS = Date.parse('2026-12-15T03:00:00.000Z');
const NOV_MS = Date.parse('2026-11-30T14:59:59.000Z');
const JAN_MS = Date.parse('2026-12-31T15:00:00.000Z');

describe('decideDecemberPromoClientRegister', () => {
  it('코드가 틀리면 쓰지 않는다', () => {
    expect(
      decideDecemberPromoClientRegister(undefined, 'wrong', DEC_MS),
    ).toEqual({ ok: false, reason: 'invalid_code' });
  });

  it('이미 종료일이 있으면 다시 쓰지 않는다', () => {
    expect(
      decideDecemberPromoClientRegister(
        { decPromoEndDayId: '2026-12-31', decPromoRegisteredAt: { toMillis: () => DEC_MS } },
        '2026수고했어',
        DEC_MS,
      ),
    ).toEqual({
      ok: true,
      already: true,
      endDayId: '2026-12-31',
      registeredAtMs: DEC_MS,
    });
  });

  it('12월이면 규칙 두 칸만 준비한다', () => {
    const decided = decideDecemberPromoClientRegister(
      undefined,
      '수고했어 2026',
      DEC_MS,
    );
    expect(decided).toEqual({
      ok: true,
      already: false,
      endDayId: '2026-12-31',
      registeredAtMs: null,
      fields: { decPromoEndDayId: '2026-12-31' },
    });
    if (!decided.ok || decided.already) return;
    const write = decemberPromoRuleWrite(decided.fields, 'SERVER_TS');
    expect(Object.keys(write).sort()).toEqual([
      DEC_PROMO_END_DAY_FIELD,
      DEC_PROMO_REGISTERED_AT_FIELD,
    ]);
    expect(write).toEqual({
      decPromoEndDayId: '2026-12-31',
      decPromoRegisteredAt: 'SERVER_TS',
    });
  });

  it('기간 밖이면 쓰지 않는다', () => {
    expect(
      decideDecemberPromoClientRegister(undefined, '2026수고했어', NOV_MS)
        .reason,
    ).toBe('period_before');
    expect(
      decideDecemberPromoClientRegister(undefined, '2026수고했어', JAN_MS)
        .reason,
    ).toBe('period_after');
  });
});

describe('timestampToMs', () => {
  it('Firestore Timestamp toMillis를 읽는다', () => {
    expect(timestampToMs({ toMillis: () => DEC_MS })).toBe(DEC_MS);
    expect(timestampToMs(DEC_MS)).toBe(DEC_MS);
    expect(timestampToMs(null)).toBeNull();
  });
});
