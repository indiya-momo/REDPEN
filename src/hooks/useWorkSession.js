import { useCallback, useEffect, useRef, useState } from 'react';
import { SPELLING_RULES_FP } from '../lib/builtInRules.js';
import { CAUTION_RULES_FP } from '../lib/cautionRules.js';
import { enrichCautionDoeDwaeMorph } from '../lib/cautionDoeDwaeMorphFilter.js';
import { enrichCautionKiwiMorph } from '../lib/cautionKiwiMorphFilter.js';
import { enrichCautionYaldaGaneMorph } from '../lib/cautionYaldaGaneMorphFilter.js';
import {
  restoreCheckResults,
  serializeResultVisibility,
} from '../lib/checkResultUtils.js';
import {
  extractAllPagesText,
  loadPdfFromBuffer,
} from '../lib/pdfService.js';
import {
  isPdfSizeOverMax,
  PDF_SIZE_MAX_MESSAGE,
} from '../lib/pdfSizeLimits.js';
import { showAppConfirm } from '../lib/appDialog.js';
import { isGuestBrowseActive } from '../lib/guestBrowseSession.js';
import { isGuestEntryActive } from '../lib/guestEntrySession.js';
import {
  clearWorkSession,
  getStorageHint,
  loadWorkSession,
  saveWorkSession,
} from '../lib/sessionStore.js';

/**
 * @param {ReturnType<import('./usePdfDocument.js').usePdfDocument>} pdf
 * @param {ReturnType<import('./useRuleCheck.js').useRuleCheck>} ruleCheck
 * @param {ReturnType<import('../toc-body/hooks/useTocBodyCheck.js').useTocBodyCheck>} tocCheck
 * @param {{
 *   onClearedForNewPdf?: () => void,
 *   confirmBeforeReconnect?: () => boolean | Promise<boolean>,
 *   getUnifySessionSlice?: () => {
 *     lastRunIncludesUnify?: boolean,
 *     unifyFindStats?: { searched?: boolean, itemCount?: number, findings?: number } | null,
 *     unifyResultSnapshot?: unknown,
 *   },
 *   onRestoreUnifySessionSlice?: (slice: {
 *     lastRunIncludesUnify?: boolean,
 *     unifyFindStats?: { searched?: boolean, itemCount?: number, findings?: number } | null,
 *     unifyResultSnapshot?: unknown,
 *   }) => void,
 *   uid?: string,
 *   authReady?: boolean,
 * }} [options]
 */
