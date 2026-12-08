/**
 * 주의「되, 돼」(matchMode kiwi-doe-dwae) — 1차 stems 글자 찾기 뒤
 * Kiwi로 틀린 꼴만 남긴다.
 *
 * ① 돼/VV·VA·VX → 되
 * ② 되/VV 바로 뒤 SF·SSC·VX·문장 끝 → 돼
 * ③ 되/VV 바로 뒤 어미 요·서·도·야 → 돼
 * ④ 되/NNG 바로 뒤 안·못 → 돼
 * 되/NNB·되/EC·돼지/NNG·되도록/MAG 는 지적하지 않음.
 * stems 됬·돼니 등(되·돼가 아닌 글자)은 morph 없이 유지.
 */

import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  bootKiwiIfNeeded,
  KIWI_BROWSER_LOAD_MAX_MS,
} from './kiwiMorph/bootLocal.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';

export const DOE_DWAE_CAUTION_ID = 'eogan-eomi-doei';
export const DOE_DWAE_MATCH_MODE = 'kiwi-doe-dwae';

/** @type {ReadonlySet<string>} */
const KIWI_JUDGE_STEMS = new Set(['되', '돼']);

/** @type {ReadonlySet<string>} */
const VV_LIKE = new Set(['VV', 'VA', 'VX']);

/** @type {ReadonlySet<string>} */
const DOE_TO_DWAE_ENDINGS = new Set(['요', '서', '도', '야']);

/** @param {string | undefined} tag */
function tagBase(tag) {
  return String(tag ?? '').split('-')[0];
}

/**
 * @param {import('./ruleEngine.js').GroupedResult | null | undefined} group
 */
export function isDoeDwaeCautionGroup(group) {
  if (!group) return false;
  return group.matchMode === DOE_DWAE_MATCH_MODE;
}

/**
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 * @param {string[]} [stems]
 */
export function doeDwaeHighlightStem(inst, stems) {
  const fromInst = String(inst?.highlightText ?? '').trim();
  if (fromInst) return fromInst;
  const matched = String(inst?.matchedText ?? '');
  const ordered = [...(stems ?? KIWI_JUDGE_STEMS)].sort(
    (a, b) => b.length - a.length,
  );
  for (const stem of ordered) {
    if (stem && matched.includes(stem)) return stem;
  }
  return fromInst;
}

/**
 * 분석 창 — 하이라이트 음절이 속한 어절(+뒤 한 어절).
 * @param {string} pageText
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @param {string} stem
 * @returns {{ surface: string, stemPos: number }}
 */
export function doeDwaeAnalyzeSurface(pageText, inst, stem) {
  const text = String(pageText ?? '');
  const highlightIndex = Number(inst?.highlightIndex);
  const matchIndex = Number(inst?.index);
  let start = Number.isFinite(highlightIndex)
    ? highlightIndex
    : Number.isFinite(matchIndex)
      ? matchIndex
      : text.indexOf(stem);
  if (!Number.isFinite(start) || start < 0) {
    const fallback = String(inst?.matchedText ?? stem).trim() || stem;
    return { surface: fallback, stemPos: Math.max(0, fallback.indexOf(stem)) };
  }
  if (stem && text.slice(start, start + stem.length) !== stem) {
    const found = text.indexOf(stem, Math.max(0, start - 2));
    if (found >= 0) start = found;
  }
  const stemEnd = start + Math.max(String(stem).length, 1);
  let from = start;
  while (from > 0 && /[^\s]/.test(text[from - 1] ?? '')) from -= 1;
  let to = stemEnd;
  while (to < text.length && /[^\s]/.test(text[to] ?? '')) to += 1;
  const afterGap = text.slice(to).match(/^[ \u00A0]+([^\s]+)/);
  if (afterGap) to += afterGap[0].length;
  const surface = text.slice(from, to);
  return { surface, stemPos: start - from };
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} pos
 */
function coveringTokens(tokens, pos) {
  return tokens
    .map((t, i) => ({ t, i }))
    .filter(
      ({ t }) =>
        Number(t.position) <= pos &&
        pos < Number(t.position) + Math.max(Number(t.length) || 0, 1),
    );
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} afterPos — 이 위치 글자 다음부터
 */
function firstTokenAfterPos(tokens, afterPos) {
  let best = null;
  for (const t of tokens) {
    const p = Number(t.position);
    if (p > afterPos && (!best || p < Number(best.position))) best = t;
  }
  return best;
}

/**
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} _surface
 * @param {number} stemPos — surface 안 stem 시작
 * @param {string} stem
 * @returns {boolean | null} true=지적, false=통과, null=판단 불가
 */
