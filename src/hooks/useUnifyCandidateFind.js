/**
 * 표기 통일 찾기 실행을 패널 밖으로 붙인다.
 * 패널은 runFind를 등록하고, runAllCheck가 같은 실행을 부른다.
 */

import { useEffect, useRef } from 'react';
import { isSameManuscriptRecheckFree } from '../lib/allCheckEstimate.js';

/** @typedef {{
 *   skipQuota?: boolean,
 *   skipConfirm?: boolean,
 *   skipAfterAlert?: boolean,
 *   skipBusyGuard?: boolean,
 *   skipPreview?: boolean, // listReady는 하고, 쪽 이동(focusInst)만 건너뜀
 * }} UnifyFindRunOptions */

/** @type {null | ((opts?: UnifyFindRunOptions) => Promise<unknown>)} */
let registeredUnifyFind = null;
let paidManuscriptKey = '';

/**
 * @param {string} key
 */
export function rememberAllCheckPaidKey(key) {
  paidManuscriptKey = String(key || '');
}

/**
 * @param {import('../lib/pdfService.js').PageData[] | null | undefined} pageTexts
 * @param {UnifyFindRunOptions} [options]
 */
export function shouldSkipUnifyFindQuota(pageTexts, options = {}) {
  return (
    Boolean(options.skipQuota) ||
    isSameManuscriptRecheckFree(paidManuscriptKey, pageTexts)
  );
}

/**
 * @param {(opts?: UnifyFindRunOptions) => Promise<unknown>} runFind
 */
export function registerUnifyCandidateFind(runFind) {
  registeredUnifyFind = runFind;
  return () => {
    if (registeredUnifyFind === runFind) registeredUnifyFind = null;
  };
}

/**
 * @param {UnifyFindRunOptions} [options]
 */
export async function runRegisteredUnifyCandidateFind(options = {}) {
  if (typeof registeredUnifyFind !== 'function') {
    return { ok: false, skipped: true, reason: 'unregistered' };
  }
  return registeredUnifyFind(options);
}

/**
 * 패널이 만든 runFind를 runAllCheck가 부를 수 있게 붙인다.
 * @param {(opts?: UnifyFindRunOptions) => Promise<unknown>} runFind
 */
export function useUnifyCandidateFind(runFind) {
  const ref = useRef(runFind);
  ref.current = runFind;
  useEffect(() => {
    const bound = (opts) => ref.current(opts);
    return registerUnifyCandidateFind(bound);
  }, []);
}