export function useWorkSession(pdf, ruleCheck, tocCheck, options = {}) {
  const {
    onClearedForNewPdf,
    confirmBeforeReconnect,
    getUnifySessionSlice,
    onRestoreUnifySessionSlice,
    uid = '',
    authReady = false,
  } = options;
  const onClearedForNewPdfRef = useRef(onClearedForNewPdf);
  onClearedForNewPdfRef.current = onClearedForNewPdf;
  const confirmBeforeReconnectRef = useRef(confirmBeforeReconnect);
  confirmBeforeReconnectRef.current = confirmBeforeReconnect;
  const getUnifySessionSliceRef = useRef(getUnifySessionSlice);
  getUnifySessionSliceRef.current = getUnifySessionSlice;
  const onRestoreUnifySessionSliceRef = useRef(onRestoreUnifySessionSlice);
  onRestoreUnifySessionSliceRef.current = onRestoreUnifySessionSlice;
  const [sessionHint, setSessionHint] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const restoreGenerationRef = useRef(0);

  const invalidateRestore = useCallback(() => {
    restoreGenerationRef.current += 1;
  }, []);

  const isRestoreStale = useCallback(
    (generation) => generation !== restoreGenerationRef.current,
    [],
  );

  const {
    pdfBufferRef,
    fileHandleRef,
    pdfFileName,
    pageTexts,
    currentPage,
    setPdf,
    setPdfFileName,
    setPdfByteLength,
    setPageTexts,
    pageTextsRef,
    pdfFileNameRef,
    setCurrentPage,
    setIsProcessing,
    setProgress,
    setLoadError,
    loadPdfFromFile,
    applyExtractValidation,
    resetPdfDocument,
    clearFileHandle,
    canPersist,
  } = pdf;

  const {
    spellingResults,
    consistencyResults,
    spellingSelected,
    consistencySelected,
    resultVisibility,
    spellingCheckDone,
    consistencyCheckDone,
    activeSource,
    lastAllCheckRan,
    restoreFromSession: restoreRuleCheckFromSession,
    clearAllCheckState: clearRuleCheckState,
  } = ruleCheck;

  const {
    results: tocBodyResults,
    selected: tocBodySelected,
    resultVisibility: tocBodyResultVisibility,
    checkDone: tocBodyCheckDone,
    restoreFromSession: restoreTocCheckFromSession,
    clearAllCheckState: clearTocCheckState,
  } = tocCheck;

  const clearAllCheckState = useCallback(() => {
    clearRuleCheckState();
    clearTocCheckState();
  }, [clearRuleCheckState, clearTocCheckState]);

  /** 탭·창 이탈 시 복원 데이터 제거 (PDF worker 복원 오류 방지) */
  const discardWorkSessionOnLeave = useCallback(async () => {
    invalidateRestore();
    setIsRestoring(false);
    setIsProcessing(false);
    setProgress(null);
    await clearWorkSession();
    resetPdfDocument();
    clearAllCheckState();
    setSessionHint(null);
    setLoadError(null);
  }, [
    invalidateRestore,
    resetPdfDocument,
    clearAllCheckState,
    setIsProcessing,
    setProgress,
    setLoadError,
  ]);

  const persistSession = useCallback(async () => {
    if (isGuestEntryActive() || isGuestBrowseActive()) return false;
    // pageTexts/fileName은 setState 직후 클로저가 비어 있을 수 있음 → ref 우선
    const pages =
      pageTextsRef.current?.length > 0 ? pageTextsRef.current : pageTexts;
    const name = pdfFileNameRef.current || pdfFileName;
    const handle = fileHandleRef.current;
    const buffer = pdfBufferRef.current;
    let bufferOk = false;
    try {
      bufferOk = Boolean(buffer && buffer.byteLength > 0);
    } catch {
      bufferOk = false;
    }
    if (!name || !(handle || bufferOk)) return false;

    const unifySlice = getUnifySessionSliceRef.current?.() ?? {};
    const result = await saveWorkSession({
      fileName: name,
      fileHandle: handle,
      // handle만 저장하면 F5 후 권한 제스처가 없어 복원 실패 → 버퍼도 항상 같이 둔다
      pdfBuffer: buffer ?? undefined,
      pageTexts: pages.map((p) => ({ pageNum: p.pageNum, text: p.text })),
      groupedResults: spellingResults,
      consistencyGroupedResults: consistencyResults,
      tocBodyGroupedResults: tocBodyResults,
      spellingRulesFingerprint: SPELLING_RULES_FP,
      cautionRulesFingerprint: CAUTION_RULES_FP,
      currentPage,
      selectedInstance: spellingSelected,
      consistencySelectedInstance: consistencySelected,
      tocBodySelectedInstance: tocBodySelected,
      spellingCheckDone,
      consistencyCheckDone,
      tocBodyCheckDone,
      activeCheckSource: activeSource,
      resultVisibility: serializeResultVisibility(resultVisibility),
      tocBodyResultVisibility: serializeResultVisibility(tocBodyResultVisibility),
      lastAllCheckRan: lastAllCheckRan ?? null,
      lastRunIncludesUnify: Boolean(unifySlice.lastRunIncludesUnify),
      unifyFindStats: unifySlice.unifyFindStats ?? null,
      unifyResultSnapshot: unifySlice.unifyResultSnapshot ?? null,
    });

    if (result.ok) {
      setSessionHint(
        import.meta.env.DEV ? '로컬에 저장됨 · 새로고침해도 PDF 유지' : null,
      );
    } else {
      setSessionHint('업로드 실패');
      const missingPdfData =
        typeof result.error === 'string' &&
        result.error.includes('PDF 데이터가 없습니다');
      if (missingPdfData) {
        setLoadError(null);
      } else {
        const storageHint = await getStorageHint();
        setLoadError(
          [result.error, storageHint].filter(Boolean).join(' · ') ||
            'Chrome/Edge에서 「PDF 열기」를 사용해 보세요.',
        );
      }
    }
    return result.ok;
  }, [
    pdfFileName,
    pageTexts,
    pageTextsRef,
    pdfFileNameRef,
    currentPage,
    fileHandleRef,
    pdfBufferRef,
    setLoadError,
    spellingResults,
    consistencyResults,
    tocBodyResults,
    spellingSelected,
    consistencySelected,
    tocBodySelected,
    spellingCheckDone,
    consistencyCheckDone,
    tocBodyCheckDone,
    activeSource,
    resultVisibility,
    tocBodyResultVisibility,
    lastAllCheckRan,
  ]);

  useEffect(() => {
    const generation = restoreGenerationRef.current;
    const mounted = { current: true };

    (async () => {
      // 둘러보기·입장은 저장본을 열지 않는다. 기다리면 이전 원고가 샘플과 번쩍인다.
      const guestRestoreBlocked = () =>
        (isGuestEntryActive() || isGuestBrowseActive()) &&
        !String(uid ?? '').trim();
      if (guestRestoreBlocked()) {
        if (mounted.current) setIsRestoring(false);
        return;
      }
      const saved = await loadWorkSession();
      if (!mounted.current || isRestoreStale(generation)) return;
      if (guestRestoreBlocked()) {
        setIsRestoring(false);
        return;
      }
      if (!saved) {
        setIsRestoring(false);
        return;
      }

      if (saved.needFilePermission && saved.fileHandle) {
        clearAllCheckState();
        fileHandleRef.current = saved.fileHandle;
        pdfFileNameRef.current = saved.fileName;
        setPdfFileName(saved.fileName);
        setPdfByteLength(saved.pdfByteLength ?? null);
        setSessionHint('이전 PDF — 아래 「PDF 다시 연결」을 누르세요');
        setLoadError(null);
        setIsRestoring(false);
        return;
      }

      // 이미 열어 둔 PDF는 용량 상한으로 저장본을 지우지 않는다.
      // (PDF 열기는 100MB를 넘겨도 열리고, F5 때만 드롭존으로 떨어지던 원인)

      setIsProcessing(true);
      setProgress({ current: 0, total: 1, phase: 'restore' });
      setSessionHint('이전 작업 복원 중…');
      clearAllCheckState();

      try {
        // 워커 transfer 대비: ref에는 복사본, getDocument에도 별도 복사( loadPdfFromBuffer 내부 )
        const kept = saved.pdfBuffer.slice(0);
        pdfBufferRef.current = kept;
        if (saved.fileHandle) fileHandleRef.current = saved.fileHandle;
        pdfFileNameRef.current = saved.fileName;
        setPdfFileName(saved.fileName);
        setPdfByteLength(
          saved.pdfByteLength ?? saved.pdfBuffer?.byteLength ?? null,
        );
        const doc = await loadPdfFromBuffer(kept);
        if (!mounted.current || isRestoreStale(generation)) return;

        const page = Math.min(
          Math.max(1, saved.currentPage ?? 1),
          doc.numPages,
        );
        setCurrentPage(page);

        const pages = await extractAllPagesText(doc, (current, total) => {
          if (mounted.current && !isRestoreStale(generation)) {
            setProgress({ current, total, phase: 'restore' });
          }
        });
        if (!mounted.current || isRestoreStale(generation)) return;

        const applied = await applyExtractValidation(doc, pages, {
          sizeBytes: saved.pdfByteLength ?? saved.pdfBuffer?.byteLength ?? 0,
        });
        if (!mounted.current || isRestoreStale(generation)) return;
        if (!applied.ok) {
          setSessionHint(null);
          // 게이트 실패 시에도 저장본은 유지 — 잘못된 프로브 PDF가 실PDF를 지우는 일 방지
          return;
        }

        const restoredChecks = restoreCheckResults({
          spellingRulesFingerprint: saved.spellingRulesFingerprint,
          cautionRulesFingerprint: saved.cautionRulesFingerprint,
          groupedResults: saved.groupedResults,
          consistencyGroupedResults: saved.consistencyGroupedResults,
          tocBodyGroupedResults: saved.tocBodyGroupedResults,
        });

        if (!restoredChecks.staleRules) {
          // 저장본에 남은 가는(가다) 오탐을 복원 직후 다시 걷는다.
          const spellingResults =
            restoredChecks.spelling.length > 0
              ? await enrichCautionKiwiMorph(
                  await enrichCautionDoeDwaeMorph(
                    await enrichCautionYaldaGaneMorph(
                      restoredChecks.spelling,
                      pages,
                    ),
                    pages,
                  ),
                  pages,
                )
              : restoredChecks.spelling;
          if (!mounted.current || isRestoreStale(generation)) return;
          restoreRuleCheckFromSession({
            spellingResults,
            consistencyResults: restoredChecks.consistency,
            resultVisibility: saved.resultVisibility ?? undefined,
            spellingSelected: saved.selectedInstance ?? null,
            consistencySelected: saved.consistencySelectedInstance ?? null,
            spellingCheckDone: saved.spellingCheckDone,
            consistencyCheckDone: saved.consistencyCheckDone,
            activeSource:
              saved.activeCheckSource === 'consistency'
                ? 'consistency'
                : 'spelling',
            lastAllCheckRan: saved.lastAllCheckRan ?? null,
          });
          onRestoreUnifySessionSliceRef.current?.({
            lastRunIncludesUnify: Boolean(
              saved.lastRunIncludesUnify ?? saved.lastAllCheckRan?.unify,
            ),
            unifyFindStats: saved.unifyFindStats ?? null,
            unifyResultSnapshot: saved.unifyResultSnapshot ?? null,
          });
          if (restoredChecks.tocBody.length > 0 || saved.tocBodyCheckDone) {
            restoreTocCheckFromSession({
              results: restoredChecks.tocBody,
              resultVisibility: saved.tocBodyResultVisibility ?? undefined,
              selected: saved.tocBodySelectedInstance ?? null,
              checkDone: saved.tocBodyCheckDone,
            });
          }
        }

        const hasCheckWork =
          !restoredChecks.staleRules &&
          (saved.spellingCheckDone ||
            saved.consistencyCheckDone ||
            saved.tocBodyCheckDone);
        const savedAtLabel = new Date(saved.savedAt).toLocaleString('ko-KR');
        setSessionHint(
          hasCheckWork
            ? `PDF·검수 결과 복원됨 · ${saved.fileName} (${savedAtLabel})`
            : `PDF 복원됨 · ${saved.fileName} (${savedAtLabel}) — 검사는 다시 실행하세요`,
        );
      } catch (err) {
        if (mounted.current && !isRestoreStale(generation)) {
          setLoadError(
            err instanceof Error ? err.message : '이전 작업 복원 실패',
          );
          setSessionHint(null);
        }
        // 복원 실패해도 저장본은 지우지 않는다 — F5 재시도·재연결 여지
      } finally {
        if (mounted.current && !isRestoreStale(generation)) {
          setIsProcessing(false);
          setProgress(null);
          setIsRestoring(false);
        }
      }
    })();

    return () => {
      mounted.current = false;
    };
    // uid·authReady가 바뀌면 복원을 다시 시도한다. 그 외 값으로 다시 돌리지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- retry only when auth identity changes
  }, [uid, authReady]);

  const persistSessionRef = useRef(persistSession);
  persistSessionRef.current = persistSession;

  useEffect(() => {
    if (isRestoring || !pdfBufferRef.current || !pageTexts.length) return;

    const t = setTimeout(() => {
      void persistSessionRef.current();
    }, 300);

    const onHide = () => {
      void persistSessionRef.current();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);

    return () => {
      clearTimeout(t);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
    };
  }, [
    isRestoring,
    pdfBufferRef,
    pageTexts.length,
    spellingResults,
    consistencyResults,
    tocBodyResults,
    resultVisibility,
    tocBodyResultVisibility,
    spellingCheckDone,
    consistencyCheckDone,
    tocBodyCheckDone,
    currentPage,
  ]);

  const openPdfWithPicker = useCallback(async () => {
    clearAllCheckState();
    onClearedForNewPdfRef.current?.();
    clearFileHandle();
    invalidateRestore();

    try {
      const [handle] = await window.showOpenFilePicker({
        types: [
          {
            description: 'PDF',
            accept: { 'application/pdf': ['.pdf'] },
          },
        ],
        multiple: false,
      });
      fileHandleRef.current = handle;
      const file = await handle.getFile();
      await loadPdfFromFile(file);
      await persistSession();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setLoadError(err instanceof Error ? err.message : 'PDF 열기 실패');
      resetPdfDocument();
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [
    clearAllCheckState,
    clearFileHandle,
    invalidateRestore,
    fileHandleRef,
    loadPdfFromFile,
    persistSession,
    resetPdfDocument,
    setIsProcessing,
    setProgress,
    setLoadError,
  ]);

  const reconnectPdfFile = useCallback(async () => {
    const confirmReconnect = confirmBeforeReconnectRef.current;
    if (confirmReconnect) {
      const ok = await confirmReconnect();
      if (!ok) return;
    }
    if (!fileHandleRef.current) {
      await openPdfWithPicker();
      return;
    }
    setLoadError(null);
    invalidateRestore();
    setIsProcessing(true);
    setProgress({ current: 0, total: 1, phase: 'restore' });
    try {
      const file = await fileHandleRef.current.getFile();
      await loadPdfFromFile(file);
      await persistSession();
      setSessionHint('파일 다시 연결됨');
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : '파일 연결 실패 — PDF 열기로 다시 선택하세요',
      );
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  }, [
    fileHandleRef,
    invalidateRestore,
    openPdfWithPicker,
    loadPdfFromFile,
    persistSession,
    setLoadError,
    setIsProcessing,
    setProgress,
  ]);

  const loadPdfFile = useCallback(
    async (file) => {
      if (!file) return;
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setLoadError('PDF 파일만 업로드할 수 있습니다.');
        return;
      }
      if (isPdfSizeOverMax(file.size)) {
        setLoadError(PDF_SIZE_MAX_MESSAGE);
        return;
      }

      clearAllCheckState();
      onClearedForNewPdfRef.current?.();
      clearFileHandle();
      invalidateRestore();

      try {
        await loadPdfFromFile(file);
        await persistSession();
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'PDF 로드 실패');
        resetPdfDocument();
      } finally {
        setIsProcessing(false);
        setProgress(null);
      }
    },
    [
      clearAllCheckState,
      clearFileHandle,
      invalidateRestore,
      loadPdfFromFile,
      persistSession,
      resetPdfDocument,
      setIsProcessing,
      setProgress,
      setLoadError,
    ],
  );

  const handleFileChange = useCallback(
    async (e) => {
      const file = e.target.files?.[0];
      await loadPdfFile(file);
      if (pdf.fileRef.current) pdf.fileRef.current.value = '';
    },
    [loadPdfFile, pdf.fileRef],
  );

  const handleClearSession = useCallback(async ({ extraMessage } = {}) => {
    const body =
      '저장된 PDF와 검사 결과를 이 브라우저에서 삭제합니다. 계속할까요?' +
      (extraMessage ? `\n${extraMessage}` : '');
    if (!confirm(body)) {
      return;
    }
    await discardWorkSessionOnLeave();
  }, [discardWorkSessionOnLeave]);

  /** 로그인 사용자 「새 업로드」— AppDialog 확인 후 세션 종료 */
  const handleEndWork = useCallback(async ({ extraMessage } = {}) => {
    const ok = await showAppConfirm({
      title: '안내',
      message:
        '현재 작업을 종료하고 업로드 대기 화면으로 돌아가시겠습니까?\nPDF는 삭제되며 작업 내용은 저장되지 않습니다' +
        (extraMessage ? `\n${extraMessage}` : ''),
    });
    if (!ok) return;
    await discardWorkSessionOnLeave();
  }, [discardWorkSessionOnLeave]);

  return {
    sessionHint,
    isRestoring,
    persistSession,
    openPdfWithPicker,
    reconnectPdfFile,
    loadPdfFile,
    handleFileChange,
    handleClearSession,
    handleEndWork,
  };
}
