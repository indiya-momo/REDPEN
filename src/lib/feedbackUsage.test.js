import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  addDaysToDayId,
  decideGrantEligible,
  decideRegister,
  decideRegisterDecember,
} = require('../../functions/feedbackUsage.js');

const DEC_MS = Date.parse('2026-12-15T03:00:00.000Z');
const JAN1_MS = Date.parse('2026-12-31T15:00:00.000Z');
const JAN31_LAST_MS = Date.parse('2027-01-31T14:59:59.999Z');
const FEB1_MS = Date.parse('2027-01-31T15:00:00.000Z');

describe('decideGrantEligible', () => {
  it('비어 있으면 지금 시각으로 대기를 연다', () => {
    expect(
      decideGrantEligible({ eligibleAtMs: null, registeredAtMs: null }, DEC_MS),
    ).toEqual({ ok: true, already: false, eligibleAtMs: DEC_MS });
  });

  it('이미 대기면 그대로 성공', () => {
    expect(
      decideGrantEligible(
        { eligibleAtMs: 1, registeredAtMs: null },
        DEC_MS,
      ),
    ).toEqual({ ok: true, already: true, eligibleAtMs: 1 });
  });

  it('이미 등록이어도 대기 호출은 성공', () => {
    expect(
      decideGrantEligible(
        { eligibleAtMs: null, registeredAtMs: 9 },
        DEC_MS,
      ),
    ).toEqual({ ok: true, already: true, eligibleAtMs: 9 });
  });
});

describe('decideRegister', () => {
  it('이미 등록이면 기간 밖 재시도도 성공', () => {
    expect(
      decideRegister(
        {
          eligibleAtMs: JAN31_LAST_MS,
          registeredAtMs: JAN31_LAST_MS,
          endDayId: '2027-02-06',
        },
        FEB1_MS,
      ),
    ).toEqual({
      ok: true,
      already: true,
      registeredAtMs: JAN31_LAST_MS,
      endDayId: '2027-02-06',
    });
  });

  it('12월에는 대기만 있고 등록은 거절', () => {
    expect(
      decideRegister(
        { eligibleAtMs: DEC_MS, registeredAtMs: null, endDayId: null },
        DEC_MS,
      ),
    ).toEqual({ ok: false, reason: 'period_before' });
  });

  it('2월 1일이고 등록이 없으면 기간 후', () => {
    expect(
      decideRegister(
        { eligibleAtMs: JAN1_MS, registeredAtMs: null, endDayId: null },
        FEB1_MS,
      ),
    ).toEqual({ ok: false, reason: 'period_after' });
  });

  it('1월이어도 대기가 없으면 거절', () => {
    expect(
      decideRegister(
        { eligibleAtMs: null, registeredAtMs: null, endDayId: null },
        JAN1_MS,
      ),
    ).toEqual({ ok: false, reason: 'not_eligible' });
  });

  it('1월 1일 등록은 7일 끝날이 1월 7일', () => {
    expect(
      decideRegister(
        { eligibleAtMs: DEC_MS, registeredAtMs: null, endDayId: null },
        JAN1_MS,
      ),
    ).toEqual({
      ok: true,
      already: false,
      registeredAtMs: JAN1_MS,
      endDayId: '2027-01-07',
    });
  });
});

describe('decideRegisterDecember', () => {
  it('이미 등록이면 기간 밖 재시도도 성공', () => {
    expect(
      decideRegisterDecember(
        { decPromoRegisteredAtMs: DEC_MS },
        FEB1_MS,
        '수고했어 2026',
      ),
    ).toEqual({
      ok: true,
      already: true,
      registeredAtMs: DEC_MS,
      endDayId: '2026-12-31',
      backfillEndDay: true,
    });
  });

  it('이미 종료일이 있으면 다시 채우지 않는다', () => {
    expect(
      decideRegisterDecember(
        {
          decPromoRegisteredAtMs: DEC_MS,
          decPromoEndDayId: '2026-12-31',
        },
        FEB1_MS,
        '2026수고했어',
      ),
    ).toEqual({
      ok: true,
      already: true,
      registeredAtMs: DEC_MS,
      endDayId: '2026-12-31',
      backfillEndDay: false,
    });
  });

  it('12월이고 코드가 맞으면 등록', () => {
    expect(
      decideRegisterDecember(
        { decPromoRegisteredAtMs: null },
        DEC_MS,
        '수고했어2026',
      ),
    ).toEqual({
      ok: true,
      already: false,
      registeredAtMs: DEC_MS,
      endDayId: '2026-12-31',
    });
  });

  it('12월이어도 코드가 틀리면 거절', () => {
    expect(
      decideRegisterDecember(
        { decPromoRegisteredAtMs: null },
        DEC_MS,
        'FREE',
      ),
    ).toEqual({ ok: false, reason: 'invalid_code' });
  });

  it('1월이면 기간 후', () => {
    expect(
      decideRegisterDecember(
        { decPromoRegisteredAtMs: null },
        JAN1_MS,
        '수고했어 2026',
      ),
    ).toEqual({ ok: false, reason: 'period_after' });
  });
});

describe('decideRegister 1월 31일', () => {
  it('1월 31일 등록은 2월 6일까지', () => {
    expect(addDaysToDayId('2027-01-31', 6)).toBe('2027-02-06');
    expect(
      decideRegister(
        { eligibleAtMs: DEC_MS, registeredAtMs: null, endDayId: null },
        JAN31_LAST_MS,
      ).endDayId,
    ).toBe('2027-02-06');
  });
});
