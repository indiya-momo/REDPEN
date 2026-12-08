import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DECEMBER_PROMO_CODE,
  FEEDBACK_USAGE_REGISTER_END_UTC_MS,
  FEEDBACK_USAGE_REGISTER_START_UTC_MS,
  QUOTA_PROMO_END_DAY_ID,
  QUOTA_PROMO_END_UTC_MS,
  QUOTA_PROMO_START_DAY_ID,
  QUOTA_PROMO_START_UTC_MS,
  TRIAL_GRANT_RESUME_DAY_ID,
  getQuotaPolicy,
  isDecemberCampaignOpen,
  isDecemberPromoCode,
  isEventListCouponCode,
  isFeedbackUsageRegisterPeriod,
  isPromoUnlimitedPeriod,
  isTrialGrantOpen,
  kstDayIdFromUtcMs,
  msUntilNextPolicyBoundary,
  nextKstMidnightUtcMs,
} from './quotaPolicy.js';

const require = createRequire(import.meta.url);
const functionsQuotaPolicy = require('../../functions/quotaPolicy.js');

describe('kstDayIdFromUtcMs — UTC+9 고정', () => {
  it('12-01 00:00 KST는 UTC 전날 15:00', () => {
    expect(kstDayIdFromUtcMs(Date.parse('2026-11-30T15:00:00.000Z'))).toBe(
      '2026-12-01',
    );
  });

  it('01-01 00:00 KST는 UTC 전날 15:00', () => {
    expect(kstDayIdFromUtcMs(Date.parse('2026-12-31T15:00:00.000Z'))).toBe(
      '2027-01-01',
    );
  });
});

describe('getQuotaPolicy — 달력만으로 무제한이 되지 않는다', () => {
  it('12-01 00:00 KST 직전은 limited, 등록 창도 닫힘', () => {
    const nowMs = Date.parse('2026-11-30T14:59:59.999Z');
    expect(getQuotaPolicy(nowMs)).toEqual({ mode: 'limited' });
    expect(isDecemberCampaignOpen(nowMs)).toBe(false);
    expect(isPromoUnlimitedPeriod(nowMs)).toBe(false);
  });

  it('12-01 00:00 KST 직후도 mode는 limited, 등록 창만 열림', () => {
    const nowMs = Date.parse('2026-11-30T15:00:00.000Z');
    expect(getQuotaPolicy(nowMs)).toEqual({ mode: 'limited' });
    expect(isDecemberCampaignOpen(nowMs)).toBe(true);
    expect(isPromoUnlimitedPeriod(nowMs)).toBe(true);
  });

  it('01-01 00:00 KST 직전도 mode는 limited, 등록 창은 열림', () => {
    const nowMs = Date.parse('2026-12-31T14:59:59.999Z');
    expect(getQuotaPolicy(nowMs)).toEqual({ mode: 'limited' });
    expect(isDecemberCampaignOpen(nowMs)).toBe(true);
  });

  it('01-01 00:00 KST 직후는 limited, 등록 창 닫힘', () => {
    const nowMs = Date.parse('2026-12-31T15:00:00.000Z');
    expect(getQuotaPolicy(nowMs)).toEqual({ mode: 'limited' });
    expect(isDecemberCampaignOpen(nowMs)).toBe(false);
    expect(isPromoUnlimitedPeriod(nowMs)).toBe(false);
  });

  it('devRelaxed가 true면 날짜와 무관하게 dev', () => {
    const nowMs = Date.parse('2026-11-30T14:59:59.999Z');
    expect(getQuotaPolicy(nowMs, { devRelaxed: true })).toEqual({
      mode: 'dev',
    });
  });

  it('한도 값으로는 mode를 바꾸지 않는다', () => {
    expect(getQuotaPolicy(Date.parse('2026-06-15T03:00:00.000Z'))).toEqual({
      mode: 'limited',
    });
  });

  it('Q4 재개일 기본은 꺼짐', () => {
    expect(TRIAL_GRANT_RESUME_DAY_ID).toBeNull();
    expect(
      isTrialGrantOpen(Date.parse('2026-06-15T03:00:00.000Z')),
    ).toBe(false);
    expect(
      isTrialGrantOpen(Date.parse('2027-01-01T00:00:00.000Z')),
    ).toBe(false);
  });
});

describe('정책 경계 — 반개구간 [START, END)', () => {
  it('시작은 포함, 끝은 미만', () => {
    expect(kstDayIdFromUtcMs(QUOTA_PROMO_START_UTC_MS)).toBe(
      QUOTA_PROMO_START_DAY_ID,
    );
    expect(getQuotaPolicy(QUOTA_PROMO_START_UTC_MS).mode).toBe('limited');
    expect(isDecemberCampaignOpen(QUOTA_PROMO_START_UTC_MS)).toBe(true);
    expect(kstDayIdFromUtcMs(QUOTA_PROMO_END_UTC_MS - 1)).toBe(
      QUOTA_PROMO_END_DAY_ID,
    );
    expect(getQuotaPolicy(QUOTA_PROMO_END_UTC_MS - 1).mode).toBe('limited');
    expect(isDecemberCampaignOpen(QUOTA_PROMO_END_UTC_MS - 1)).toBe(true);
    expect(kstDayIdFromUtcMs(QUOTA_PROMO_END_UTC_MS)).toBe('2027-01-01');
    expect(getQuotaPolicy(QUOTA_PROMO_END_UTC_MS).mode).toBe('limited');
  });

  it('다음 KST 자정은 그날 15:00 UTC', () => {
    expect(nextKstMidnightUtcMs(QUOTA_PROMO_START_UTC_MS)).toBe(
      Date.parse('2026-12-01T15:00:00.000Z'),
    );
    expect(msUntilNextPolicyBoundary(QUOTA_PROMO_END_UTC_MS - 1)).toBe(1);
    expect(msUntilNextPolicyBoundary(QUOTA_PROMO_END_UTC_MS)).toBe(0);
  });
});

