import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { stdictDevProxyPlugin } from './scripts/stdictDevProxyPlugin.js';
import { kornormsDevProxyPlugin } from './scripts/kornormsDevProxyPlugin.js';
import { kiwiDevModelsPlugin } from './scripts/kiwiDevModelsPlugin.js';
import { kiwiBrowserAssetsPlugin } from './scripts/kiwiBrowserAssetsPlugin.js';
import {
  KIWI_MODEL_ASSET_VERSION,
  KIWI_NLP_WASM_VERSION,
} from './src/lib/kiwiMorph/kiwiBrowserAssetMeta.js';
import { kiwiAnalyzeDevPlugin } from './scripts/kiwiAnalyzeDevPlugin.js';
import { bareunAnalyzeDevPlugin } from './scripts/bareunAnalyzeDevPlugin.js';

for (const name of ['pdf-empty.png', 'pdf-momo.png', 'pdf-full.png']) {
  const fromPublic = path.resolve('public/momo', name);
  if (fs.existsSync(fromPublic)) {
    fs.copyFileSync(fromPublic, path.resolve('src/assets/momo', name));
  }
}

const welcomeLibraryPublic = path.resolve('public/welcome/welcome_library_16.png');
if (fs.existsSync(welcomeLibraryPublic)) {
  fs.copyFileSync(
    welcomeLibraryPublic,
    path.resolve('src/assets/welcome/welcome_library_16.png'),
  );
}

if (!process.env.VITE_UI_BUILD_ID) {
  process.env.VITE_UI_BUILD_ID = 'dev-local';
}

if (!process.env.VITE_BUILD_TIME) {
  process.env.VITE_BUILD_TIME = new Date().toISOString();
}

const pdfjsCmapsSrc = path.resolve('node_modules/pdfjs-dist/cmaps');
const pdfjsCmapsDest = path.resolve('public/pdfjs/cmaps');
if (fs.existsSync(pdfjsCmapsSrc)) {
  fs.mkdirSync(path.dirname(pdfjsCmapsDest), { recursive: true });
  fs.cpSync(pdfjsCmapsSrc, pdfjsCmapsDest, { recursive: true });
}

function readGit(args) {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

/** Vercel Marketplace · .env.local PostHog 변수 → 빌드 시 클라이언트에 고정 */
function pickPostHogBuildEnv(raw = {}) {
  const key = String(
    raw.VITE_PUBLIC_POSTHOG_KEY ||
      raw.VITE_POSTHOG_PROJECT_TOKEN ||
      raw.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
      '',
  ).trim();
  const host = String(
    raw.VITE_PUBLIC_POSTHOG_HOST ||
      raw.VITE_POSTHOG_HOST ||
      raw.NEXT_PUBLIC_POSTHOG_HOST ||
      'https://eu.i.posthog.com',
  ).trim();
  return { key, host };
}

export default defineConfig(({ mode, command }) => {
  const isDevServer = command === 'serve' && mode !== 'test';
  const gitBranch = isDevServer ? readGit(['rev-parse', '--abbrev-ref', 'HEAD']) : '';
  const gitCommit = isDevServer ? readGit(['rev-parse', '--short', 'HEAD']) : '';
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const buildEnv = { ...fileEnv, ...process.env };
  // Vite는 VITE_만 import.meta.env에 넣음. 바른 프록시는 process.env를 읽는다.
  if (buildEnv.BAREUN_API_KEY && !process.env.BAREUN_API_KEY) {
    process.env.BAREUN_API_KEY = buildEnv.BAREUN_API_KEY;
  }
  const devPort = Number(buildEnv.DEV_PORT) || 5173;
  const josaSlmProxyTarget =
    buildEnv.JOSA_SLM_PROXY_TARGET?.trim() || 'http://127.0.0.1:8000';
  const deployTarget = buildEnv.VERCEL
    ? 'vercel'
    : buildEnv.VITE_DEPLOY_TARGET?.trim() || '';
  const posthog = pickPostHogBuildEnv(buildEnv);
  const kiwiWasmUrl =
    buildEnv.VITE_KIWI_WASM_URL?.trim() ||
    `/kiwi/v${KIWI_NLP_WASM_VERSION}/kiwi-wasm.wasm`;
  const kiwiModelBase =
    buildEnv.VITE_KIWI_MODEL_BASE_URL?.trim() ||
    `/kiwi/v${KIWI_MODEL_ASSET_VERSION}`;

  return {
  base: process.env.VITE_BASE || '/',
  envPrefix: ['VITE_', 'NEXT_PUBLIC_POSTHOG'],
  define: {
    __INDIYA_GIT_BRANCH__: JSON.stringify(gitBranch),
    __INDIYA_GIT_COMMIT__: JSON.stringify(gitCommit),
    'import.meta.env.VITE_DEPLOY_TARGET': JSON.stringify(deployTarget),
    'import.meta.env.VITE_PUBLIC_POSTHOG_KEY': JSON.stringify(posthog.key),
    'import.meta.env.VITE_PUBLIC_POSTHOG_HOST': JSON.stringify(posthog.host),
    ...(command === 'build'
      ? {
          'import.meta.env.VITE_KIWI_WASM_URL': JSON.stringify(kiwiWasmUrl),
          'import.meta.env.VITE_KIWI_MODEL_BASE_URL': JSON.stringify(
            kiwiModelBase,
          ),
        }
      : {}),
  },
  plugins: [
    react(),
    stdictDevProxyPlugin({
      getKey: () =>
        buildEnv.STDICT_API_KEY || buildEnv.VITE_STDICT_API_KEY || '',
    }),
    kornormsDevProxyPlugin({
      getKey: () =>
        buildEnv.KORNORMS_SERVICE_KEY ||
        buildEnv.VITE_KORNORMS_SERVICE_KEY ||
        '',
    }),
    // DEV: /@kiwi/* . 배포·미리보기: dist/kiwi/v<버전>/
    kiwiDevModelsPlugin(),
    kiwiBrowserAssetsPlugin(),
    // 시나리오 C: POST /api/kiwi/analyze (Node Kiwi, 브라우저에 wasm 미전송)
    kiwiAnalyzeDevPlugin(),
    // Kiwi 폴백: POST /api/bareun/analyze (키는 BAREUN_API_KEY)
    bareunAnalyzeDevPlugin({
      getApiKey: () => String(buildEnv.BAREUN_API_KEY || '').trim(),
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'src/**/*.test.jsx'],
  },
  server: {
    // localhost(IPv6 ::1) + 127.0.0.1 + LAN — Windows 연결 거부 방지
    host: true,
    port: devPort,
    strictPort: true,
    open: '/',
    proxy: {
      // 조사·어간 2차 SLM — 로컬 vLLM (:8000). 스케치 §13
      '/api/josa-slm': {
        target: josaSlmProxyTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/josa-slm/, ''),
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: false,
  },
  optimizeDeps: {
    include: ['pdfjs-dist/legacy/build/pdf.mjs'],
  },
};
});
