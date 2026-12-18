/**
 * ④ 지적이 「한글⏎한글」에 닿으면, 그 줄바꿈을 이어 붙인 어절로
 * 형태소·표준국어대사전 품사 색인을 한 번 더 본다.
 * - 줄바꿈이 형태소 경계면 낱말이 온전한 것이라 그대로 둔다.
 * - 형태소 한가운데인데 용언이 아니면 뺀다.
 * - 용언이면 이어 붙인 낱말로 고친다.
 *   이어 붙인 문구를 그 지적을 만든 경로로 다시 본다.
 *   시트 규칙이면 켜진 시트 규칙, 아니면 그 항목의 형태소·표제어.
 *   맞으면 남긴다. 이어 붙인 낱말 전체가 표제어면 붙여 씀.
 *   그 경로에 안 맞으면 뺀다. 붙임표 표제어만 보고 빼지 않는다.
 * page.text·① mid-eojeol 필터와 별개. 원고 전체를 다시 훑지 않는다.
 */
import { analyzeLine } from './kiwiMorph/analyze.js';
import { shouldSkipAuxiliaryVerbMatch } from './auxiliaryVerbMatchFilters.js';
import { isConfirmedAuxiliaryMorph } from './auxiliaryMorphFilter.js';
import { buildAuxiliaryVerbFindRules } from './auxiliaryVerbPattern.js';
import { gluedFindFromSpacedAuxFind } from './auxiliaryGluedFromSpaced.js';
import {
  BON_BOJO_DIRECTION,
  auxiliarySearchTailsFromBonBojoItem,
  bonBojoDirectionForItemId,
  bonBojoListItem,
  getBonBojoGroups,
} from './bonBojoRules.js';
import { compileRuleRegex } from './regexFromFind.js';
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
 * 시트에서 켜진 ④만. `enabled: false`인 보이다 등은 넣지 않는다.
 * @returns {import('./ruleTypes.js').Rule[]}
 */
function enabledAuxiliaryRulesFromSheet() {
  /** @type {import('./ruleTypes.js').Rule[]} */
  const rules = [];
  for (const group of getBonBojoGroups()) {
    for (const item of group.items ?? []) {
      if (item.enabled !== true) continue;
      const label = item.displayLabel?.trim() || item.label;
      for (const tail of auxiliarySearchTailsFromBonBojoItem(item)) {
        for (const row of buildAuxiliaryVerbFindRules(tail)) {
          rules.push({
            ...row,
            enabled: true,
            bonBojoItemId: item.id,
            label,
          });
        }
      }
    }
  }
  return rules;
}

/**
 * 이 지적의 보조용언 어간. 묶음 id가 있으면 그 항목, 없으면 표시 이름.
 * @param {{ bonBojoItemId?: string, label?: string, groupDisplayLabel?: string }} group
 * @param {{ label?: string }} inst
 */
function lemmaOfHit(group, inst) {
  const id = String(group?.bonBojoItemId ?? '').trim();
  if (id) return String(bonBojoListItem(id)?.primaryTail ?? '').trim();
  const label = String(
    inst?.label || group?.groupDisplayLabel || group?.label || '',
  ).trim();
  if (!label) return '';
  for (const sheetGroup of getBonBojoGroups()) {
    for (const item of sheetGroup.items ?? []) {
      if (String(item.displayLabel ?? '').trim() !== label) continue;
      return String(item.label ?? '').trim();
    }
  }
  return '';
}

/**
 * 이어 붙인 구간만 형태소 확인에 넘긴다.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} from
 * @param {number} to
 * @param {string} lemma
 * @param {string} surface
 */
function spanConfirmsMorph(tokens, from, to, lemma, surface) {
  const stem = String(lemma ?? '').trim();
  if (!stem) return false;
  const sliced = [];
  for (const token of tokens) {
    const pos = Number(token.position);
    if (!Number.isFinite(pos) || pos < from || pos >= to) continue;
    sliced.push({ ...token, position: pos - from });
  }
  if (!sliced.length) return false;
  return isConfirmedAuxiliaryMorph({ tokens: sliced }, stem, surface) === true;
}

