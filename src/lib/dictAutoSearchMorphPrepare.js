/**
 * 사전 자동 검색(명사) 형태소 분석 채우기 — Kiwi(브라우저) → Kiwi 서버 → 바른(api/bareun) 순.
 * 반환한 analyze를 buildDictAutoSearchGroups에 넘긴다. 채우지 못한 창은 붙여 쓰기 제안을 내지 않는다.
 */
import { prefetchBareunAnalyze } from './bareunMorph/prefetch.js';
import { collectDictAutoSearchNounWindows } from './dictAutoSearch.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  bootKiwiIfNeeded,
  KIWI_BROWSER_LOAD_MAX_MS,
} from './kiwiMorph/bootLocal.js';
import { getKiwiInstance } from './kiwiMorph/runtime.js';
import { prefetchKiwiAnalyze } from './kiwiMorph/serverRunner.js';

const CHUNK = 1_500;

/**
 * @typedef {{ tokens: { str?: string, tag?: string }[], surface1to1?: boolean }} MorphResult
 */

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {import('./ruleEngine.js').GroupedResult[]} sheetGroups
 * @param {{
 *   boot?: typeof bootKiwiIfNeeded,
 *   prefetchKiwi?: typeof prefetchKiwiAnalyze,
 *   prefetchBareun?: typeof prefetchBareunAnalyze,
 *   analyze?: (window: string) => MorphResult | null,
 *   spelling?: boolean,
 *   split?: boolean,
 *   maxMs?: number,
 * }} [opts]
 * @returns {Promise<{
 *   analyze: (window: string) => MorphResult | null,
 *   stats: { windows: number, analyzed: number, engine: 'kiwi-local' | 'kiwi-server' | 'bareun' | 'none' },
 * }>}
 */
export async function prepareDictAutoSearchMorph(pages, sheetGroups, opts = {}) {
  const windows = collectDictAutoSearchNounWindows(pages, sheetGroups, {
    spelling: opts.spelling !== false,
    split: opts.split === true,
  });
  /** @type {Map<string, MorphResult>} */
  const resolved = new Map();
  const probe = opts.analyze ?? ((w) => analyzeLine(w));
  const stats = {
    windows: windows.length,
    analyzed: 0,
    engine: /** @type {'kiwi-local' | 'kiwi-server' | 'bareun' | 'none'} */ ('none'),
  };
  const analyze = (/** @type {string} */ window) =>
    resolved.get(window) ?? probe(window);
  if (windows.length === 0) return { analyze, stats };

  const boot = opts.boot ?? bootKiwiIfNeeded;
  await boot({ auxMorph: true, maxWaitMs: KIWI_BROWSER_LOAD_MAX_MS }).catch(() => false);

  /** @param {string} w */
  const take = (w) => {
    const r = probe(w);
    if (r && Array.isArray(r.tokens) && r.tokens.length > 0) {
      resolved.set(w, r);
      return true;
    }
    return false;
  };

  let localReady = false;
  try {
    localReady = Boolean(getKiwiInstance()?.ready?.());
  } catch {
    localReady = false;
  }

  const prefetchOpts = Number.isFinite(opts.maxMs) ? { maxMs: opts.maxMs } : {};
  const prefetchKiwi = opts.prefetchKiwi ?? prefetchKiwiAnalyze;
  const prefetchBareun = opts.prefetchBareun ?? prefetchBareunAnalyze;

  for (let i = 0; i < windows.length; i += CHUNK) {
    const chunk = windows.slice(i, i + CHUNK);
    let missing = chunk.filter((w) => !take(w));
    if (localReady) {
      if (missing.length < chunk.length) stats.engine = 'kiwi-local';
    } else if (missing.length) {
      await prefetchKiwi(missing, prefetchOpts).catch(() => 0);
      missing = missing.filter((w) => !take(w));
      if (missing.length < chunk.length) stats.engine = 'kiwi-server';
    }
    if (missing.length) {
      await prefetchBareun(missing, prefetchOpts).catch(() => 0);
      const before = missing.length;
      missing = missing.filter((w) => !take(w));
      if (missing.length < before && stats.engine === 'none') {
        stats.engine = 'bareun';
      }
    }
  }
  stats.analyzed = resolved.size;
  return { analyze, stats };
}