/**
 * 로그인 없이 샘플 원고로 들어가는 입장 (sessionStorage + 메모리 폴백).
 * 둘러보기 세션(indiya-guest-browse-v1)과 따로 둔다.
 * 작업 안내 말풍선·칩 삭제·프로젝트 이름 잠금은 켜지 않는다.
 */
import { resetGuestDemoPdfLoadGate } from './guestDemoPdfLoadGate.js';

const STORAGE_KEY = 'indiya-guest-entry-v1';
const CHANGE_EVENT = 'indiya-guest-entry-change';

/** 내 파일 시도 안내. 확정 문장 그대로. */
export const GUEST_ENTRY_OWN_FILE_MESSAGE =
  '인디야 회원은 전 기능 사용 가능';

/** @type {boolean} */
let memoryFlag = false;

/**
 * 입장 종료 직후 언마운트 저장이 레거시 키에 쓰이지 않게 한 턴만 막는다.
 * @type {boolean}
 */
let suppressAnonymousRulePersist = false;

/** @type {ReturnType<typeof setTimeout> | 0} */
let suppressTimer = 0;

function readStore() {
  if (typeof sessionStorage === 'undefined') return memoryFlag;
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return memoryFlag;
  }
}

function writeStore(active) {
  memoryFlag = active;
  if (typeof sessionStorage !== 'undefined') {
    try {
      if (active) sessionStorage.setItem(STORAGE_KEY, '1');
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* memoryFlag만 유지 */
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

/** 입장 플래그가 바뀌면 샘플 로드가 다시 보게 한다. */
export function subscribeGuestEntry(listener) {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => listener();
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** @returns {boolean} */
export function isGuestEntryActive() {
  return readStore();
}

export function beginGuestEntry() {
  resetGuestDemoPdfLoadGate();
  writeStore(true);
}

export function endGuestEntry() {
  writeStore(false);
  suppressAnonymousRulePersist = true;
  if (typeof setTimeout !== 'function') return;
  clearTimeout(suppressTimer);
  suppressTimer = setTimeout(() => {
    suppressAnonymousRulePersist = false;
    suppressTimer = 0;
  }, 0);
}

/** 작업 화면에 머무를 수 있다 */
export function guestEntryAllowsWorkspaceStay() {
  return isGuestEntryActive();
}

/** 샘플 PDF 자동 열기 */
export function guestEntryAllowsDemoPdfAutoLoad() {
  return isGuestEntryActive();
}

/**
 * 입장 샘플은 인증이 끝났고 uid가 없을 때만. 로그인된 회원 화면에는 열지 않는다.
 * @param {string | undefined} [uid]
 * @param {boolean} [authReady]
 */
export function guestEntryDemoPdfAllowedForUid(uid, authReady) {
  return (
    isGuestEntryActive() &&
    authReady === true &&
    !String(uid ?? '').trim()
  );
}

/** 검수·결과 목록 */
export function guestEntryAllowsCheckAndResults() {
  return isGuestEntryActive();
}

/**
 * uid가 비어 있고 입장이 켜져 있거나, 방금 끄고 저장 플러시가 남아 있으면 true.
 * @param {string | undefined} [uid]
 */
export function guestEntrySkipsAnonymousRulePersist(uid) {
  if (String(uid ?? '').trim()) return false;
  return isGuestEntryActive() || suppressAnonymousRulePersist;
}

/**
 * @param {string} search `?` 포함 또는 없는 쿼리
 * @returns {boolean}
 */
export function locationRequestsGuestEntry(search) {
  const params = new URLSearchParams(stripQueryMark(search));
  return params.get('enter') === '1';
}

/**
 * utm_* 만 남긴다. 값은 분석용으로 길이를 자른다.
 * @param {string} search
 * @returns {Record<string, string>}
 */
export function readUtmParams(search) {
  const params = new URLSearchParams(stripQueryMark(search));
  /** @type {Record<string, string>} */
  const utm = {};
  for (const [key, value] of params.entries()) {
    if (!key.startsWith('utm_')) continue;
    const text = String(value ?? '').trim();
    if (!text) continue;
    utm[key] = text.slice(0, 120);
  }
  return utm;
}

/**
 * enter만 뺀 쿼리. 앞에 `?` 가 없으면 빈 문자열.
 * @param {string} search
 * @returns {string}
 */
export function stripEnterFromSearch(search) {
  const params = new URLSearchParams(stripQueryMark(search));
  params.delete('enter');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * @param {string} search
 */
function stripQueryMark(search) {
  const text = String(search ?? '');
  return text.startsWith('?') ? text.slice(1) : text;
}
