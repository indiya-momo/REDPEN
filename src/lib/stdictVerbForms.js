/**
 * 표준국어대사전 용언 추출본 (`public/data/stdict-verb-forms.json`).
 * 번들에 넣지 않고 `/data/`에서 한 번 불러 기본형·활용형 집합을 만든다.
 *
 * 「띄움 필수」= 3음절 이상 활용형이고 후보 기본형이 전부 복합어인 경우.
 * 본용언+보조 2차 등재 판정은 기본형 키, 없으면 활용형 역인덱스(유일 기본형)를 본다.
 * 긴 합성어 붙임표 게이트는 K ∪ hyphenLemmasOutsideK (= H).
 */

/**
 * @typedef {{
 *   meta?: Record<string, unknown>,
 *   lemmas?: Record<string, string[]>,
 *   hyphenLemmasOutsideK?: string[],
 * }} StdictVerbFormsData
 */

/** @type {Set<string> | null} */
let lemmaSet = null;
/** @type {Map<string, string[]> | null} */
let formToLemmas = null;
/** @type {Set<string> | null} */
let hyphenOutsideKSet = null;
/** @type {Promise<void> | null} */
let loadPromise = null;

import { publicAssetUrl } from './publicAssetUrl.js';

const DATA_PATH = 'data/stdict-verb-forms.json';

/**
 * @param {StdictVerbFormsData | null | undefined} data
 */
function applyData(data) {
  /** @type {Set<string>} */
  const lemmas = new Set();
  /** @type {Map<string, string[]>} */
  const byForm = new Map();
  const rows = data?.lemmas && typeof data.lemmas === 'object' ? data.lemmas : {};
  for (const [lemma, forms] of Object.entries(rows)) {
    const key = String(lemma ?? '').trim();
    if (!key) continue;
    lemmas.add(key);
    if (!Array.isArray(forms)) continue;
    for (const form of forms) {
      const surface = String(form ?? '').trim();
      if (!surface) continue;
      const list = byForm.get(surface);
      if (list) {
        if (!list.includes(key)) list.push(key);
      } else {
        byForm.set(surface, [key]);
      }
    }
  }
  /** @type {Set<string>} */
  const outside = new Set();
  const outsideList = Array.isArray(data?.hyphenLemmasOutsideK)
    ? data.hyphenLemmasOutsideK
    : [];
  for (const raw of outsideList) {
    const key = String(raw ?? '').trim();
    if (key) outside.add(key);
  }
  lemmaSet = lemmas;
  formToLemmas = byForm;
  hyphenOutsideKSet = outside;
}

export function clearStdictVerbFormsCache() {
  lemmaSet = null;
  formToLemmas = null;
  hyphenOutsideKSet = null;
  loadPromise = null;
}

/**
 * 테스트·스파이크용. fetch 없이 인덱스를 채운다.
 * @param {StdictVerbFormsData | null | undefined} data
 */
export function setStdictVerbFormsForTests(data) {
  loadPromise = null;
  applyData(data ?? { lemmas: {} });
}

/**
 * @param {{
 *   verbForms?: StdictVerbFormsData,
 *   fetchImpl?: typeof fetch,
 *   dataUrl?: string,
 * }} [opts]
 */
export async function ensureStdictVerbFormsLoaded(opts = {}) {
  if (opts.verbForms) {
    applyData(opts.verbForms);
    return;
  }
  if (lemmaSet) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const fetchFn = opts.fetchImpl ?? globalThis.fetch;
      if (typeof fetchFn !== 'function') {
        applyData({ lemmas: {} });
        return;
      }
      const url = opts.dataUrl || publicAssetUrl(DATA_PATH);
      const res = await fetchFn(url);
      if (!res?.ok) {
        applyData({ lemmas: {} });
        return;
      }
      const json = await res.json();
      applyData(json);
    })().catch(() => {
      applyData({ lemmas: {} });
    });
  }
  await loadPromise;
}

/** @param {string} lemma */
export function isSpaceRequiredCompoundLemma(lemma) {
  const q = String(lemma ?? '').trim();
  if (!q || !lemmaSet) return false;
  return lemmaSet.has(q);
}

