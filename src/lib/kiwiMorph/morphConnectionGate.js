/**
 * 형태소 연결 실패 — fillMorphRemoteCache가 남긴 표시.
 * 첫 prefetch만 보면 일부 성공 뒤 ③·④  individually 비는 구멍을 못 막는다.
 */

/** 키위·바른 연결 실패 시 화면 문구(바이트 고정) */
export const MORPH_CONNECTION_FAILED_MESSAGE = '형태소 분석 연결 실패';

let failed = false;

export function clearMorphConnectionFailure() {
  failed = false;
}

export function markMorphConnectionFailure() {
  failed = true;
}

export function isMorphConnectionFailed() {
  return failed;
}

/**
 * 읽고 끈다. 검수 끝 한 번 확인용.
 * @returns {boolean}
 */
export function takeMorphConnectionFailure() {
  const was = failed;
  failed = false;
  return was;
}
