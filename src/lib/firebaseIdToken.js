/**
 * 브라우저 — Firebase 현재 사용자의 ID 토큰.
 */
import { getFirebaseAuth } from './firebaseAuth.js';

/** @returns {Promise<string>} */
export async function getFirebaseIdToken() {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken();
  } catch {
    return '';
  }
}

/** @returns {Promise<Record<string, string>>} */
export async function firebaseAuthHeaders() {
  const token = await getFirebaseIdToken();
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}