/**
 * 이어 붙인 원문에 켜진 시트 규칙을 대 본다.
 * 공백을 뺀 식은 붙임 필수가 아닌 규칙에만 쓴다.
 * enrichAuxiliaryGluedFromSpaced와 같다.
 * @param {string} text
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
function matchesEnabledAuxiliaryRule(text, rules) {
  const source = String(text ?? '');
  if (!source) return false;
  for (const rule of rules) {
    if (rule?.enabled === false) continue;
    if (rule?.patternKind && rule.patternKind !== 'auxiliary-verb') continue;
    /** @type {{ find: string }[]} */
    const finds = [];
    if (rule.find) finds.push({ find: rule.find });
    const glueRequired =
      bonBojoDirectionForItemId(rule.bonBojoItemId) === BON_BOJO_DIRECTION.GLUE;
    const glued = glueRequired ? '' : gluedFindFromSpacedAuxFind(rule.find);
    if (glued) finds.push({ find: glued });
    for (const row of finds) {
      const compiled = compileRuleRegex({ ...rule, pattern: 'regex', find: row.find });
      if (!compiled) continue;
      const re = new RegExp(compiled.source, compiled.flags);
      const match = re.exec(source);
      if (!match?.[0]) continue;
      if (shouldSkipAuxiliaryVerbMatch(rule, match)) continue;
      return true;
    }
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
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {((lemma: string) => { word?: string, pos?: string }[]) | null} lookup
 * @param {((surface: string, lemma: string) => string) | null} confirmLemma
 * @param {string} lemma
 */
function finishJoin(
  inst,
  orig,
  joined,
  surface,
  tokens,
  from,
  to,
  pageIndex,
  rules,
  lookup,
  confirmLemma,
  lemma,
) {
  const spaced = withSpaceBeforeAux(surface, from, to, tokens);
  const entire = lookup
    ? entireJoinedHeadword(surface, from, to, tokens, lookup)
    : null;
  const legacy =
    !lookup && confirmLemma
      ? confirmLemma(joined, lemmaOfSinglePredicate(tokens, from, to))
      : '';
  const sheet = matchesEnabledAuxiliaryRule(joined, rules);
  const morph = spanConfirmsMorph(tokens, from, to, lemma, joined);
  /** @type {string} */
  let path = '';
  if (sheet) path = '시트';
  else if (morph) path = '형태소';
  else if (entire?.lemma || legacy) path = '사전';
  else return { kind: 'drop', inst, path: '불일치' };
  const indexPatch = pageIndex == null ? {} : { index: pageIndex };
  if (entire?.lemma || legacy) {
    const glued = joined.replace(/\s+/gu, '');
    const tipLemma = entire?.lemma || legacy;
    return {
      kind: 'rewrite',
      path,
      inst: {
        ...inst,
        ...indexPatch,
        matchedText: glued,
        suggestedText: glued,
        auxSoftWrapDisplay: true,
        auxSoftWrapOrig: orig,
        auxDictSolid: true,
        linebreakPath: path,
        tip: DICT_TIP(tipLemma),
      },
    };
  }
  const shown = spaced;
  return {
    kind: 'rewrite',
    path,
    inst: {
      ...inst,
      ...indexPatch,
      matchedText: shown,
      suggestedText: shown === joined ? inst.suggestedText : shown,
      auxSoftWrapDisplay: true,
      auxSoftWrapOrig: orig,
      linebreakPath: path,
    },
  };
}

/**
 * @param {object} inst
 * @param {string} pageText
 * @param {string} prevPageText
 * @param {(text: string) => { tokens?: object[], surface1to1?: boolean } | null} analyze
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {((lemma: string) => { word?: string, pos?: string }[]) | null} lookup
 * @param {((surface: string, lemma: string) => string) | null} confirmLemma
 * @param {string} lemma
 */
