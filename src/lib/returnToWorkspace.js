/** localStorage — popup·탭 간 검수 화면 복귀 신호 (sessionStorage는 창마다 분리됨) */
export const RETURN_TO_MAIN_STORAGE_KEY = 'indiya-reopen-main';

export function markReturnToMainWorkspace() {
  try {
    localStorage.setItem(RETURN_TO_MAIN_STORAGE_KEY, '1');
  } catch {
    /* private mode */
  }
}

/** reload 직후 초기 screen을 main으로 잡을 때 (플래그는 consume 시 제거) */
export function shouldReopenMainWorkspace() {
  try {
    return localStorage.getItem(RETURN_TO_MAIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function consumeReturnToMainWorkspace() {
  try {
    if (localStorage.getItem(RETURN_TO_MAIN_STORAGE_KEY) !== '1') return false;
    localStorage.removeItem(RETURN_TO_MAIN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearReturnToMainWorkspace() {
  try {
    localStorage.removeItem(RETURN_TO_MAIN_STORAGE_KEY);
  } catch {
    /* private mode */
  }
}

/** @returns {URL} */
function buildMainWorkspaceUrl() {
  const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
  url.search = '';
  url.hash = '';
  return url;
}

/**
 * 보조 창(도움말·맞춤법·마이페이지)을 건너뛰고 검수 화면 opener를 찾는다.
 * @returns {Window | null}
 */
function getAliveWorkspaceOpener() {
  let current = window.opener;
  const seen = new Set();
  while (current && current !== window && !current.closed) {
    if (seen.has(current)) break;
    seen.add(current);
    try {
      const auxWindow = new URLSearchParams(
        current.location?.search ?? '',
      ).get('window');
      if (!auxWindow) return current;
      current = current.opener;
    } catch {
      return current;
    }
  }
  return null;
}

/** 마이페이지 → 검수 화면 복귀 (뒤로가기·게스트). 프로젝트 전환은 저장만 — 메인에서 picker+reload */
export function returnToWorkspace() {
  const mainUrl = buildMainWorkspaceUrl();
  const opener = getAliveWorkspaceOpener();

  if (opener) {
    try {
      opener.focus();
    } catch {
      /* cross-origin focus blocked */
    }

    try {
      window.close();
    } catch {
      /* close blocked */
    }

    // close() 성공 여부를 동기적으로 알 수 없음 — 실패·차단 시 같은 탭에서 메인으로 이동
    window.setTimeout(() => {
      if (!window.closed) {
        markReturnToMainWorkspace();
        window.location.replace(mainUrl.toString());
      }
    }, 0);
    return;
  }

  // opener 없음(단독 탭·메인 창 닫힘): close()만 하면 창 전체가 사라짐 → 메인 URL로 이동
  markReturnToMainWorkspace();
  window.location.replace(mainUrl.toString());
}
