/**
 * 클라이언트 — Kiwi remoteCache가 비어 있을 때 바른으로 채운다.
 */
import { getRemoteAnalyze, putRemoteAnalyze } from '../kiwiMorph/remoteCache.js';
import { shouldAnalyzeWithKiwi } from '../kiwiMorph/shouldAnalyze.js';
import {
  BAREUN_ANALYZE_MAX_BATCH,
  BAREUN_ANALYZE_PATH,
} from './contract.js';
import { firebaseAuthHeaders } from '../firebaseIdToken.js';

/** 연속 실패가 이 횟수면 그 호출의 남은 묶음은 보내지 않는다. */
const BAREUN_FAIL_STREAK_LIMIT = 3;

/**
 * @param {unknown} body
 * @returns {{ text: string, tokens: unknown[], surface1to1: boolean }[]}
 */
function normalizeResults(body) {
  if (!body || typeof body !== 'object') return [];
  const o = /** @type {Record<string, unknown>} */ (body);
  if (Array.isArray(o.results)) {
    return o.results
      .filter((r) => r && typeof r === 'object')
      .map((r) => {
        const item = /** @type {Record<string, unknown>} */ (r);
        return {
          text: String(item.text ?? ''),
          tokens: Array.isArray(item.tokens) ? item.tokens : [],
          surface1to1: item.surface1to1 === true,
        };
      });
  }
  return [];
}

/**
 * @param {{
 *   getIdToken?: (forceRefresh?: boolean) => Promise<string>,
 * }} opts
 * @param {boolean} forceRefresh
 */
async function resolveAuthHeaders(opts, forceRefresh) {
  if (typeof opts.getIdToken === 'function') {
    const token = await opts.getIdToken(forceRefresh);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }
  return firebaseAuthHeaders(forceRefresh);
}

/**
 * @param {string[]} texts
 * @param {{
 *   endpoint?: string,
 *   fetchImpl?: typeof fetch,
 *   getIdToken?: (forceRefresh?: boolean) => Promise<string>,
 *   timeoutMs?: number,
 *   maxMs?: number,
 * }} [opts]
 * @returns {Promise<number>}
 */
export async function prefetchBareunAnalyze(texts, opts = {}) {
  const endpoint = String(opts.endpoint ?? BAREUN_ANALYZE_PATH).trim();
  if (!endpoint) return 0;

  const unique = [
    ...new Set(
      (texts ?? [])
        .map((t) => String(t ?? '').trim())
        .filter(
          (t) => t && shouldAnalyzeWithKiwi(t) && getRemoteAnalyze(t) == null,
        ),
    ),
  ];
  if (!unique.length) return 0;

  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const deadline = Number.isFinite(opts.maxMs)
    ? performance.now() + opts.maxMs
    : Infinity;

  let stored = 0;
  let failStreak = 0;
  for (let i = 0; i < unique.length; i += BAREUN_ANALYZE_MAX_BATCH) {
    if (Number.isFinite(deadline) && deadline - performance.now() < 400) break;
    const batch = unique.slice(i, i + BAREUN_ANALYZE_MAX_BATCH);
    const body = JSON.stringify(
      batch.length === 1 ? { text: batch[0] } : { texts: batch },
    );

    /** @param {Record<string, string>} headers */
    async function postOnce(headers) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        return await fetchImpl(endpoint.replace(/\/$/, ''), {
          method: 'POST',
          signal: ctrl.signal,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...headers,
          },
          body,
        });
      } finally {
        clearTimeout(timer);
      }
    }

    let failed = false;
    try {
      let authHeaders = await resolveAuthHeaders(opts, false);
      let res = await postOnce(authHeaders);
      if (res.status === 401) {
        authHeaders = await resolveAuthHeaders(opts, true);
        res = await postOnce(authHeaders);
      }
      if (!res.ok) {
        failed = true;
      } else {
        const json = await res.json();
        if (json?.ok === false) {
          failed = true;
        } else {
          for (const item of normalizeResults(json)) {
            if (!item.text) continue;
            putRemoteAnalyze(item.text, {
              tokens: /** @type {import('../kiwiMorph/tokens.js').KiwiToken[]} */ (
                item.tokens
              ),
              surface1to1: item.surface1to1,
            });
            stored += 1;
          }
        }
      }
    } catch {
      failed = true;
    }
    if (!failed) {
      failStreak = 0;
      continue;
    }
    failStreak += 1;
    if (failStreak >= BAREUN_FAIL_STREAK_LIMIT) break;
  }
  return stored;
}