describe('firestore.rules 프로모션 상수가 정책 함수와 같다', () => {
  it('시작·끝(미만)이 QUOTA_PROMO_* UTC와 같다', () => {
    const rulesPath = join(
      dirname(fileURLToPath(import.meta.url)),
      '../../firestore.rules',
    );
    const rules = readFileSync(rulesPath, 'utf8');
    expect(rules).toMatch(
      /request\.time >= timestamp\.date\(2026,\s*11,\s*30\) \+ duration\.value\(15,\s*'h'\)/,
    );
    expect(rules).toMatch(
      /request\.time < timestamp\.date\(2026,\s*12,\s*31\) \+ duration\.value\(15,\s*'h'\)/,
    );
    expect(QUOTA_PROMO_START_UTC_MS).toBe(
      Date.parse('2026-11-30T15:00:00.000Z'),
    );
    expect(QUOTA_PROMO_END_UTC_MS).toBe(
      Date.parse('2026-12-31T15:00:00.000Z'),
    );
  });

  it('12월 첫 쓰기는 종료일·서버 시각 두 칸만, 카운터 +1은 그대로', () => {
    const rulesPath = join(
      dirname(fileURLToPath(import.meta.url)),
      '../../firestore.rules',
    );
    const rules = readFileSync(rulesPath, 'utf8');
    expect(QUOTA_PROMO_END_DAY_ID).toBe('2026-12-31');
    expect(rules).toMatch(/v == '2026-12-31'/);
    expect(rules).toMatch(
      /decPromoRegisteredAt == request\.time/,
    );
    expect(rules).toContain('function decemberPromoFirstCreate()');
    expect(rules).toContain('function decemberPromoFirstUpdate()');
    expect(rules).toContain("!('decPromoEndDayId' in resource.data)");
    expect(rules).toMatch(
      /spellingCount == resource\.data\.get\('spellingCount', 0\) \+ 1/,
    );
    expect(rules).toMatch(
      /match \/betaDailyUsage\/\{userId\}[\s\S]*allow delete: if false;/,
    );
  });
});

describe('isFeedbackUsageRegisterPeriod — 1월 등록 (KST)', () => {
  it('01-01 00:00 KST 직전은 닫힘, 직후는 열림', () => {
    expect(
      isFeedbackUsageRegisterPeriod(Date.parse('2026-12-31T14:59:59.999Z')),
    ).toBe(false);
    expect(
      isFeedbackUsageRegisterPeriod(Date.parse('2026-12-31T15:00:00.000Z')),
    ).toBe(true);
  });

  it('02-01 00:00 KST 직전은 열림, 직후는 닫힘', () => {
    expect(
      isFeedbackUsageRegisterPeriod(Date.parse('2027-01-31T14:59:59.999Z')),
    ).toBe(true);
    expect(
      isFeedbackUsageRegisterPeriod(Date.parse('2027-01-31T15:00:00.000Z')),
    ).toBe(false);
  });

  it('클라·서버 상수가 같다', () => {
    expect(FEEDBACK_USAGE_REGISTER_START_UTC_MS).toBe(
      functionsQuotaPolicy.FEEDBACK_USAGE_REGISTER_START_UTC_MS,
    );
    expect(FEEDBACK_USAGE_REGISTER_END_UTC_MS).toBe(
      functionsQuotaPolicy.FEEDBACK_USAGE_REGISTER_END_UTC_MS,
    );
  });
});

describe('12월 캠페인 코드', () => {
  it('띄어쓰기를 무시하고 2026수고했어·수고했어 2026을 받는다', () => {
    expect(isDecemberPromoCode('2026수고했어')).toBe(true);
    expect(isDecemberPromoCode('2026 수고했어')).toBe(true);
    expect(isDecemberPromoCode('수고했어 2026')).toBe(true);
    expect(isDecemberPromoCode('수고했어2026')).toBe(true);
    expect(isDecemberPromoCode('DEC2026')).toBe(false);
    expect(DECEMBER_PROMO_CODE).toBe('2026수고했어');
    expect(isEventListCouponCode(DECEMBER_PROMO_CODE)).toBe(false);
    expect(isEventListCouponCode('A1B2C3D4')).toBe(true);
    expect(isEventListCouponCode('')).toBe(false);
  });

  it('클라·서버 상수가 같다', () => {
    expect(functionsQuotaPolicy.DECEMBER_PROMO_CODE).toBe(DECEMBER_PROMO_CODE);
    expect(functionsQuotaPolicy.QUOTA_PROMO_END_DAY_ID).toBe(QUOTA_PROMO_END_DAY_ID);
    expect(
      functionsQuotaPolicy.isDecemberCampaignOpen(QUOTA_PROMO_START_UTC_MS),
    ).toBe(true);
  });
});

describe('functions/quotaPolicy.js — 클라와 같은 UTC+9 경계', () => {
  it('12-01·01-01 KST 직전·직후가 클라 getQuotaPolicy와 같다', () => {
    const samples = [
      Date.parse('2026-11-30T14:59:59.999Z'),
      Date.parse('2026-11-30T15:00:00.000Z'),
      Date.parse('2026-12-31T14:59:59.999Z'),
      Date.parse('2026-12-31T15:00:00.000Z'),
    ];
    for (const nowMs of samples) {
      expect(functionsQuotaPolicy.getQuotaPolicy(nowMs).mode).toBe(
        getQuotaPolicy(nowMs).mode,
      );
    }
  });
});
