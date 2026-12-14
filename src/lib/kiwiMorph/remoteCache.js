/**
 * 서버 analyze 결과 메모리 캐시 — analyzeLine이 로컬 kiwi 없을 때 사용.
 */

/** @type {Map<string, { tokens: import('./tokens.js').KiwiToken[], score?: number, surface1to1: boolean }>} */
const remoteCache = new Map();

export function clearRemoteAnalyzeCache() {
  remoteCache.clear();
}

/**
 * @param {string} text
 * @returns {{ tokens: import('./tokens.js').KiwiToken[], score?: number, surface1to1: boolean } | null}
 */
export function getRemoteAnalyze(text) {
  return remoteCache.get(String(text ?? '')) ?? null;
}

/**
 * @param {string} text
 * @param {{ tokens: import('./tokens.js').KiwiToken[], score?: number, surface1to1: boolean }} result
 */
export function putRemoteAnalyze(text, result) {
  const key = String(text ?? '');
  if (!key || !result) return;
  remoteCache.set(key, result);
}

/** @param {string} text */
export function deleteRemoteAnalyze(text) {
  remoteCache.delete(String(text ?? ''));
}

export function remoteAnalyzeCacheSize() {
  return remoteCache.size;
}
