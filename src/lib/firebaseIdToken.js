/**
 * 브라우저 — Firebase 현재 사용자의 ID 토큰.
 */
import { getFirebaseAuth } from './firebaseAuth.js';

/**
 * 로그인 복원이 끝나기 전에 currentUser를 읽지 않도록 대기.
 * @param {import('firebase/auth').Auth} auth
 */
async function waitForAuthReady(auth) {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
    return;
  }
  await new Promise((resolve) => {
    const unsub = auth.onAuthStateChanged(() => {
      unsub();
      resolve();
    });
  });
}

/**
 * @param {boolean} [forceRefresh=false] — true면 강제 갱신(getIdToken(true))
 * @returns {Promise<string>}
 */
export async function getFirebaseIdToken(forceRefresh = false) {
  const auth = getFirebaseAuth();
  if (!auth) return '';
  try {
    await waitForAuthReady(auth);
  } catch {
    return '';
  }
  const user = auth.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken(Boolean(forceRefresh));
  } catch {
    return '';
  }
}

/**
 * @param {boolean} [forceRefresh=false]
 * @returns {Promise<Record<string, string>>}
 */
export async function firebaseAuthHeaders(forceRefresh = false) {
  const token = await getFirebaseIdToken(forceRefresh);
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}
