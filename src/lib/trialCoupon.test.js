import { describe, expect, it } from 'vitest';
import {
  TRIAL_POLICY,
  addDaysToDayId,
  canActivateCoupon,
  couponActiveEndDayId,
  couponClaimDeadlineDayId,
  describeDecemberPromo,
  describeFeedbackUsage,
  describeTrialCoupon,
  emptyTrialState,
  freePassEndsAtMs,
  getCouponStatus,
  isDecemberPromoActive,
  isFeedbackUsageActive,
  isFreePassActive,
  isTrialUnlimitedNow,
  shouldHideQuotaLines,
  kstDayIdFromMs,
  normalizeTrialState,
  planTrialGrant,
} from './trialCoupon.js';

/** KST 2026-11-28 12:00 */
const NOON_1128 = Date.UTC(2026, 10, 28, 3, 0, 0);
const HOUR = 60 * 60 * 1000;

describe('기한 상수', () => {
  it('24시간·7일·30일이 한 곳에 있다', () => {
    expect(TRIAL_POLICY.freePassHours).toBe(24);
    expect(TRIAL_POLICY.couponUnlimitedDays).toBe(7);
    expect(TRIAL_POLICY.couponClaimWindowDays).toBe(30);
  });
});

describe('날짜 계산(한국 날짜)', () => {
  it('UTC로는 전날이어도 한국 날짜로 센다', () => {
    expect(kstDayIdFromMs(Date.UTC(2026, 10, 27, 16, 0, 0))).toBe('2026-11-28');
    expect(kstDayIdFromMs(Date.UTC(2026, 10, 27, 14, 59, 59))).toBe('2026-11-27');
  });

  it('월·연 경계를 넘긴다', () => {
    expect(addDaysToDayId('2026-11-28', 3)).toBe('2026-12-01');
    expect(addDaysToDayId('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysToDayId('2028-02-27', 2)).toBe('2028-02-29');
  });
});

describe('24시간 무료권 — 시각 기준', () => {
  const state = { ...emptyTrialState(), freePassStartedAtMs: NOON_1128 };

  it('시작 전·시작 시각부터 24시간 전까지만 진행 중', () => {
    expect(isFreePassActive(state, NOON_1128 - 1)).toBe(false);
    expect(isFreePassActive(state, NOON_1128)).toBe(true);
    expect(isFreePassActive(state, NOON_1128 + 24 * HOUR - 1)).toBe(true);
    expect(isFreePassActive(state, NOON_1128 + 24 * HOUR)).toBe(false);
    expect(freePassEndsAtMs(NOON_1128)).toBe(NOON_1128 + 24 * HOUR);
  });

  it('시작 시각이 없으면 진행 중이 아니다', () => {
    expect(isFreePassActive(emptyTrialState(), NOON_1128)).toBe(false);
  });

  it('자정을 넘겨도 시각 기준 24시간이 유지된다', () => {
    const late = Date.UTC(2026, 10, 28, 14, 0, 0); // KST 23:00
    const s = { ...emptyTrialState(), freePassStartedAtMs: late };
    expect(isFreePassActive(s, late + 10 * HOUR)).toBe(true);
    expect(isFreePassActive(s, late + 25 * HOUR)).toBe(false);
  });
});

describe('7일 쿠폰 — 한국 날짜 기준', () => {
  it('받은 날로부터 30일 후까지 실행할 수 있다', () => {
    expect(couponClaimDeadlineDayId('2026-11-28')).toBe('2026-12-28');
  });

  it('실행한 날 포함 7일째까지 사용 중', () => {
    expect(couponActiveEndDayId('2026-11-28')).toBe('2026-12-04');
  });

  it('받기만 하고 실행 전이면 unclaimed, 기한 다음 날부터 expired', () => {
    const state = { ...emptyTrialState(), couponGrantedDayId: '2026-11-28' };
    expect(getCouponStatus(state, NOON_1128).phase).toBe('unclaimed');
    const lastDay = Date.UTC(2026, 11, 28, 3, 0, 0);
    expect(getCouponStatus(state, lastDay).phase).toBe('unclaimed');
    const nextDay = Date.UTC(2026, 11, 28, 15, 0, 0); // KST 12-29 00:00
    expect(getCouponStatus(state, nextDay).phase).toBe('expired');
    expect(canActivateCoupon(state, nextDay)).toBe(false);
  });

  it('실행한 날 포함 7일 동안 active, 8일째부터 used', () => {
    const state = {
      ...emptyTrialState(),
      couponGrantedDayId: '2026-11-20',
      couponActivatedDayId: '2026-11-28',
    };
    expect(getCouponStatus(state, NOON_1128).phase).toBe('active');
    const day7 = Date.UTC(2026, 11, 4, 14, 59, 0); // KST 12-04 23:59
    expect(getCouponStatus(state, day7).phase).toBe('active');
    const day8 = Date.UTC(2026, 11, 4, 15, 0, 0); // KST 12-05 00:00
    expect(getCouponStatus(state, day8).phase).toBe('used');
  });

  it('실행했으면 받은 지 30일이 지나도 expired가 아니라 사용 기록을 따른다', () => {
    const state = {
      ...emptyTrialState(),
      couponGrantedDayId: '2026-01-01',
      couponActivatedDayId: '2026-01-10',
    };
    expect(getCouponStatus(state, NOON_1128).phase).toBe('used');
  });

  it('받은 날이 없으면 none', () => {
    expect(getCouponStatus(emptyTrialState(), NOON_1128).phase).toBe('none');
  });
});

describe('isTrialUnlimitedNow', () => {
  it('무료권만 진행 중이어도 무제한', () => {
    const s = { ...emptyTrialState(), freePassStartedAtMs: NOON_1128 };
    expect(isTrialUnlimitedNow(s, NOON_1128 + HOUR)).toBe(true);
  });

  it('무료권이 끝나도 쿠폰 사용 중이면 무제한', () => {
    const s = {
      freePassStartedAtMs: NOON_1128 - 48 * HOUR,
      couponGrantedDayId: '2026-11-26',
      couponActivatedDayId: '2026-11-28',
    };
    expect(isTrialUnlimitedNow(s, NOON_1128)).toBe(true);
  });

  it('둘 다 끝나면 일일 검수권으로 복귀', () => {
    const s = {
      freePassStartedAtMs: NOON_1128 - 48 * HOUR,
      couponGrantedDayId: '2026-11-01',
      couponActivatedDayId: '2026-11-10',
    };
    expect(isTrialUnlimitedNow(s, NOON_1128)).toBe(false);
  });

  it('쿠폰을 받기만 하고 실행 전이면 무제한이 아니다', () => {
    const s = {
      freePassStartedAtMs: NOON_1128 - 48 * HOUR,
      couponGrantedDayId: '2026-11-28',
      couponActivatedDayId: null,
    };
    expect(isTrialUnlimitedNow(s, NOON_1128)).toBe(false);
  });
});

describe('planTrialGrant — 비어 있는 칸만', () => {
  it('아무것도 없으면 둘 다 채운다', () => {
    expect(planTrialGrant(emptyTrialState(), NOON_1128)).toEqual({
      freePassStartedAtMs: NOON_1128,
      couponGrantedDayId: '2026-11-28',
    });
  });

  it('이미 있는 칸은 건드리지 않는다(로그인마다 재시작 금지)', () => {
    const s = {
      freePassStartedAtMs: 1000,
      couponGrantedDayId: '2026-11-01',
      couponActivatedDayId: null,
    };
    expect(planTrialGrant(s, NOON_1128)).toEqual({});
  });

  it('한 칸만 비어 있으면 그 칸만 채운다', () => {
    const s = { ...emptyTrialState(), freePassStartedAtMs: 1000 };
    expect(planTrialGrant(s, NOON_1128)).toEqual({
      couponGrantedDayId: '2026-11-28',
    });
  });
});

describe('normalizeTrialState', () => {
  it('잘못된 값은 null', () => {
    expect(
      normalizeTrialState({
        freePassStartedAtMs: 'x',
        couponGrantedDayId: '2026/11/28',
        couponActivatedDayId: 5,
      }),
    ).toEqual(emptyTrialState());
    expect(normalizeTrialState(null)).toEqual(emptyTrialState());
  });
});

describe('describeTrialCoupon — 카드 문구', () => {
  it('실행 전', () => {
    const s = { ...emptyTrialState(), couponGrantedDayId: '2026-11-28' };
    const d = describeTrialCoupon(s, NOON_1128);
    expect(d.status).toBe('7일 무제한 사용권 · 12월 28일까지 실행 가능');
    expect(d.canActivate).toBe(true);
  });

  it('사용 중', () => {
    const s = {
      ...emptyTrialState(),
      couponGrantedDayId: '2026-11-28',
      couponActivatedDayId: '2026-11-28',
    };
    const d = describeTrialCoupon(s, NOON_1128);
    expect(d.status).toBe('사용 중 · 12월 4일까지');
    expect(d.canActivate).toBe(false);
  });

  it('사용 완료·기한 만료', () => {
    const used = {
      ...emptyTrialState(),
      couponGrantedDayId: '2026-11-01',
      couponActivatedDayId: '2026-11-10',
    };
    expect(describeTrialCoupon(used, NOON_1128).status).toBe('사용 완료');
    const expired = { ...emptyTrialState(), couponGrantedDayId: '2026-10-01' };
    expect(describeTrialCoupon(expired, NOON_1128).status).toBe('기한 만료');
  });

  it('무료권 진행 중이면 시각으로 안내한다', () => {
    const s = { ...emptyTrialState(), freePassStartedAtMs: NOON_1128 };
    expect(describeTrialCoupon(s, NOON_1128).freePassLine).toBe(
      '24시간 무료권 사용 중 · 11월 29일 12시 00분까지',
    );
  });
});

describe('12월 캠페인 등록', () => {
  const DEC = Date.parse('2026-11-30T15:00:00.000Z');
  const JAN = Date.parse('2026-12-31T15:00:00.000Z');

  it('등록하지 않으면 12월에도 무제한이 아니다', () => {
    expect(isTrialUnlimitedNow(emptyTrialState(), DEC)).toBe(false);
    expect(isDecemberPromoActive(emptyTrialState(), DEC)).toBe(false);
    expect(describeDecemberPromo(emptyTrialState(), DEC).canRegister).toBe(true);
    expect(describeDecemberPromo(emptyTrialState(), DEC).status).toBe('');
    expect(describeDecemberPromo(emptyTrialState(), DEC).hint).toContain(
      '검수 결과 다운로드',
    );
    expect(describeDecemberPromo(emptyTrialState(), DEC).reregisterNotice).toContain(
      '다시 입력해 등록해 주세요',
    );
  });

  it('등록한 계정만 12월 31일까지 무제한', () => {
    const s = {
      ...emptyTrialState(),
      decPromoRegisteredAtMs: DEC,
      decPromoEndDayId: '2026-12-31',
    };
    expect(isDecemberPromoActive(s, DEC)).toBe(true);
    expect(isTrialUnlimitedNow(s, DEC)).toBe(true);
    expect(shouldHideQuotaLines(s, DEC)).toBe(true);
    expect(isDecemberPromoActive(s, JAN)).toBe(false);
    expect(isTrialUnlimitedNow(s, JAN)).toBe(false);
    expect(shouldHideQuotaLines(s, JAN)).toBe(false);
    expect(describeDecemberPromo(s, DEC).status).toBe(
      '[26/12/01 ~ 26/12/31(만료일) 무제한 사용 쿠폰이 등록되었습니다]',
    );
  });

  it('등록 시각만 있고 종료일이 없으면 로컬 등록으로 보지 않는다', () => {
    const s = { ...emptyTrialState(), decPromoRegisteredAtMs: DEC };
    expect(isDecemberPromoActive(s, DEC)).toBe(false);
    expect(isTrialUnlimitedNow(s, DEC)).toBe(false);
    expect(describeDecemberPromo(s, DEC).canRegister).toBe(true);
    expect(describeDecemberPromo(s, DEC).reregisterNotice).toContain(
      '다시 입력해 등록해 주세요',
    );
  });
});

describe('피드백 사용권', () => {
  const JAN1 = Date.parse('2026-12-31T15:00:00.000Z');
  const JAN8 = Date.parse('2027-01-07T15:00:00.000Z');

  it('등록 기간 동안만 무제한', () => {
    const s = {
      ...emptyTrialState(),
      codeCouponEligibleAtMs: 1,
      codeCouponRegisteredAtMs: JAN1,
      codeCouponEndDayId: '2027-01-07',
    };
    expect(isFeedbackUsageActive(s, JAN1)).toBe(true);
    expect(isTrialUnlimitedNow(s, JAN1)).toBe(true);
    expect(isFeedbackUsageActive(s, JAN8)).toBe(false);
    expect(isTrialUnlimitedNow(s, JAN8)).toBe(false);
  });

  it('대기는 무제한이 아니다', () => {
    const s = { ...emptyTrialState(), codeCouponEligibleAtMs: 1 };
    expect(isTrialUnlimitedNow(s, JAN1)).toBe(false);
    expect(describeFeedbackUsage(s, JAN1, 'promo_unlimited').canRegister).toBe(
      false,
    );
    expect(describeFeedbackUsage(s, JAN1, 'limited').canRegister).toBe(true);
    expect(describeFeedbackUsage(s, JAN1, 'limited').status).toBe(
      '등록 가능 · 1월 31일까지',
    );
  });
});
