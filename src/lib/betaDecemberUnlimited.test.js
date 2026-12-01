import { describe, expect, it } from 'vitest';
import { isBetaUnlimitedPeriodNow } from './betaDecemberUnlimited.js';

/** KST 시각을 UTC ms로 (KST = UTC+9) */
const kst = (y, m, d, h, min) => Date.UTC(y, m - 1, d, h - 9, min);

describe('isBetaUnlimitedPeriodNow — 12월 등록 창 (KST, 한도 해제 아님)', () => {
  it('11월 30일 끝은 기간 밖', () => {
    expect(isBetaUnlimitedPeriodNow(kst(2026, 11, 30, 23, 59))).toBe(false);
  });

  it('12월 1일 0시부터 기간 안', () => {
    expect(isBetaUnlimitedPeriodNow(kst(2026, 12, 1, 0, 0))).toBe(true);
  });

  it('12월 31일 23시 59분까지 기간 안', () => {
    expect(isBetaUnlimitedPeriodNow(kst(2026, 12, 31, 23, 59))).toBe(true);
  });

  it('1월 1일 0시부터 자동 종료', () => {
    expect(isBetaUnlimitedPeriodNow(kst(2027, 1, 1, 0, 0))).toBe(false);
  });
});
