/**
 * 브라우저 Kiwi 로드 — DEV는 /@kiwi/* (kiwiDevModelsPlugin),
 * 배포·미리보기는 /kiwi/v<버전>/ (정적 파일).
 * 로드는 백그라운드에서 이어질 수 있고, 호출측은 maxWaitMs 후 null로 진행 가능.
 */
import { KiwiBuilder } from 'kiwi-nlp';
import { KIWI_MAX_WAIT_MS, KIWI_BROWSER_LOAD_MAX_MS } from './bootLocal.js';
import {
  KIWI_BROWSER_MODEL_FILES,
  resolveKiwiBrowserModelBaseUrl,
  resolveKiwiBrowserWasmUrl,
} from './kiwiBrowserAssetMeta.js';
import { KIWI_DEFAULT_USER_WORDS } from './userDict.js';
import { setKiwiInstance, getKiwiInstance } from './runtime.js';

export { KIWI_MAX_WAIT_MS, KIWI_BROWSER_LOAD_MAX_MS };

const MODEL_FILES = KIWI_BROWSER_MODEL_FILES;

/** @type {Promise<import('kiwi-nlp').Kiwi | null> | null} */
let loadPromise = null;

/**
 * 휴대폰·데이터 절약이면 브라우저 wasm·모델(~92MB)을 받지 않는다.
 * @param {{
 *   userAgentData?: { mobile?: boolean },
 *   userAgent?: string,
 *   connection?: { saveData?: boolean },
 * } | undefined} [nav]
 */
export function shouldSkipBrowserKiwi(nav) {
  const n =
    nav ??
    (typeof navigator !== 'undefined' ? navigator : undefined);
  if (!n) return false;
  if (n.connection?.saveData === true) return true;
  if (n.userAgentData?.mobile === true) return true;
  return /Android|iPhone|iPad|Mobile/i.test(String(n.userAgent ?? ''));
}

/**
 * @param {string} url
 * @returns {Promise<Uint8Array>}
 */
async function fetchBytes(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Kiwi fetch failed ${res.status}: ${url}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @returns {Promise<T>}
 */
function raceWithTimeout(promise, ms) {
  if (!(ms > 0)) return promise;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('KIWI_LOAD_TIMEOUT');
      // @ts-expect-error code
      err.code = 'KIWI_LOAD_TIMEOUT';
      reject(err);
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * @param {{
 *   wasmUrl?: string,
 *   modelBaseUrl?: string,
 *   userWords?: { word: string, tag?: string, score?: number }[],
 *   register?: boolean,
 *   force?: boolean,
 *   maxWaitMs?: number,
 * }} [opts]
 * @returns {Promise<import('kiwi-nlp').Kiwi | null>}
 */
export async function loadKiwiBrowser(opts = {}) {
  if (shouldSkipBrowserKiwi()) return null;
  if (!opts.force && getKiwiInstance()?.ready?.()) {
    return getKiwiInstance();
  }

  const maxWaitMs =
    typeof opts.maxWaitMs === 'number' ? opts.maxWaitMs : KIWI_MAX_WAIT_MS;

  if (!opts.force && loadPromise) {
    try {
      return await raceWithTimeout(loadPromise, maxWaitMs);
    } catch (err) {
      if (err?.code === 'KIWI_LOAD_TIMEOUT') {
        console.warn(
          '[kiwiMorph] 로컬 로드 대기 초과 — heuristic 유지 (백그라운드 계속)',
        );
        return getKiwiInstance();
      }
      return null;
    }
  }

  loadPromise = (async () => {
    const wasmUrl = opts.wasmUrl || resolveKiwiBrowserWasmUrl();
    const modelBase = (
      opts.modelBaseUrl || resolveKiwiBrowserModelBaseUrl()
    ).replace(/\/$/, '');

    /** @type {Record<string, Uint8Array>} */
    const modelFiles = {};
    try {
      await Promise.all(
        MODEL_FILES.map(async (name) => {
          modelFiles[name] = await fetchBytes(`${modelBase}/${name}`);
        }),
      );
    } catch (err) {
      console.warn('[kiwiMorph] 로컬 모델 로드 실패 — heuristic 유지', err);
      return null;
    }

    try {
      const builder = await KiwiBuilder.create(wasmUrl);
      const kiwi = await builder.build({
        modelFiles,
        modelType: 'cong',
        loadDefaultDict: true,
        loadMultiDict: true,
        loadTypoDict: false,
        userWords: opts.userWords ?? [...KIWI_DEFAULT_USER_WORDS],
      });
      if (opts.register !== false) {
        setKiwiInstance(kiwi);
      }
      return kiwi;
    } catch (err) {
      console.warn('[kiwiMorph] Kiwi build 실패 — heuristic 유지', err);
      return null;
    }
  })();

  try {
    return await raceWithTimeout(loadPromise, maxWaitMs);
  } catch (err) {
    if (err?.code === 'KIWI_LOAD_TIMEOUT') {
      console.warn(
        '[kiwiMorph] 로컬 로드 대기 초과 — heuristic 유지 (백그라운드 계속)',
      );
      return getKiwiInstance();
    }
    loadPromise = null;
    return null;
  }
}

/** 화면을 막지 않고 뒤에서 받기. 이미 준비됐거나 받는 중이면 그대로 둔다. */
export function prefetchKiwiBrowser() {
  if (shouldSkipBrowserKiwi()) return;
  void loadKiwiBrowser({ maxWaitMs: 1 });
}
