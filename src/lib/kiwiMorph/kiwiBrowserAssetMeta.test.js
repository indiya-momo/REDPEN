import { describe, expect, it } from 'vitest';
import {
  KIWI_BROWSER_MODEL_FILES,
  kiwiBrowserModelPublicBase,
  kiwiBrowserWasmPublicPath,
  resolveKiwiBrowserModelBaseUrl,
  resolveKiwiBrowserWasmUrl,
} from './kiwiBrowserAssetMeta.js';

describe('kiwiBrowserAssetMeta', () => {
  it('모델 8개와 버전 경로를 둔다', () => {
    expect(KIWI_BROWSER_MODEL_FILES).toHaveLength(8);
    expect(kiwiBrowserWasmPublicPath()).toBe('/kiwi/v0.23.0/kiwi-wasm.wasm');
    expect(kiwiBrowserModelPublicBase()).toBe('/kiwi/v0.23.1');
  });

  it('DEV는 /@kiwi, 배포는 버전 경로, env가 있으면 그걸 쓴다', () => {
    expect(resolveKiwiBrowserWasmUrl({ DEV: true })).toBe('/@kiwi/wasm');
    expect(resolveKiwiBrowserModelBaseUrl({ DEV: true })).toBe('/@kiwi/models');
    expect(resolveKiwiBrowserWasmUrl({ DEV: false })).toBe(
      '/kiwi/v0.23.0/kiwi-wasm.wasm',
    );
    expect(resolveKiwiBrowserModelBaseUrl({ DEV: false })).toBe('/kiwi/v0.23.1');
    expect(
      resolveKiwiBrowserWasmUrl({ VITE_KIWI_WASM_URL: '/custom.wasm' }),
    ).toBe('/custom.wasm');
    expect(
      resolveKiwiBrowserModelBaseUrl({
        VITE_KIWI_MODEL_BASE_URL: '/custom/models/',
      }),
    ).toBe('/custom/models');
  });
});
