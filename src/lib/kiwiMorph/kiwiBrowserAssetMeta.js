/** kiwi-nlp 패키지 버전 — wasm 파일명·경로에 넣는다. */
export const KIWI_NLP_WASM_VERSION = '0.23.0';
/** GitHub kiwi_model_v0.23.1_base (fetch-kiwi-model.mjs와 같음). */
export const KIWI_MODEL_ASSET_VERSION = '0.23.1';

/** loadBrowser.js 가 받는 모델 8개 */
export const KIWI_BROWSER_MODEL_FILES = [
  'combiningRule.txt',
  'default.dict',
  'extract.mdl',
  'multi.dict',
  'sj.morph',
  'cong.mdl',
  'nounchr.mdl',
  'dialect.dict',
];

export const KIWI_BROWSER_WASM_FILE = 'kiwi-wasm.wasm';

export function kiwiBrowserWasmPublicPath() {
  return `/kiwi/v${KIWI_NLP_WASM_VERSION}/${KIWI_BROWSER_WASM_FILE}`;
}

export function kiwiBrowserModelPublicBase() {
  return `/kiwi/v${KIWI_MODEL_ASSET_VERSION}`;
}

/**
 * @param {{ VITE_KIWI_WASM_URL?: string, DEV?: boolean } | undefined} env
 */
export function resolveKiwiBrowserWasmUrl(env = import.meta.env) {
  const fromEnv = String(env?.VITE_KIWI_WASM_URL ?? '').trim();
  if (fromEnv) return fromEnv;
  if (env?.DEV) return '/@kiwi/wasm';
  return kiwiBrowserWasmPublicPath();
}

/**
 * @param {{ VITE_KIWI_MODEL_BASE_URL?: string, DEV?: boolean } | undefined} env
 */
export function resolveKiwiBrowserModelBaseUrl(env = import.meta.env) {
  const fromEnv = String(env?.VITE_KIWI_MODEL_BASE_URL ?? '').trim();
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (env?.DEV) return '/@kiwi/models';
  return kiwiBrowserModelPublicBase();
}
