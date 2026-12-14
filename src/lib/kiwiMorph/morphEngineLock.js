/**
 * 검수 1회용 형태소 분석기 고정 — kiwi | bareun.
 * 도중 실패 시 재시작 표시만 남기고, 검수 흐름이 처음부터 한 번 다시 돈다.
 */
import { clearKiwiAnalyzeCache } from './analyze.js';
import { pingKiwiAnalyze, resetKiwiServerLive } from './serverRunner.js';
import { clearRemoteAnalyzeCache } from './remoteCache.js';
import { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';
import { getKiwiInstance } from './runtime.js';

/** @typedef {'kiwi' | 'bareun'} MorphEngineLock */

/** @type {MorphEngineLock | null} */
let lock = null;
let restartNeeded = false;

/**
 * @param {MorphEngineLock} engine
 */
export function setMorphEngineLock(engine) {
  lock = engine === 'kiwi' || engine === 'bareun' ? engine : null;
}

/** @returns {MorphEngineLock | null} */
export function getMorphEngineLock() {
  return lock;
}

export function clearMorphEngineLock() {
  lock = null;
  restartNeeded = false;
}

export function markMorphEngineRestart() {
  restartNeeded = true;
}

export function isMorphEngineRestartNeeded() {
  return restartNeeded;
}

/** 읽고 끈다. */
export function takeMorphEngineRestart() {
  const was = restartNeeded;
  restartNeeded = false;
  return was;
}

export function clearMorphEngineRestart() {
  restartNeeded = false;
}

/**
 * 브라우저 Kiwi가 준비됐으면 그것을 쓴다.
 * 받는 중이면 끝날 때까지 기다린다. 실패·미시작 실패 시에만 서버 Kiwi → 바른.
 * 원격 캐시를 비운다.
 * @returns {Promise<MorphEngineLock>}
 */
export async function lockMorphEngineForCheck() {
  restartNeeded = false;
  resetKiwiServerLive();
  let localReady = false;
  try {
    localReady = Boolean(getKiwiInstance()?.ready?.());
  } catch {
    localReady = false;
  }
  if (!localReady) {
    try {
      const { loadKiwiBrowser, shouldSkipBrowserKiwi } = await import(
        './loadBrowser.js'
      );
      if (!shouldSkipBrowserKiwi()) {
        await loadKiwiBrowser({ maxWaitMs: 0 });
      }
    } catch {
      /* 서버·바른으로 */
    }
    try {
      localReady = Boolean(getKiwiInstance()?.ready?.());
    } catch {
      localReady = false;
    }
  }
  if (localReady) {
    setMorphEngineLock('kiwi');
    clearRemoteAnalyzeCache();
    clearKiwiAnalyzeCache();
    return 'kiwi';
  }
  let serverReady = false;
  const endpoint = resolveKiwiAnalyzeEndpoint();
  if (endpoint) {
    serverReady = await pingKiwiAnalyze(endpoint);
  }
  const engine = serverReady ? 'kiwi' : 'bareun';
  setMorphEngineLock(engine);
  clearRemoteAnalyzeCache();
  clearKiwiAnalyzeCache();
  return engine;
}
