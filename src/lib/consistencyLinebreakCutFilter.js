/**
 * ④ 지적이 「한글⏎한글」에 닿으면, 그 줄바꿈을 이어 붙인 어절로
 * 형태소·표준국어대사전 품사 색인을 한 번 더 본다.
 * - 줄바꿈이 형태소 경계면 낱말이 온전한 것이라 그대로 둔다.
 * - 형태소 한가운데인데 용언이 아니면 뺀다.
 * - 용언이면 이어 붙인 낱말로 고친다.
 *   붙여 씀은 이어 붙인 낱말 전체가 표제어일 때만.
 *   보조용언 자리가 없고 뒷말이 앞말과 한 표제어가 되면 뺀다.
 *   보조용언이 남아 있고 통째가 표제어가 아니면 띄어 보여 준다.
 * page.text·① mid-eojeol 필터와 별개. 원고 전체를 다시 훑지 않는다.
 */
import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  ensureStdictPosIndexLoaded,
  lookupStdictPosHits,
} from './stdictPosIndex.js';

const HANGUL = /[\uAC00-\uD7A3]/u;
const NL = /[\n\r]/u;
const VERB_TAG = /^(VV|VA|VX|XSV|XSA)/u;
const ENDING_TAG = /^(EC|EP|EF|ETM|ETN)/u;
const PRED_TAG = /^(VV|VA)/u;
const AUX_TAG = /^(VX|XSA)/u;
const CONTENT_TAG = /^(NNG|NNP|NNB|NP|NR|MAG|MM|SL|SH|SN|VV|VA|VX|XSV|XSA)/u;
const JOIN_HYPHEN = /[\uAC00-\uD7A3]-[\uAC00-\uD7A3]/u;
const DICT_TIP = (lemma) => `『표준국어대사전』 「${lemma}」 등재`;

/**
 * @param {string} raw
 */
function hangulOnly(raw) {
  return String(raw ?? '').replace(/[^\uAC00-\uD7A3]/gu, '');
}

/**
 * 표제어 표기에서 붙임표·동음이의 번호를 뺀다.
 * @param {string} raw
 */