function recheckInstance(inst, pageText, prevPageText, analyze, rules, lookup, confirmLemma, lemma) {
  const start = Number(inst?.index);
  const matched = String(inst?.matchedText ?? '');
  if (!Number.isFinite(start) || start < 0 || !matched) {
    return { kind: 'keep', inst, path: '형태소 경계' };
  }
  const text = String(pageText ?? '');
  const end = start + matched.length;
  const left = leftHangulRun(text, start, prevPageText);
  const right = rightHangulRun(text, end);
  if (!left && !right) return { kind: 'keep', inst, path: '형태소 경계' };

  const core = matched.replace(/[\n\r]+/gu, '');
  const surface = `${left}${core}${right}`;
  const cuts = [];
  if (left) cuts.push(left.length);
  if (right) cuts.push(left.length + core.length);
  const analyzed = analyze(surface);
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return { kind: 'keep', inst, path: '분석 없음' };
  const cutTokens = tokensCutInside(tokens, cuts);
  if (!cutTokens.length) {
    if (!right) return { kind: 'keep', inst, path: '형태소 경계' };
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
    if (endAt === cut) return { kind: 'keep', inst, path: '형태소 경계' };
    const joined = surface.slice(left.length, endAt);
    if (!joined || joined === core) return { kind: 'keep', inst, path: '형태소 경계' };
    return finishJoin(
      inst,
      matched,
      joined,
      surface,
      tokens,
      left.length,
      endAt,
      null,
      rules,
      lookup,
      confirmLemma,
      lemma,
    );
  }
  const verbCut = cutTokens.every(
    (token) =>
      VERB_TAG.test(String(token.tag ?? '')) ||
      ENDING_TAG.test(String(token.tag ?? '')),
  );
  if (!verbCut) return { kind: 'drop', inst, path: '품사' };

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
  if (!joined || joined === core) return { kind: 'keep', inst, path: '형태소 경계' };
  const pageIndex = left ? pageStartOfLeft(text, start, left) : start;
  return finishJoin(
    inst,
    matched,
    joined,
    surface,
    tokens,
    from,
    to,
    pageIndex,
    rules,
    lookup,
    confirmLemma,
    lemma,
  );
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {{
 *   analyze?: typeof analyzeLine,
 *   confirmLemma?: (surface: string, predicateLemma: string) => string,
 *   posIndex?: { index?: Record<string, { word?: string, pos?: string }[]> },
 *   rules?: import('./ruleTypes.js').Rule[],
 *   onDecision?: (row: {
 *     pageNum?: number,
 *     matchedText: string,
 *     path: string,
 *     action: string,
 *     shown: string,
 *     tip?: string,
 *   }) => void,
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
  const rules = Array.isArray(opts.rules)
    ? opts.rules.filter((rule) => rule?.enabled !== false)
    : enabledAuxiliaryRulesFromSheet();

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
    const lemmaOfGroup = lemmaOfHit(group, {});
    const next = [];
    for (const inst of instances) {
      const page = pageByNum.get(inst.pageNum);
      const lemma = lemmaOfGroup || lemmaOfHit(group, inst);
      const judged = recheckInstance(
        inst,
        page?.text ?? '',
        prevTextByNum.get(inst.pageNum) ?? '',
        analyze,
        rules,
        lookup,
        confirm,
        lemma,
      );
      opts.onDecision?.({
        pageNum: inst.pageNum,
        matchedText: String(inst.matchedText ?? ''),
        path: judged.path || '',
        action: judged.kind === 'drop' ? '빠짐' : judged.inst === inst ? '그대로' : '바뀜',
        shown: judged.kind === 'drop' ? '' : String(judged.inst?.matchedText ?? ''),
        tip: judged.kind === 'drop' ? '' : String(judged.inst?.tip ?? ''),
      });
      if (judged.kind === 'drop') continue;
      next.push(judged.inst);
    }
    if (next.length === instances.length && next.every((row, i) => row === instances[i])) {
      return [group];
    }
    return next.length ? [{ ...group, instances: next }] : [];
  });
}
