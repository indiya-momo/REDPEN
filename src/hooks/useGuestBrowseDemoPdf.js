/**
 * 둘러보기·입장 — 샘플 원고 자동 로드 (로그인 온보딩 PRE_UPLOAD 경로와 분리).
 * 입장 로드는 loadPdfFile 안의 세션 저장을 건너뛴다.
 * 로컬 DEV에서도 자동 로드한다. 「새 업로드」로 비운 뒤에는 로컬에서만 재자동로드를 막는다.
 */
import { useEffect, useRef, useState } from 'react';
import {
  guestBrowseAllowsDemoPdfAutoLoad,
  guestBrowseAllowsLocalDevExtras,
} from '../lib/guestBrowsePolicy.js';
import {
  guestEntryDemoPdfAllowedForUid,
  subscribeGuestEntry,
} from '../lib/guestEntrySession.js';
import { fetchOnboardingSamplePdfFile } from '../lib/onboardingSamplePdf.js';

/**
 * @param {{
 *   isRestoring: boolean,
 *   hasPdf: boolean,
 *   loadPdfFile: (file: File) => Promise<unknown>,
 *   dismissPreUpload: () => void,
 *   onLoaded?: () => void,
 *   onError?: (message: string) => void,
 *   uid?: string,
 *   authReady?: boolean,
 * }} options
 */
export function useGuestBrowseDemoPdf({
  isRestoring,
  hasPdf,
  loadPdfFile,
  dismissPreUpload,
  onLoaded,
  onError,
  uid = '',
  authReady = false,
}) {
  const loadRef = useRef(/** @type {'idle' | 'loading' | 'done'} */ ('idle'));
  const [entryTick, setEntryTick] = useState(0);
  const authReadyRef = useRef(authReady);
  const uidRef = useRef(uid);
  authReadyRef.current = authReady;
  uidRef.current = uid;

  useEffect(() => subscribeGuestEntry(() => setEntryTick((n) => n + 1)), []);

  useEffect(() => {
    if (!hasPdf && loadRef.current === 'done') {
      // 로컬 DEV: 「새 업로드」후 데모가 다시 덮어쓰지 않도록 유지
      if (guestBrowseAllowsLocalDevExtras()) return;
      loadRef.current = 'idle';
    }
  }, [hasPdf]);

  useEffect(() => {
    const entryDemo = guestEntryDemoPdfAllowedForUid(uid, authReady);
    if (!entryDemo && !guestBrowseAllowsDemoPdfAutoLoad()) return undefined;
    if (isRestoring && !entryDemo) return undefined;
    if (loadRef.current !== 'idle') return undefined;
    if (!entryDemo && hasPdf) return undefined;
    if (import.meta.env.DEV) {
      const devPdf = new URLSearchParams(window.location.search).get('devPdf');
      if (devPdf) return undefined;
    }

    let cancelled = false;
    loadRef.current = 'loading';
    void (async () => {
      try {
        const file = await fetchOnboardingSamplePdfFile();
        if (cancelled) {
          loadRef.current = 'idle';
          return;
        }
        if (
          !guestEntryDemoPdfAllowedForUid(
            uidRef.current,
            authReadyRef.current,
          ) &&
          !guestBrowseAllowsDemoPdfAutoLoad()
        ) {
          loadRef.current = 'idle';
          return;
        }
        await loadPdfFile(file);
        if (cancelled) {
          loadRef.current = 'idle';
          return;
        }
        loadRef.current = 'done';
        onLoaded?.();
        dismissPreUpload();
      } catch (err) {
        loadRef.current = 'idle';
        const message =
          err instanceof Error
            ? err.message
            : '샘플 원고를 불러오지 못했습니다';
        onError?.(message);
      }
    })();

    return () => {
      cancelled = true;
      // Strict Mode 재마운트 시 loading에 고정되면 재시도가 막힌다
      if (loadRef.current === 'loading') loadRef.current = 'idle';
    };
  }, [
    entryTick,
    isRestoring,
    hasPdf,
    loadPdfFile,
    dismissPreUpload,
    onLoaded,
    onError,
    uid,
    authReady,
  ]);
}
