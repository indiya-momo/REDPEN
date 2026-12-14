/**
 * 프로덕션·미리보기용 브라우저 Kiwi 정적 파일.
 * dist/kiwi/v<버전>/ 에 wasm·모델 8개를 복사하고, 미리보기에서 immutable 캐시를 붙인다.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  KIWI_BROWSER_MODEL_FILES,
  KIWI_BROWSER_WASM_FILE,
  KIWI_MODEL_ASSET_VERSION,
  KIWI_NLP_WASM_VERSION,
} from '../src/lib/kiwiMorph/kiwiBrowserAssetMeta.js';

/**
 * @param {string} root
 * @param {string} destRoot dist 등
 */
export function copyKiwiBrowserAssets(root, destRoot) {
  const wasmSrc = path.join(root, 'node_modules/kiwi-nlp/dist', KIWI_BROWSER_WASM_FILE);
  const modelDir = path.join(root, 'tmp/kiwi-models/models/cong/base');
  if (!fs.existsSync(wasmSrc)) {
    throw new Error(`KIWI_WASM_MISSING: ${wasmSrc}`);
  }
  const wasmDestDir = path.join(destRoot, 'kiwi', `v${KIWI_NLP_WASM_VERSION}`);
  const modelDestDir = path.join(destRoot, 'kiwi', `v${KIWI_MODEL_ASSET_VERSION}`);
  fs.mkdirSync(wasmDestDir, { recursive: true });
  fs.mkdirSync(modelDestDir, { recursive: true });
  fs.copyFileSync(wasmSrc, path.join(wasmDestDir, KIWI_BROWSER_WASM_FILE));
  for (const name of KIWI_BROWSER_MODEL_FILES) {
    const src = path.join(modelDir, name);
    if (!fs.existsSync(src)) {
      throw new Error(`KIWI_MODEL_MISSING: ${src}`);
    }
    fs.copyFileSync(src, path.join(modelDestDir, name));
  }
}

function applyKiwiAssetHeaders(url, res) {
  const pathOnly = String(url ?? '').split('?')[0] || '';
  if (!pathOnly.startsWith('/kiwi/')) return;
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (pathOnly.endsWith('.wasm')) {
    res.setHeader('Content-Type', 'application/wasm');
  }
}

/**
 * @param {{ root?: string }} [opts]
 */
export function kiwiBrowserAssetsPlugin(opts = {}) {
  const root = opts.root || process.cwd();
  /** @type {'build' | 'serve' | ''} */
  let command = '';
  return {
    name: 'kiwi-browser-assets',
    configResolved(config) {
      command = config.command;
    },
    closeBundle() {
      if (command !== 'build') return;
      copyKiwiBrowserAssets(root, path.join(root, 'dist'));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        applyKiwiAssetHeaders(req.url, res);
        next();
      });
    },
  };
}
