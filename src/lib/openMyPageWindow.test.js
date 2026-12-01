/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { DECEMBER_PROMO_CODE } from './quotaPolicy.js';
import {
  buildDecemberPromoRegisterUrl,
  buildMyPageWindowUrl,
  readCouponQueryFromSearch,
} from './openMyPageWindow.js';

describe('buildMyPageWindowUrl', () => {
  it('mypage 기본', () => {
    const url = buildMyPageWindowUrl();
    expect(url.searchParams.get('window')).toBe('mypage');
    expect(url.searchParams.get('mypageSection')).toBeNull();
  });

  it('projects 섹션', () => {
    const url = buildMyPageWindowUrl('projects');
    expect(url.searchParams.get('mypageSection')).toBe('projects');
  });

  it('12월 캠페인 링크는 회원 정보와 coupon을 붙인다', () => {
    const url = buildDecemberPromoRegisterUrl();
    expect(url.searchParams.get('window')).toBe('mypage');
    expect(url.searchParams.get('mypageSection')).toBe('profile');
    expect(url.searchParams.get('coupon')).toBe(DECEMBER_PROMO_CODE);
  });

  it('coupon 쿼리를 입력창용으로 읽는다', () => {
    expect(readCouponQueryFromSearch('?coupon=수고했어%202026')).toBe(
      '수고했어 2026',
    );
  });
});
