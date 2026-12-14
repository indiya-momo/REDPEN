/**
 * 시나리오 C — 브라우저 → 서버 analyze (wasm 미전송).
 */
import { KIWI_MAX_WAIT_MS, KIWI_SERVER_FIRST_WAIT_MS } from './bootLocal.js';
import { getRemoteAnalyze, putRemoteAnalyze } from './remoteCache.js';
import { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';
import {
  KIWI_ANALYZE_MAX_BATCH,
  clampAnalyzeText,
} from './serverContract.js';
import { shouldAnalyzeWithKiwi } from './shouldAnalyze.js';

let kiwiServerLive = false;

export function resetKiwiServerLive() {
  kiwiServerLive = false;
}

/** @param {number} [explicit] */
function kiwiServerWaitMs(explicit) {
  if (Number.isFinite(explicit)) return explicit;
  return kiwiServerLive ? KIWI_MAX_WAIT_MS : KIWI_SERVER_FIRST_WAIT_MS;
}

/**
 * @param {unknown} body
 * @returns {import('./serverContract.js').KiwiAnalyzeItem[]}
 */
function normalizeResults(body) {
  if (!body || typeof body !== 'object') return [];
  const o = /** @type {Record<string, unknown>} */ (body);
  if (o.ok !== true) return [];
  if (Array.isArray(o.results)) {
    return o.results
      .filter((r) => r && typeof r === 'object')
      .map((r) => {
        const item = /** @type {Record<string, unknown>} */ (r);
        return {
          text: String(item.text ?? ''),
          tokens: Array.isArray(item.tokens) ? item.tokens : [],
          surface1to1: Boolean(item.surface1to1),
          ...(typeof item.score === 'number' ? { score: item.score } : {}),
        };
      });
  }
  if (typeof o.text === 'string') {
    return [
      {
        text: o.text,
        tokens: Array.isArray(o.tokens) ? /** @type {any[]} */ (o.tokens) : [],
        surface1to1: Boolean(o.surface1to1),
        ...(typeof o.score === 'number' ? { score: o.score } : {}),
      },
    ];
  }
  return [];
}

/**
 * @param {string} endpoint
 * @param {typeof fetch} fetchImpl
 * @param {number} [timeoutMs]
 * @returns {Promise<boolean>}
 */
export async function pingKiwiAnalyze(
  endpoint,
  fetchImpl = fetch,
  timeoutMs,
) {
  const waitMs = kiwiServerWaitMs(timeoutMs);
  const base = String(endpoint ?? '').replace(/\/$/, '');
  if (!base) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), waitMs);
  try {
    const res = await fetchImpl(base, {
      method: 'GET',
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return false;
    const body = await res.json();
    const ready = Boolean(body?.ok && body?.ready);
    if (ready) kiwiServerLive = true;
    return ready;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {string} endpoint
 * @param {typeof fetch} fetchImpl
 * @param {string[]} batch
 * @param {number} timeoutMs
 * @returns {Promise<{ stored: number, abort: boolean }>}
 */
async function prefetchAnalyzeBatch(endpoint, fetchImpl, batch, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let stored = 0;
  try {
    const res = await fetchImpl(endpoint.replace(/\/$/, ''), {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        batch.length === 1 ? { text: batch[0] } : { texts: batch },
      ),
    });
    if (!res.ok) return { stored: 0, abort: true };
    const body = await res.json();
    for (const item of normalizeResults(body)) {
      if (!item.text) continue;
      putRemoteAnalyze(item.text, {
        tokens: /** @type {import('./tokens.js').KiwiToken[]} */ (
          item.tokens
        ),
        surface1to1: item.surface1to1,
        ...(typeof item.score === 'number' ? { score: item.score } : {}),
      });
      stored += 1;
    }
    return { stored, abort: false };
  } catch {
    return { stored: 0, abort: true };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {string[]} texts
 * @param {{
 *   endpoint?: string,
 *   fetchImpl?: typeof fetch,
 *   timeoutMs?: number,
 *   concurrency?: number,
 *   maxMs?: number,
 * }} [opts]
 * @returns {Promise<{ stored: number, abort: boolean }>}
 */
export async function prefetchKiwiAnalyze(texts, opts = {}) {
  const endpoint = resolveKiwiAnalyzeEndpoint(opts.endpoint);
  if (!endpoint) return { stored: 0, abort: false };

  // PDF 준비 시 prefetch 후 찾기에서 다시 돌리지 않도록 — 캐시 hit는 제외
  const unique = [
    ...new Set(
      (texts ?? [])
        .map((t) => clampAnalyzeText(String(t ?? '').trim()))
        .filter((t) => t && shouldAnalyzeWithKiwi(t)),
    ),
  ].filter((t) => !getRemoteAnalyze(t));
  if (!unique.length) return { stored: 0, abort: false };

  const fetchImpl = opts.fetchImpl ?? fetch;
  const concurrency = Math.max(1, Math.min(opts.concurrency ?? 3, 4));
  // 무응답만 끊는다. 응답이 오면 남은 배치를 모두 보낸다(전체 시간 예산 없음).
  const deadline = Number.isFinite(opts.maxMs)
    ? performance.now() + opts.maxMs
    : Infinity;

  /** @type {string[][]} */
  const batches = [];
  for (let i = 0; i < unique.length; i += KIWI_ANALYZE_MAX_BATCH) {
    batches.push(unique.slice(i, i + KIWI_ANALYZE_MAX_BATCH));
  }

  let stored = 0;
  let aborted = false;
  let consecutiveEmpty = 0;
  for (let i = 0; i < batches.length; i += concurrency) {
    const left = deadline - performance.now();
    if (Number.isFinite(deadline) && left < 400) {
      if (import.meta.env.DEV) {
        console.warn(
          `[kiwiMorph] prefetch budget ${opts.maxMs}ms — skipped ${batches.length - i}/${batches.length} batches (stored=${stored})`,
        );
      }
      break;
    }
    const slice = batches.slice(i, i + concurrency);
    const waitMs = kiwiServerWaitMs(opts.timeoutMs);
    const batchTimeout = Number.isFinite(deadline)
      ? Math.min(waitMs, Math.max(400, Math.floor(left)))
      : waitMs;
    const counts = await Promise.all(
      slice.map((batch) =>
        prefetchAnalyzeBatch(endpoint, fetchImpl, batch, batchTimeout),
      ),
    );
    let round = 0;
    let abortRest = false;
    for (const n of counts) {
      stored += n.stored;
      round += n.stored;
      if (n.abort) abortRest = true;
    }
    if (!abortRest) kiwiServerLive = true;
    if (abortRest) {
      aborted = true;
      if (import.meta.env.DEV) {
        console.warn(
          '[kiwiMorph] prefetch abort (timeout/HTTP/network) — fall through to Bareun',
        );
      }
      break;
    }
    if (round === 0) {
      consecutiveEmpty += 1;
      // 서버 미응답·타임아웃 연속 → 나머지 배치로 찾기 전체를 묶지 않음
      if (consecutiveEmpty >= 2) {
        aborted = true;
        if (import.meta.env.DEV) {
          console.warn(
            '[kiwiMorph] prefetch abort after empty rounds — fall through to scan',
          );
        }
        break;
      }
    } else {
      consecutiveEmpty = 0;
    }
  }

  return { stored, abort: aborted };
}
