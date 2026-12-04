/**
 * Vercel api/ · Vite 개발 프록시 공용 — Firebase ID 토큰 검증.
 * 클라이언트 번들에서 import 하지 말 것.
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function readServiceAccount() {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (raw) {
    return JSON.parse(raw);
  }
  const clientEmail = String(process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = String(process.env.FIREBASE_PRIVATE_KEY || '')
    .replace(/\\n/g, '\n')
    .trim();
  const projectId = String(
    process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      '',
  ).trim();
  if (clientEmail && privateKey && projectId) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function getAdminAuth() {
  if (!getApps().length) {
    const sa = readServiceAccount();
    if (sa) {
      initializeApp({ credential: cert(sa) });
    } else {
      initializeApp();
    }
  }
  return getAuth();
}

/**
 * @param {string | string[] | undefined} header
 * @returns {string}
 */
export function parseBearerToken(header) {
  const raw = Array.isArray(header) ? header[0] : header;
  const value = String(raw ?? '').trim();
  const m = /^Bearer\s+(\S+)/i.exec(value);
  return m ? m[1] : '';
}

/**
 * @param {{ headers?: Record<string, string | string[] | undefined> }} req
 * @param {{ verifyIdToken?: (token: string) => Promise<unknown> }} [opts]
 * @returns {Promise<{ ok: true } | { ok: false, status: 401, error: 'UNAUTHENTICATED' }>}
 */
export async function verifyFirebaseBearer(req, opts = {}) {
  const headers = req?.headers ?? {};
  const token = parseBearerToken(
    headers.authorization ?? headers.Authorization,
  );
  if (!token) {
    return { ok: false, status: 401, error: 'UNAUTHENTICATED' };
  }
  const verify =
    opts.verifyIdToken ?? ((t) => getAdminAuth().verifyIdToken(t));
  try {
    await verify(token);
    return { ok: true };
  } catch {
    return { ok: false, status: 401, error: 'UNAUTHENTICATED' };
  }
}
