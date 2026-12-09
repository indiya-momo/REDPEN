/**
 * 구글 로그인을 막 끝낸 탭만 — 저장 프로젝트를 자동으로 열지 않는다.
 * 불러오기(선택 후 reload)와 F5는 sessionStorage에 이 표시가 없다.
 */
const KEY = 'indiya-fresh-login-workspace';

export function markFreshLoginWorkspace() {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    /* ignore */
  }
}

export function isFreshLoginWorkspacePending() {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function consumeFreshLoginWorkspace() {
  try {
    const pending = sessionStorage.getItem(KEY) === '1';
    if (pending) sessionStorage.removeItem(KEY);
    return pending;
  } catch {
    return false;
  }
}
