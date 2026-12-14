import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./loadBrowser.js', () => ({
  loadKiwiBrowser: vi.fn(async () => null),
  shouldSkipBrowserKiwi: vi.fn(() => false),
}));

vi.mock('./serverRunner.js', () => ({
  pingKiwiAnalyze: vi.fn(async () => true),
  resetKiwiServerLive: vi.fn(),
}));

vi.mock('./resolveEndpoint.js', () => ({
  resolveKiwiAnalyzeEndpoint: vi.fn(() => '/api/kiwi/analyze'),
}));

import { loadKiwiBrowser } from './loadBrowser.js';
import { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';
import { pingKiwiAnalyze } from './serverRunner.js';
import { clearKiwiInstance, getKiwiInstance, setKiwiInstance } from './runtime.js';
import {
  clearMorphEngineLock,
  getMorphEngineLock,
  lockMorphEngineForCheck,
} from './morphEngineLock.js';

describe('lockMorphEngineForCheck', () => {
  beforeEach(() => {
    clearKiwiInstance();
    clearMorphEngineLock();
    pingKiwiAnalyze.mockClear();
    pingKiwiAnalyze.mockResolvedValue(true);
    loadKiwiBrowser.mockClear();
    loadKiwiBrowser.mockResolvedValue(null);
    resolveKiwiAnalyzeEndpoint.mockReturnValue('/api/kiwi/analyze');
  });

  afterEach(() => {
    clearKiwiInstance();
    clearMorphEngineLock();
  });

  it('브라우저 Kiwi가 준비됐으면 서버를 기다리지 않고 kiwi로 잠근다', async () => {
    setKiwiInstance(/** @type {any} */ ({ ready: () => true }));
    await expect(lockMorphEngineForCheck()).resolves.toBe('kiwi');
    expect(getMorphEngineLock()).toBe('kiwi');
    expect(loadKiwiBrowser).not.toHaveBeenCalled();
    expect(pingKiwiAnalyze).not.toHaveBeenCalled();
  });

  it('받는 중이면 끝날 때까지 기다린 뒤 kiwi로 잠근다', async () => {
    loadKiwiBrowser.mockImplementation(async () => {
      setKiwiInstance(/** @type {any} */ ({ ready: () => true }));
      return getKiwiInstance();
    });
    await expect(lockMorphEngineForCheck()).resolves.toBe('kiwi');
    expect(loadKiwiBrowser).toHaveBeenCalledWith({ maxWaitMs: 0 });
    expect(getMorphEngineLock()).toBe('kiwi');
    expect(pingKiwiAnalyze).not.toHaveBeenCalled();
  });

  it('브라우저가 없으면 서버 Kiwi ping으로 잠근다', async () => {
    await expect(lockMorphEngineForCheck()).resolves.toBe('kiwi');
    expect(pingKiwiAnalyze).toHaveBeenCalledTimes(1);
    expect(getMorphEngineLock()).toBe('kiwi');
  });

  it('서버도 없으면 바른으로 잠근다', async () => {
    pingKiwiAnalyze.mockResolvedValue(false);
    await expect(lockMorphEngineForCheck()).resolves.toBe('bareun');
    expect(getMorphEngineLock()).toBe('bareun');
  });
});