export function isKiwiDoeDwaeError(analyzed, _surface, stemPos, stem) {
  const s = String(stem ?? '').trim();
  if (!KIWI_JUDGE_STEMS.has(s)) {
    return true;
  }
  if (!analyzed) return null;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length || !Number.isFinite(stemPos) || stemPos < 0) return null;

  const covering = coveringTokens(tokens, stemPos);
  if (!covering.length) return null;

  for (const { t } of covering) {
    const str = String(t.str ?? '');
    const base = tagBase(t.tag);
    if (str === '되' && (base === 'NNB' || base === 'EC')) return false;
    if ((str === '돼지' || str.startsWith('돼지')) && base === 'NNG') {
      return false;
    }
    if (str === '되도록' && base === 'MAG') return false;
  }

  // ① 돼/VV·VA·VX
  for (const { t } of covering) {
    if (String(t.str ?? '') === '돼' && VV_LIKE.has(tagBase(t.tag))) {
      return true;
    }
  }

  const atStart = tokens.filter((t) => Number(t.position) === stemPos);
  const doeVv = atStart.find(
    (t) => String(t.str ?? '') === '되' && tagBase(t.tag) === 'VV',
  );
  const eoExact = atStart.find((t) => {
    const str = String(t.str ?? '');
    const base = tagBase(t.tag);
    return str === '어' && (base === 'EC' || base === 'EF');
  });

  // 표면 돼 = 되+어 축약. 돼는(되+어+는)만 틀리고, 돼요·돼서·돼 버렸다 등은 통과.
  if (s === '돼' && doeVv && eoExact) {
    const next = firstTokenAfterPos(tokens, stemPos);
    if (next) {
      const nStr = String(next.str ?? '');
      if (nStr === '는' || nStr.startsWith('는')) return true;
    }
    return false;
  }
  if (s === '돼') {
    return false;
  }

  // stem === '되'
  const doeNng = covering.find(
    ({ t }) => String(t.str ?? '') === '되' && tagBase(t.tag) === 'NNG',
  );
  if (doeNng) {
    const next = firstTokenAfterPos(
      tokens,
      Number(doeNng.t.position) + Math.max(Number(doeNng.t.length) || 1, 1) - 1,
    );
    const nStr = String(next?.str ?? '');
    // ④ 되/NNG 바로 뒤 안·못
    if (nStr === '안' || nStr === '못') return true;
    return false;
  }

  const doeVvCover = covering.find(
    ({ t }) => String(t.str ?? '') === '되' && tagBase(t.tag) === 'VV',
  );
  if (!doeVvCover) return false;

  const next = firstTokenAfterPos(
    tokens,
    Number(doeVvCover.t.position) +
      Math.max(Number(doeVvCover.t.length) || 1, 1) -
      1,
  );
  if (!next) {
    // ② 문장 끝
    return true;
  }
  const nBase = tagBase(next.tag);
  const nStr = String(next.str ?? '');
  // ② SF·SSC·VX
  if (nBase === 'SF' || nBase === 'SSC' || nBase === 'VX') return true;
  // ③ 요·서·도·야
  if (DOE_TO_DWAE_ENDINGS.has(nStr)) return true;
  return false;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @returns {string[]}
 */
export function collectDoeDwaeSurfaces(groups, pages) {
  /** @type {Map<number, string>} */
  const byPage = new Map();
  for (const page of pages ?? []) {
    const n = Number(page?.pageNum);
    if (!Number.isFinite(n)) continue;
    byPage.set(n, String(page.text ?? page.visualText ?? ''));
  }
  /** @type {string[]} */
  const out = [];
  for (const group of groups ?? []) {
    if (!isDoeDwaeCautionGroup(group)) continue;
    const stems = group.cautionStems ?? [...KIWI_JUDGE_STEMS];
    for (const inst of group.instances ?? []) {
      const stem = doeDwaeHighlightStem(inst, stems);
      if (!KIWI_JUDGE_STEMS.has(stem)) continue;
      const pageText = byPage.get(Number(inst.pageNum)) ?? '';
      const { surface } = doeDwaeAnalyzeSurface(pageText, inst, stem);
      if (surface) out.push(surface);
    }
  }
  return out;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @param {{ analyze?: typeof analyzeLine, morphPrefetchMaxMs?: number }} [opts]
 */
export async function warmDoeDwaeMorphCache(groups, pages, opts = {}) {
  if (typeof opts.analyze === 'function') return 0;
  const texts = collectDoeDwaeSurfaces(groups, pages);
  if (!texts.length) return 0;
  return fillMorphRemoteCache(texts, opts);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @param {{ analyze?: typeof analyzeLine }} [opts]
 */
export function pruneDoeDwaeFalseMorph(groups, pages, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  /** @type {Map<number, string>} */
  const byPage = new Map();
  for (const page of pages ?? []) {
    const n = Number(page?.pageNum);
    if (!Number.isFinite(n)) continue;
    byPage.set(n, String(page.text ?? page.visualText ?? ''));
  }

  return (groups ?? []).flatMap((group) => {
    if (!isDoeDwaeCautionGroup(group)) return [group];
    const stems = group.cautionStems ?? [...KIWI_JUDGE_STEMS];
    const instances = (group.instances ?? []).filter((inst) => {
      const stem = doeDwaeHighlightStem(inst, stems);
      if (!stem) return false;
      if (!KIWI_JUDGE_STEMS.has(stem)) return true;
      const pageText = byPage.get(Number(inst.pageNum)) ?? '';
      const { surface, stemPos } = doeDwaeAnalyzeSurface(pageText, inst, stem);
      if (!surface) return false;
      const analyzed = analyze(surface, opts);
      return isKiwiDoeDwaeError(analyzed, surface, stemPos, stem) === true;
    });
    if (instances.length === 0) return [];
    return [{ ...group, instances }];
  });
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string, visualText?: string }[]} pages
 * @param {{ analyze?: typeof analyzeLine, morphPrefetchMaxMs?: number }} [opts]
 */
export async function enrichCautionDoeDwaeMorph(groups, pages, opts = {}) {
  const has = (groups ?? []).some(isDoeDwaeCautionGroup);
  if (!has) return groups;
  if (typeof opts.analyze !== 'function') {
    try {
      await bootKiwiIfNeeded({
        auxMorph: true,
        maxWaitMs: opts.morphPrefetchMaxMs ?? KIWI_BROWSER_LOAD_MAX_MS,
      });
    } catch {
      /* fail-closed prune */
    }
  }
  await warmDoeDwaeMorphCache(groups, pages, opts);
  return pruneDoeDwaeFalseMorph(groups, pages, opts);
}
