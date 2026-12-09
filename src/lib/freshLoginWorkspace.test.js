import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumeFreshLoginWorkspace,
  isFreshLoginWorkspacePending,
  markFreshLoginWorkspace,
} from './freshLoginWorkspace.js';

/** @type {Record<string, string>} */
const store = {};

describe('freshLoginWorkspace', () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    vi.stubGlobal('sessionStorage', {
      getItem: (key) => store[key] ?? null,
      setItem: (key, value) => {
        store[key] = String(value);
      },
      removeItem: (key) => {
        delete store[key];
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('표시가 없으면 대기 중이 아니다', () => {
    expect(isFreshLoginWorkspacePending()).toBe(false);
    expect(consumeFreshLoginWorkspace()).toBe(false);
  });

  it('구글 로그인 직후 한 번만 대기한다', () => {
    markFreshLoginWorkspace();
    expect(isFreshLoginWorkspacePending()).toBe(true);
    expect(consumeFreshLoginWorkspace()).toBe(true);
    expect(isFreshLoginWorkspacePending()).toBe(false);
    expect(consumeFreshLoginWorkspace()).toBe(false);
  });
});
