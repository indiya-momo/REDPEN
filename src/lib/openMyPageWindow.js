/**
 * 마이페이지 보조 창 열기 (?window=mypage).
 */
import {
  DECEMBER_PROMO_CODE,
  isDecemberPromoCode,
} from './quotaPolicy.js';

export const DECEMBER_PROMO_LINK_STORAGE_KEY = 'indiya-dec-promo-link';

/**
 * @param {'overview' | 'projects' | 'profile' | string} [section]
 * @param {{ coupon?: string }} [opts]
 */
export function buildMyPageWindowUrl(section, opts = {}) {
  const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
  url.searchParams.set('window', 'mypage');
  const nav = String(section ?? '').trim();
  if (nav) {
    url.searchParams.set('mypageSection', nav);
  } else {
    url.searchParams.delete('mypageSection');
  }
  const coupon = String(opts.coupon ?? '').trim();
  if (coupon) {
    url.searchParams.set('coupon', coupon);
  }
  return url;
}

/** 공지·카카오톡에 넣는 12월 등록 주소. */
export function buildDecemberPromoRegisterUrl() {
  return buildMyPageWindowUrl('profile', { coupon: DECEMBER_PROMO_CODE });
}

/**
 * 주소의 coupon= 값을 읽는다. 입력창 채우기용이며 자동 등록하지 않는다.
 * @param {string} [search]
 */
export function readCouponQueryFromSearch(search) {
  let raw = search;
  if (raw == null) {
    try {
      raw = window.location.search;
    } catch {
      return '';
    }
  }
  try {
    return String(new URLSearchParams(raw).get('coupon') ?? '').trim();
  } catch {
    return '';
  }
}

/**
 * 링크의 coupon= 이 캠페인 코드면 입력창에 넣을 값을 이 창에 남긴다. 자동 등록은 하지 않는다.
 * @param {string} [search]
 */
export function rememberDecemberPromoLinkFromSearch(search) {
  const code = readCouponQueryFromSearch(search);
  if (!isDecemberPromoCode(code)) return false;
  try {
    sessionStorage.setItem(DECEMBER_PROMO_LINK_STORAGE_KEY, DECEMBER_PROMO_CODE);
  } catch {
    /* private mode */
  }
  return true;
}

/**
 * 링크를 눌러 들어온 코드. 캠페인이면 입력창에는 `2026수고했어` 로 넣는다.
 * @param {string} [search]
 */
export function couponInputFromDecemberPromoLink(search) {
  rememberDecemberPromoLinkFromSearch(search);
  const fromUrl = readCouponQueryFromSearch(search);
  if (isDecemberPromoCode(fromUrl)) return DECEMBER_PROMO_CODE;
  if (fromUrl) return fromUrl;
  try {
    return String(
      sessionStorage.getItem(DECEMBER_PROMO_LINK_STORAGE_KEY) ?? '',
    );
  } catch {
    return '';
  }
}

/**
 * @param {'overview' | 'projects' | 'profile' | string} [section]
 */
export function openMyPageWindow(section) {
  const url = buildMyPageWindowUrl(section).toString();
  // about:blank 로 먼저 열면 Auth 초기화 레이스가 나기 쉬워 URL 을 바로 연다.
  const win = window.open(url, 'indiya-mypage');
  if (win && !win.closed) {
    try {
      win.focus();
    } catch {
      /* ignore */
    }
  }
}
