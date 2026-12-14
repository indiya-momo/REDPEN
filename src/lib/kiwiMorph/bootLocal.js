/**
 * Kiwi 부트 — 브라우저 wasm이 이미 준비돼 있으면 그걸 쓰고,
 * 아니면 서버 ping(C) 다음 브라우저 wasm. 검수 lock은 브라우저를 기다리지 않는다.
 * JOSA·BOUNDARY ON일 때만 앱/1차 찾기에서 boot.
 * NOISE_FILTER는 1차 핫패스에 안 넣음. 2차는 `opts.phase2`로만 허용.
 * 대량 prefetch는 BOUNDARY 전용.
 */
import {
  getKiwiInstance,
  isKiwiServerMode,
  setKiwiServerMode,
} from './runtime.js';
import { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';
import { pingKiwiAnalyze } from './serverRunner.js';
import {
  isSpellingKiwiBoundaryEnabled,
  isUnifyKiwiJosaEnabled,
  isUnifyKiwiNoiseFilterEnabled,
} from '../featureFlags.js';

/** 브라우저 wasm 로드·서버 이후 요청 상한. 넘기면 heuristic·바른. */
export const KIWI_MAX_WAIT_MS = 5_000;
/** @see KIWI_MAX_WAIT_MS */
export const KIWI_BROWSER_LOAD_MAX_MS = KIWI_MAX_WAIT_MS;
/** 서버 첫 응답(콜드 스타트) 상한. 그다음 요청은 KIWI_MAX_WAIT_MS. */
export const KIWI_SERVER_FIRST_WAIT_MS = 10_000;

/**
 * Kiwi boot 여부 — 동기/서버 분석이 필요한 플래그만.
 * - VITE_UNIFY_KIWI_JOSA: 표기통일 조사 strip 등
 * - VITE_SPELLING_KIWI_BOUNDARY: 맞춤법 matchFilters + 표기통일 enrich 경계
 * NOISE_FILTER는 1차 리스트라 이 함수에 넣지 않음.
 * 2차 목록 이후 boot는 {@link bootKiwiIfNeeded} `phase2`.
 */
export function shouldBootKiwi() {
  return isUnifyKiwiJosaEnabled() || isSpellingKiwiBoundaryEnabled();
}

/** @deprecated 이름 유지 — DEV 로컬 A 게이트에 쓰이던 함수 */
export function shouldBootKiwiLocal() {
  if (!import.meta.env.DEV) return false;
  return shouldBootKiwi();
}

/**
 * @param {{ maxWaitMs?: number, phase2?: boolean, auxMorph?: boolean }} [opts]
 */
function mayBootKiwi(opts = {}) {
  if (shouldBootKiwi()) return true;
  if (opts.auxMorph === true) return true;
  return opts.phase2 === true && isUnifyKiwiNoiseFilterEnabled();
}

/**
 * 서버 ping → 성공 시 server mode. 실패·미설정 시 DEV만 브라우저 wasm.
 * 1차 찾기·App는 `shouldBootKiwi()`만. 2차 `enterPhase2`는 `{ phase2: true }`.
 * @param {{ maxWaitMs?: number, phase2?: boolean, auxMorph?: boolean }} [opts]
 * @returns {Promise<boolean>}
 */
export async function bootKiwiIfNeeded(opts = {}) {
  if (!mayBootKiwi(opts)) return false;
  if (isKiwiServerMode()) {
    // 본조 sync analyze는 로컬 wasm이 있어야 안정. DEV·auxMorph는 보강.
    if (import.meta.env.DEV || opts.auxMorph === true) {
      await ensureDevLocalWasm(opts);
    }
    return true;
  }
  try {
    if (getKiwiInstance()?.ready?.()) return true;
  } catch {
    /* continue */
  }

  const endpoint = resolveKiwiAnalyzeEndpoint();
  if (endpoint) {
    const ready = await pingKiwiAnalyze(endpoint);
    if (ready) {
      setKiwiServerMode(true);
      if (import.meta.env.DEV || opts.auxMorph === true) {
        await ensureDevLocalWasm(opts);
      }
      return true;
    }
  }

  // 본조 morph는 서버 ping 실패 시에도 로컬 wasm을 시도(프로덕션 포함)
  if (opts.auxMorph === true) {
    return bootKiwiLocalWasm(opts);
  }
  if (!import.meta.env.DEV) return false;
  return bootKiwiLocalWasm(opts);
}

/**
 * 로컬 wasm 보강 — 서버 C만 ready면 analyzeLine이 remoteCache 미스. 본조 2차는 그때 1차를 유지한다.
 * 잡음 필터·본조 동기 morph용. 대기는 maxWaitMs로 끊음.
 * @param {{ maxWaitMs?: number }} [opts]
 */
async function ensureDevLocalWasm(opts = {}) {
  try {
    if (getKiwiInstance()?.ready?.()) return true;
  } catch {
    /* load */
  }
  return bootKiwiLocalWasm(opts);
}

/**
 * DEV 브라우저 wasm (시나리오 A) — C 실패 시 폴백.
 * @param {{ maxWaitMs?: number }} [opts]
 * @returns {Promise<boolean>}
 */
async function bootKiwiLocalWasm(opts = {}) {
  try {
    if (getKiwiInstance()?.ready?.()) return true;
  } catch {
    /* load */
  }
  try {
    const { loadKiwiBrowser, shouldSkipBrowserKiwi } = await import(
      './loadBrowser.js'
    );
    if (shouldSkipBrowserKiwi()) return false;
    const kiwi = await loadKiwiBrowser({
      maxWaitMs: opts.maxWaitMs,
    });
    return Boolean(kiwi?.ready?.());
  } catch (err) {
    console.warn('[kiwiMorph] local boot 실패', err);
    return false;
  }
}

/** @deprecated use bootKiwiIfNeeded */
export async function bootKiwiLocalIfNeeded() {
  return bootKiwiIfNeeded();
}
