/**
 * 샘플 PDF 자동 로드 1회 가드.
 * Strict Mode 재마운트·loadPdfFile 정체성 변경에도 fetch를 다시 시작하지 않는다.
 * beginGuestEntry / beginGuestBrowse에서만 idle로 되돌린다.
 */

/** @type {'idle' | 'loading' | 'done'} */
let gate = 'idle';

export function getGuestDemoPdfLoadGate() {
  return gate;
}

/** @param {'idle' | 'loading' | 'done'} next */
export function setGuestDemoPdfLoadGate(next) {
  gate = next;
}

export function resetGuestDemoPdfLoadGate() {
  gate = 'idle';
}