/** @param {string} form */
export function isSpaceRequiredVerbForm(form) {
  const q = String(form ?? '').trim();
  if (!q || !formToLemmas) return false;
  return formToLemmas.has(q);
}

/** @param {string} form */
export function lemmasForSpaceRequiredForm(form) {
  const q = String(form ?? '').trim();
  if (!q || !formToLemmas) return [];
  return formToLemmas.get(q) ?? [];
}

/**
 * 기본형이 추출본에 있으면 그대로. 없으면 활용형 표면이 유일 기본형에만 매이면 그 기본형.
 * 후보가 둘 이상이면 빈 문자열(단정하지 않음).
 * @param {string} lemma
 * @param {string} [surface]
 */
export function resolveSpaceRequiredLemma(lemma, surface = '') {
  const q = String(lemma ?? '').trim();
  if (q && lemmaSet?.has(q)) return q;
  const form = String(surface ?? '')
    .trim()
    .replace(/[^\uAC00-\uD7A3]/g, '');
  if (!form || !formToLemmas) return '';
  const list = formToLemmas.get(form);
  if (!list || list.length !== 1) return '';
  return list[0];
}

/** @param {string} raw */
function hangulOnly(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/[^\uAC00-\uD7A3]/g, '');
}

/**
 * Host surface -> registered lemma (lookup facade).
 * Unique reverse lemma, else host+da in lemmaSet. 0/2+ -> "".
 * Do not use for silence; use shouldSilenceLongCompoundHostAsRegisteredLemma.
 * @param {string} host
 */
export function resolveRegisteredVerbLemmaFromHost(host) {
  if (!lemmaSet) return '';
  const form = hangulOnly(host);
  if (!form) return '';
  if (lemmaSet.has(form)) return form;
  const list = formToLemmas?.get(form);
  if (list?.length === 1) return list[0];
  if (list && list.length > 1) return '';
  const asLemma = form + '\uB2E4';
  if (lemmaSet.has(asLemma)) return asLemma;
  return '';
}

/**
 * 긴 합성어 칸 silence: head 자체가 …다 등재 기본형일 때만 (연결어미 오분할).
 * 활용형 해소는 쓰지 않는다 — `들어와`→`들어오다`로 긴 칸을 비우지 않음.
 * @param {string} head
 */
export function shouldSilenceLongCompoundHostAsRegisteredLemma(head) {
  if (!lemmaSet) return false;
  const h = hangulOnly(head);
  if (!h || !h.endsWith('\uB2E4')) return false;
  return lemmaSet.has(h);
}

/**
 * ④ 붙임 허용: head 기본형이 추출본 lemma에 있으면 뺀다.
 * `일어나다`뿐 아니라 `일어나`→`일어나다`처럼 유일 기본형으로 해소되면 뺀다.
 * @param {string} head
 */
export function shouldSilenceGlueOptionalRegisteredLemma(head) {
  if (!lemmaSet) return false;
  const h = hangulOnly(head);
  if (!h) return false;
  if (h.endsWith('\uB2E4') && lemmaSet.has(h)) return true;
  const resolved = resolveRegisteredVerbLemmaFromHost(h);
  return Boolean(resolved && lemmaSet.has(resolved));
}

/**
 * 긴 합성어 붙임표 게이트 — citation ∈ H (= K ∪ H∖K).
 * 추출본이 비어 있으면 false(닫힘). API 폴백 없음.
 * @param {string} citation
 */
export function citationHasCompoundHyphen(citation) {
  const q = String(citation ?? '').trim();
  if (!q) return false;
  if (lemmaSet?.has(q)) return true;
  if (hyphenOutsideKSet?.has(q)) return true;
  return false;
}

/** 붙임표 게이트용 데이터가 하나라도 있는지 (실패·미로드 구분) */
export function hasCompoundHyphenIndex() {
  return (
    (lemmaSet != null && lemmaSet.size > 0) ||
    (hyphenOutsideKSet != null && hyphenOutsideKSet.size > 0)
  );
}

export function stdictVerbFormsLemmaCount() {
  return lemmaSet?.size ?? 0;
}

export function stdictHyphenOutsideKCount() {
  return hyphenOutsideKSet?.size ?? 0;
}
