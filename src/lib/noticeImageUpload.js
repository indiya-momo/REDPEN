/**
 * 공지 그림 파일 검사·Storage 올리기.
 * 경로는 notice-images/{uid}/… 이고, 규칙이 본인 uid 폴더만 쓰기를 허용한다.
 */
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import {
  firebaseApp,
  getCurrentUserSession,
  isFirebaseAuthConfigured,
} from './firebaseAuth.js';

export const NOTICE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const NOTICE_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

const EXT_TO_TYPE = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

const DEFAULT_STORAGE_BUCKET = 'indiya-757ba.firebasestorage.app';

/**
 * @param {unknown} fileName
 * @returns {string}
 */
export function altFromNoticeImageFileName(fileName) {
  const base = String(fileName ?? '')
    .replace(/\.[^.]+$/, '')
    .trim();
  return base || '이미지';
}

/**
 * @param {unknown} file
 * @returns {string}
 */
export function noticeImageContentType(file) {
  const type = String(file?.type ?? '').trim().toLowerCase();
  if (type in NOTICE_IMAGE_TYPES) return type;
  const ext = String(file?.name ?? '')
    .trim()
    .toLowerCase()
    .split('.')
    .pop();
  return EXT_TO_TYPE[ext] || '';
}

/**
 * @param {unknown} file
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateNoticeImageFile(file) {
  if (!file || typeof file !== 'object') {
    return { ok: false, message: '이미지 파일을 선택해 주세요.' };
  }
  if (!noticeImageContentType(file)) {
    return { ok: false, message: 'png, jpg, gif, webp만 올릴 수 있습니다.' };
  }
  const size = Number(file.size) || 0;
  if (size <= 0) {
    return { ok: false, message: '빈 파일은 올릴 수 없습니다.' };
  }
  if (size > NOTICE_IMAGE_MAX_BYTES) {
    return { ok: false, message: '이미지는 5MB까지 올릴 수 있습니다.' };
  }
  return { ok: true };
}

/**
 * @param {unknown} uid
 * @param {unknown} fileName
 * @param {number} [nowMs]
 * @returns {string}
 */
export function noticeImageStoragePath(uid, fileName, nowMs = Date.now()) {
  const id = String(uid ?? '').trim();
  if (!id || /[\/\\]/.test(id)) {
    throw Object.assign(new Error('로그인이 필요합니다.'), {
      code: 'unauthenticated',
    });
  }
  const raw = String(fileName ?? 'image').trim() || 'image';
  const safe = raw.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || 'image';
  return `notice-images/${id}/${Number(nowMs) || Date.now()}-${safe}`;
}

/**
 * @returns {string}
 */
function resolveStorageBucket() {
  const fromEnv = String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim();
  return fromEnv || DEFAULT_STORAGE_BUCKET;
}

/**
 * @returns {import('firebase/storage').FirebaseStorage}
 */
function getNoticeImageStorage() {
  if (!isFirebaseAuthConfigured || !firebaseApp) {
    throw Object.assign(new Error('Firebase가 설정되지 않았습니다.'), {
      code: 'failed-precondition',
    });
  }
  return getStorage(firebaseApp, `gs://${resolveStorageBucket()}`);
}

/**
 * @param {unknown} err
 * @returns {string}
 */
export function formatNoticeImageError(err) {
  const code = String(err?.code ?? '').replace(/^(storage)\//, '');
  const message = String(err?.message ?? '').trim();
  if (code === 'unauthenticated') return '로그인이 필요합니다.';
  if (code === 'unauthorized' || code === 'permission-denied') {
    return '이미지를 올릴 권한이 없습니다. 로그인을 확인해 주세요.';
  }
  if (code === 'invalid-argument') {
    return message || '이미지 파일을 확인해 주세요.';
  }
  if (code === 'retry-limit-exceeded' || code === 'unavailable') {
    return '올리기에 실패했습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (code === 'quota-exceeded') {
    return '저장 공간이 가득 찼습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (code === 'canceled') return '올리기를 취소했습니다.';
  if (/bucket|not found|404|does not exist|not been set up/i.test(`${code} ${message}`)) {
    return '이미지 저장소가 아직 없습니다. 저장소를 켠 뒤에 올릴 수 있습니다.';
  }
  if (message && !/^internal$/i.test(message)) return message;
  return '이미지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/**
 * @param {File | Blob} file
 * @returns {Promise<{ url: string, alt: string }>}
 */
export async function uploadNoticeImage(file) {
  const checked = validateNoticeImageFile(file);
  if (!checked.ok) {
    throw Object.assign(new Error(checked.message), {
      code: 'invalid-argument',
    });
  }
  const uid = String(getCurrentUserSession()?.uid ?? '').trim();
  if (!uid) {
    throw Object.assign(new Error('로그인이 필요합니다.'), {
      code: 'unauthenticated',
    });
  }
  const contentType = noticeImageContentType(file);
  const path = noticeImageStoragePath(uid, file.name);
  const storageRef = ref(getNoticeImageStorage(), path);
  await uploadBytes(storageRef, file, { contentType });
  const url = await getDownloadURL(storageRef);
  return { url, alt: altFromNoticeImageFileName(file.name) };
}