function cleanHeadword(raw) {
  return String(raw ?? '')
    .replace(/[-^]/gu, '')
    .replace(/\d+$/u, '')
    .trim();
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 */
function spanTokens(tokens, from, to) {
  return tokens.filter((token) => {
    const pos = Number(token.position);
    const tokenEnd = pos + Number(token.length);
    return pos < to && tokenEnd > from;
  });
}

/**
 * @param {{ tag?: string, position?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 */
function firstAuxToken(tokens, from, to) {
  let best = null;
  for (const token of spanTokens(tokens, from, to)) {
    if (!AUX_TAG.test(String(token.tag ?? ''))) continue;
    if (!best || Number(token.position) < Number(best.position)) best = token;
  }
  return best;
}

/**
 * @param {{ str?: string }} token
 */
function stemLemma(token) {
  const stem = hangulOnly(token?.str);
  if (!stem) return '';
  return stem.endsWith('다') ? stem : `${stem}다`;
}

/**
 * 본용언 표면 + 보조용언 어간 + 다. `가르쳐주는` → `가르쳐주다`.
 * @param {string} surface
 * @param {{ str?: string, position?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 */
function compoundCitation(surface, tokens, from, to) {
  const aux = firstAuxToken(tokens, from, to);
  if (!aux) return '';
  const at = Number(aux.position);
  if (!Number.isFinite(at) || at < from || at > to) return '';
  const auxStem = hangulOnly(aux.str);
  if (!auxStem) return '';
  return `${hangulOnly(surface.slice(from, at))}${auxStem}다`;
}

/**
 * @param {string} lemma
 * @param {{ word?: string, pos?: string }[]} hits
 */
function filterPredicateHits(lemma, hits) {
  const key = hangulOnly(lemma);
  if (!key) return [];
  return (hits ?? []).filter((hit) => {
    const pos = String(hit?.pos ?? '');
    if (!pos.includes('동사') && !pos.includes('형용사')) return false;
    return hangulOnly(hit?.word) === key;
  });
}

/**
 * @param {string} lemma
 * @param {(lemma: string) => { word?: string, pos?: string }[]} lookup
 */
function predicateHits(lemma, lookup) {
  return lookup(lemma) ?? [];
}

/**
 * 이어 붙인 낱말 전체의 표제어. 앞말만 등재된 경우(가르치다)는 아니다.
 * @param {string} surface
 * @param {number} from
 * @param {number} to
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {(lemma: string) => { word?: string, pos?: string }[]} lookup
 */
function entireJoinedHeadword(surface, from, to, tokens, lookup) {
  const span = spanTokens(tokens, from, to);
  const aux = firstAuxToken(tokens, from, to);
  const preds = span.filter((token) => PRED_TAG.test(String(token.tag ?? '')));
  /** @type {string} */
  let lemma = '';
  /** @type {{ position?: number } | null} */
  let anchor = null;
  if (aux) {
    lemma = compoundCitation(surface, tokens, from, to);
    anchor = preds[0] ?? aux;
  } else if (preds.length === 1) {
    lemma = stemLemma(preds[0]);
    anchor = preds[0];
  }
  if (!lemma || !anchor) return null;
  const hits = predicateHits(lemma, lookup);
  if (!hits.length) return null;
  const anchorPos = Number(anchor.position);
  const before = span.some((token) => {
    const pos = Number(token.position);
    return pos < anchorPos && CONTENT_TAG.test(String(token.tag ?? ''));
  });
  if (before) return null;
  return { lemma: cleanHeadword(hits[0].word) || hangulOnly(lemma) };
}

/**
 * 줄바꿈 양쪽이 한 표제어(나타-내다)가 되어 보조용언 자리가 없어진 경우.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 * @param {number[]} cuts
 * @param {(lemma: string) => { word?: string, pos?: string }[]} lookup
 */
function auxiliarySlotGone(tokens, from, to, cuts, lookup) {
  for (const token of spanTokens(tokens, from, to)) {
    if (!PRED_TAG.test(String(token.tag ?? ''))) continue;
    const pos = Number(token.position);
    const tokenEnd = pos + Number(token.length);
    if (!cuts.some((cut) => pos < cut && cut < tokenEnd)) continue;
    const hits = predicateHits(stemLemma(token), lookup);
    if (hits.some((hit) => JOIN_HYPHEN.test(String(hit.word ?? '')))) return true;
  }
  return false;
}

/**
 * @param {string} surface
 * @param {number} from
 * @param {number} to
 * @param {{ tag?: string, position?: number }[]} tokens
 */
function withSpaceBeforeAux(surface, from, to, tokens) {
  const joined = surface.slice(from, to);
  const aux = firstAuxToken(tokens, from, to);
  if (!aux) return joined;
  const rel = Number(aux.position) - from;
  if (rel <= 0 || rel >= joined.length) return joined;
  if (/\s/u.test(joined[rel - 1] ?? '')) return joined;
  return `${joined.slice(0, rel)} ${joined.slice(rel)}`;
}

/**
 * @param {string} text
 * @param {number} index
 * @param {string} [prevPageText]
 */
function leftHangulRun(text, index, prevPageText = '') {
  const src = index > 0 ? text : String(prevPageText ?? '');
  let i = index > 0 ? index - 1 : src.length - 1;
  if (i < 0) return '';
  if (index > 0 && !NL.test(text[i] ?? '')) return '';
  while (i >= 0 && NL.test(src[i] ?? '')) i -= 1;
  if (i < 0 || !HANGUL.test(src[i] ?? '')) return '';
  const end = i + 1;
  while (i >= 0 && HANGUL.test(src[i] ?? '')) i -= 1;
  return src.slice(i + 1, end);
}

/**
 * @param {string} text
 * @param {number} end
 */
function rightHangulRun(text, end) {
  let j = end;
  if (j >= text.length || !NL.test(text[j] ?? '')) return '';
  while (j < text.length && NL.test(text[j] ?? '')) j += 1;
  if (j >= text.length || !HANGUL.test(text[j] ?? '')) return '';
  const start = j;
  while (j < text.length && HANGUL.test(text[j] ?? '')) j += 1;
  return text.slice(start, j);
}

/**
 * @param {string} text
 * @param {number} start
 * @param {string} left
 */
function pageStartOfLeft(text, start, left) {
  if (!left) return start;
  let i = start - 1;
  while (i >= 0 && NL.test(text[i] ?? '')) i -= 1;
  while (i >= 0 && HANGUL.test(text[i] ?? '')) i -= 1;
  return i + 1;
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number[]} cuts
 */
function tokensCutInside(tokens, cuts) {
  return tokens.filter((token) => {
    const pos = Number(token.position);
    const len = Number(token.length);
    if (!Number.isFinite(pos) || !Number.isFinite(len)) return false;
    return cuts.some((cut) => pos < cut && cut < pos + len);
  });
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 */
function lemmaOfSinglePredicate(tokens, from, to) {
  const span = tokens.filter((token) => {
    const pos = Number(token.position);
    return pos >= from && pos < to;
  });
  const preds = span.filter((token) => PRED_TAG.test(String(token.tag ?? '')));
  const aux = span.filter((token) => /^(VX|XSV|XSA)/u.test(String(token.tag ?? '')));
  if (preds.length !== 1 || aux.length) return '';
  const stem = String(preds[0].str ?? '').replace(/[^\uAC00-\uD7A3]/gu, '');
  if (!stem) return '';
  return stem.endsWith('다') ? stem : `${stem}다`;
}

/**
 * @param {object} inst
 * @param {string} orig
 * @param {string} joined
 * @param {string} surface
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 * @param {number[]} cuts
 * @param {number | null} pageIndex
 * @param {((lemma: string) => { word?: string, pos?: string }[]) | null} lookup
 * @param {((surface: string, lemma: string) => string) | null} confirmLemma
 */
function finishJoin(
  inst,
  orig,
  joined,
  surface,
  tokens,
  from,
  to,
  cuts,
  pageIndex,
  lookup,
  confirmLemma,
) {
  const entire = lookup
    ? entireJoinedHeadword(surface, from, to, tokens, lookup)
    : null;
  const indexPatch = pageIndex == null ? {} : { index: pageIndex };
  if (entire?.lemma) {
    const glued = joined.replace(/\s+/gu, '');
    return {
      kind: 'rewrite',
      inst: {
        ...inst,
        ...indexPatch,
        matchedText: glued,
        suggestedText: glued,
        auxSoftWrapDisplay: true,
        auxSoftWrapOrig: orig,
        auxDictSolid: true,
        tip: DICT_TIP(entire.lemma),
      },
    };
  }
  if (lookup && auxiliarySlotGone(tokens, from, to, cuts, lookup)) {
    return { kind: 'drop', inst };
  }
  const legacy =
    !lookup && confirmLemma
      ? confirmLemma(joined, lemmaOfSinglePredicate(tokens, from, to))
      : '';
  if (legacy) {
    const glued = joined.replace(/\s+/gu, '');
    return {
      kind: 'rewrite',
      inst: {
        ...inst,
        ...indexPatch,
        matchedText: glued,
        suggestedText: glued,
        auxSoftWrapDisplay: true,
        auxSoftWrapOrig: orig,
        auxDictSolid: true,
        tip: DICT_TIP(legacy),
      },
    };
  }
  const shown = withSpaceBeforeAux(surface, from, to, tokens);
  return {
    kind: 'rewrite',
    inst: {
      ...inst,
      ...indexPatch,
      matchedText: shown,
      suggestedText: shown === joined ? inst.suggestedText : shown,
      auxSoftWrapDisplay: true,
      auxSoftWrapOrig: orig,
    },
  };
}

/**
 * @param {object} inst
 * @param {string} pageText
 * @param {string} prevPageText
 * @param {(text: string) => { tokens?: object[], surface1to1?: boolean } | null} analyze
 * @param {((lemma: string) => { word?: string, pos?: string }[]) | null} lookup
 * @param {((surface: string, lemma: string) => string) | null} confirmLemma
 */
function recheckInstance(inst, pageText, prevPageText, analyze, lookup, confirmLemma) {
  const start = Number(inst?.index);
  const matched = String(inst?.matchedText ?? '');
  if (!Number.isFinite(start) || start < 0 || !matched) return { kind: 'keep', inst };
  const text = String(pageText ?? '');
  const end = start + matched.length;
  const left = leftHangulRun(text, start, prevPageText);
  const right = rightHangulRun(text, end);
  if (!left && !right) return { kind: 'keep', inst };

  const core = matched.replace(/[\n\r]+/gu, '');
  const surface = `${left}${core}${right}`;
  const cuts = [];
  if (left) cuts.push(left.length);
  if (right) cuts.push(left.length + core.length);
  const analyzed = analyze(surface);
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return { kind: 'keep', inst };
  const cutTokens = tokensCutInside(tokens, cuts);
  if (!cutTokens.length) {
    if (!right) return { kind: 'keep', inst };
    const cut = left.length + core.length;
    let endAt = cut;
    let grew = true;
    while (grew) {
      grew = false;
      for (const token of tokens) {
        const pos = Number(token.position);
        const tokenEnd = pos + Number(token.length);
        if (pos > endAt || tokenEnd <= endAt) continue;
        if (!ENDING_TAG.test(String(token.tag ?? ''))) continue;
        if (pos <= endAt) {
          endAt = Math.max(endAt, tokenEnd);
          grew = true;
        }
      }
    }
    if (endAt === cut) return { kind: 'keep', inst };
    const joined = surface.slice(left.length, endAt);
    if (!joined || joined === core) return { kind: 'keep', inst };
    return finishJoin(
      inst,
      matched,
      joined,
      surface,
      tokens,
      left.length,
      endAt,
      cuts,
      null,
      lookup,
      confirmLemma,
    );
  }
  const verbCut = cutTokens.every(
    (token) =>
      VERB_TAG.test(String(token.tag ?? '')) ||
      ENDING_TAG.test(String(token.tag ?? '')),
  );
  if (!verbCut) return { kind: 'drop', inst };

  const matchStart = left.length;
  const matchEnd = left.length + core.length;
  let from = matchStart;
  let to = matchEnd;
  for (const token of tokens) {
    const pos = Number(token.position);
    const tokenEnd = pos + Number(token.length);
    const overlaps = pos < matchEnd && tokenEnd > matchStart;
    const hasCut = cuts.some((cut) => pos < cut && cut < tokenEnd);
    if (!overlaps && !hasCut) continue;
    from = Math.min(from, pos);
    to = Math.max(to, tokenEnd);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const token of tokens) {
      const pos = Number(token.position);
      const tokenEnd = pos + Number(token.length);
      if (tokenEnd <= from || pos > to) continue;
      const tag = String(token.tag ?? '');
      const closer =
        ENDING_TAG.test(tag) || /^(VX|XSV|XSA|VV|VA)/u.test(tag);
      if (pos >= to && !closer) continue;
      if (pos < from) {
        from = pos;
        grew = true;
      }
      if (tokenEnd > to && (pos < to || closer)) {
        to = tokenEnd;
        grew = true;
      }
    }
  }
  const joined = surface.slice(from, to);
  if (!joined || joined === core) return { kind: 'keep', inst };
  const pageIndex = left ? pageStartOfLeft(text, start, left) : start;
  return finishJoin(
    inst,
    matched,
    joined,
    surface,
    tokens,
    from,
    to,
    cuts,
    pageIndex,
    lookup,
    confirmLemma,
  );
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {{
 *   analyze?: typeof analyzeLine,
 *   confirmLemma?: (surface: string, predicateLemma: string) => string,
 *   posIndex?: { index?: Record<string, { word?: string, pos?: string }[]> },
 * }} [opts]
 */
export async function recheckAuxiliaryLinebreakJoins(groups, pages, opts = {}) {
  const list = Array.isArray(groups) ? groups : [];
  if (!list.some((g) => g?.instances?.length)) return list;
  const analyze = opts.analyze ?? analyzeLine;
  /** @type {((lemma: string) => { word?: string, pos?: string }[]) | null} */
  let lookup = null;
  if (opts.posIndex) {
    const table = opts.posIndex.index ?? {};
    lookup = (lemma) => filterPredicateHits(lemma, table[hangulOnly(lemma)] ?? []);
  } else if (typeof opts.confirmLemma !== 'function') {
    await ensureStdictPosIndexLoaded();
    lookup = (lemma) =>
      filterPredicateHits(lemma, lookupStdictPosHits(hangulOnly(lemma)));
  }
  const confirm =
    typeof opts.confirmLemma === 'function' ? opts.confirmLemma : null;

  const pageByNum = new Map((pages ?? []).map((p) => [p.pageNum, p]));
  const sortedNums = [...pageByNum.keys()].sort((a, b) => a - b);
  /** @type {Map<number, string>} */
  const prevTextByNum = new Map();
  for (let i = 0; i < sortedNums.length; i += 1) {
    const n = sortedNums[i];
    const prevN = i > 0 ? sortedNums[i - 1] : null;
    prevTextByNum.set(
      n,
      prevN != null ? String(pageByNum.get(prevN)?.text ?? '') : '',
    );
  }

  return list.flatMap((group) => {
    const instances = group?.instances ?? [];
    if (!instances.length) return [group];
    if (group?.patternKind && group.patternKind !== 'auxiliary-verb') {
      return [group];
    }
    const next = [];
    for (const inst of instances) {
      const page = pageByNum.get(inst.pageNum);
      const judged = recheckInstance(
        inst,
        page?.text ?? '',
        prevTextByNum.get(inst.pageNum) ?? '',
        analyze,
        lookup,
        confirm,
      );
      if (judged.kind === 'drop') continue;
      next.push(judged.inst);
    }
    if (next.length === instances.length && next.every((row, i) => row === instances[i])) {
      return [group];
    }
    return next.length ? [{ ...group, instances: next }] : [];
  });
}
