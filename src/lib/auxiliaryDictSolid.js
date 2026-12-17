/**
 * 본용언+보조용언 2차.
 * 합성 기본형이 추출본(`stdict-verb-forms.json`)에 있으면 띄운 발견은 붙여 쓰라고 표시한다.
 * 3음절 띄어쓰기 칸은 본용언 citation이 H(K∪H∖K)에 있을 때만 남긴다(로컬, API 없음).
 * 붙여쓰기 가능 칸에서는 추출본 띄움 필수 활용형(복합 본용언)을 빼고,
 * 단일어·mixed·미등재와 bon_allow 예외(깨뜨려 등)는 남긴다.
 * 합성어 등재 뱃지도 본보조 관문(연결어미 다음이 그 기본형)을 통과한 것만 남긴다.
 * 1차 찾기(ruleEngine)는 건드리지 않는다.
 */

import {
  auxiliarySearchTailsFromBonBojoItem,
  bonBojoDictCompoundExceptForItemId,
  bonBojoDisplayLabelForItem,
  bonBojoListItem,
  bonBojoUiGroupForItemId,
  bonVerbAllowForItemId,
  getBonBojoGroups,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  BON_BOJO_UI_GROUP,
} from './bonBojoRules.js';
import { isBonVerbHeadOnAllowList } from './auxiliaryVerbMatchFilters.js';
import {
  attachAuxiliaryVerbPairFields,
  auxiliaryLemmaFromGroup,
  isConfirmedAuxiliaryMorph,
  isNounJosaRiskAuxLemma,
  warmAuxiliaryMorphCache,
} from './auxiliaryMorphFilter.js';
import { appendAuxiliaryVerbPairUnifyGroups } from './auxiliaryVerbPairUnify.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import {
  citationHasCompoundHyphen,
  clearStdictVerbFormsCache,
  ensureStdictVerbFormsLoaded,
  hasCompoundHyphenIndex,
  isSpaceRequiredVerbForm,
  resolveSpaceRequiredLemma,
  shouldSilenceLongCompoundHostAsRegisteredLemma,
} from './stdictVerbForms.js';

const DICT_TIP = (lemma) => `『표준국어대사전』 「${lemma}」 등재`;
const DICT_ENTRY_TIP = /^『표준국어대사전』 「([^」]+)」 등재$/;

/** 등재 안내 문장에서 표제어. 아니면 빈 문자열. */
export function auxiliaryDictEntryLemma(tip) {
  const matched = DICT_ENTRY_TIP.exec(String(tip ?? '').trim());
  return matched?.[1] ?? '';
}

/** @deprecated 붙임표는 로컬 H. 카운터는 0으로 유지(호환). */
let sessionStdictCalls = 0;
let lastRunStdictCalls = 0;

export function auxiliaryDictSolidStdictCallCount() {
  return { lastRun: lastRunStdictCalls, session: sessionStdictCalls };
}

export function resetAuxiliaryDictSolidStdictCallCount() {
  sessionStdictCalls = 0;
  lastRunStdictCalls = 0;
}

/** @param {string} matchedText */
export function solidSurface(matchedText) {
  return String(matchedText ?? '').replace(/\s+/g, '');
}

/**
 * 사전에 등재된 합성어 발견.
 * - 띄어 쓴 표면 → 붙여 쓴 수정안 (`들어 온` + `들어온`)
 * - 이미 붙여 쓴 표면이 등재 표제어 (`auxDictSolid`)
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 */
export function isAuxiliaryDictSolidInstance(inst) {
  if (inst?.auxDictSolid) return true;
  const matched = String(inst?.matchedText ?? '').trim();
  const suggested = String(inst?.suggestedText ?? '').trim();
  return (
    Boolean(matched) &&
    Boolean(suggested) &&
    /\s/.test(matched) &&
    !/\s/.test(suggested) &&
    matched.replace(/\s+/g, '') === suggested
  );
}

/**
 * 이미 붙여 쓴·사전 등재만 (`auxDictSolid`).
 * 띄움→붙임 제안(spaced solid)은 포함하지 않는다 — 「합」행용.
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 */
export function isAuxiliaryGluedDictSolidInstance(inst) {
  return Boolean(inst?.auxDictSolid);
}

/**
 * `들어 온 → 들어온 10P`
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 * @param {string} [pageText]
 */
export function auxiliarySolidHitLabel(inst, pageText = '') {
  if (!isAuxiliaryDictSolidInstance(inst)) return '';
  const body = `${String(inst.matchedText).trim()} → ${String(inst.suggestedText).trim()}`;
  const page = String(pageText ?? '').trim();
  return page ? `${body} ${page}` : body;
}

/**
 * 첫 어절의 한글만. `들어 온` → `들어`, `쉬어 가라고` → `쉬어`
 * @param {string} matchedText
 */
export function headEojeol(matchedText) {
  const first = String(matchedText ?? '').trim().split(/\s+/)[0] ?? '';
  return first.replace(/[^\uAC00-\uD7A3]/g, '');
}

/**
 * 시트 표시명 `(아/어) + 오다` 또는 label `오` → `오다`
 * @param {string} [itemId]
 * @param {string} [displayLabel]
 */
export function auxiliaryBaseForm(itemId, displayLabel) {
  const fromLabel = String(
    displayLabel || (itemId ? bonBojoDisplayLabelForItem(itemId) : '') || '',
  );
  const named = fromLabel.match(/\+\s*([\uAC00-\uD7A3]+다)\s*$/);
  if (named) return named[1];
  const primary = itemId ? bonBojoListItem(itemId)?.primaryTail || '' : '';
  if (primary.endsWith('다') && primary.length >= 2) return primary;
  if (/^[\uAC00-\uD7A3]+$/.test(primary)) return `${primary}다`;
  return '';
}

/**
 * `들어 온` + 오다 → `들어오다`
 * @param {string} matchedText
 * @param {string} [itemId]
 * @param {string} [displayLabel]
 */
export function compoundLemma(matchedText, itemId, displayLabel) {
  const head = headEojeol(matchedText);
  const aux = auxiliaryBaseForm(itemId, displayLabel);
  // 한 글자 본용언도 본다(해 보다→해보다, 커 지다→커지다). 사전에 있을 때만 쓰인다.
  if (head.length < 1 || !aux) return '';
  return `${head}${aux}`;
}

/**
 * 시트 원본 항목(stems 포함). listItem에는 stems가 없다.
 * @param {string} [itemId]
 */
function sheetItemById(itemId) {
  const id = String(itemId ?? '').trim();
  if (!id) return null;
  for (const group of getBonBojoGroups()) {
    for (const item of group.items ?? []) {
      if (item.id === id) return item;
    }
  }
  return null;
}

/**
 * 시트 stem 뒤절. `아 가` → `가`. 긴 onset부터.
 * @param {string} [itemId]
 */
function stemOnsetsForItem(itemId) {
  const item = sheetItemById(itemId);
  if (!item) return [];
  /** @type {Set<string>} */
  const onsets = new Set();
  for (const tail of auxiliarySearchTailsFromBonBojoItem(item)) {
    const parts = String(tail ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 2 && parts[1]) onsets.add(parts[1]);
  }
  return [...onsets].sort(
    (a, b) => b.length - a.length || a.localeCompare(b, 'ko'),
  );
}

/**
 * 붙여 쓴 표면 → 사전 질의. `쉬어가라고` + 가다 → `쉬어가다`.
 * @param {string} matchedText
 * @param {string} [itemId]
 * @param {string} [displayLabel]
 */
export function gluedCompoundLemma(matchedText, itemId, displayLabel) {
  const solid = String(matchedText ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
  const aux = auxiliaryBaseForm(itemId, displayLabel);
  if (solid.length < 3 || !aux) return '';
  for (const onset of stemOnsetsForItem(itemId)) {
    if (!onset) continue;
    // i=1: 한 글자 본용언(해보다·커졌다). 사전 표제어일 때만 결과가 쓰인다.
    for (let i = 1; i <= solid.length - onset.length; i += 1) {
      if (solid.startsWith(onset, i)) {
        return `${solid.slice(0, i)}${aux}`;
      }
    }
  }
  return '';
}

/** 연결어미 아·어로 시작하는 붙임 표면. */
function startsWithAeoConnective(matchedText) {
  const ch = String(matchedText ?? '').match(/[\uAC00-\uD7A3]/u)?.[0];
  return ch === '아' || ch === '어';
}

/**
 * 줄바꿈으로 잘린 앞 음절. `끓\n어오르는` + index=2 → `끓`.
 * @param {string} pageText
 * @param {number} [index]
 */
function prevHangulSyllable(pageText, index) {
  if (!Number.isFinite(index) || index <= 0) return '';
  const m = String(pageText ?? '')
    .slice(0, index)
    .match(/([\uAC00-\uD7A3])\s*$/u);
  return m ? m[1] : '';
}

/**
 * 띄움 필수 붙임이 아·어로 시작하면, 줄을 붙인 본문에서 앞 음절을 이어 붙인다.
 * @param {string} matchedText
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 * @param {readonly { pageNum?: number, text?: string }[] | undefined} pageTexts
 */
function softWrapNextHangulSuffix(matchedText, inst, pageTexts) {
  const pageNum = inst?.pageNum;
  const at = Number.isFinite(inst?.index) ? inst.index : inst?.start;
  const page = (pageTexts ?? []).find((p) => p?.pageNum === pageNum);
  const text = page?.text ?? '';
  const matched = String(matchedText ?? '');
  if (!Number.isFinite(at) || !text || text.slice(at, at + matched.length) !== matched) {
    return matched;
  }
  const rest = text.slice(at + matched.length);
  // 만들어낸다.⏎이 — 마침표 등 문장부호 너머는 잇지 않음
  if (/^[.。!?！？…‥]/.test(rest)) return matched;
  // 끌어내⏎는 — 다음 줄 어미 1음절만. 알아볼⏎다양한 은 제외
  const soft = rest.match(
    /^[\n\r]+([는은이가을를도만과와다가고며면])(?![\uAC00-\uD7A3])/u,
  );
  if (!soft) return matched;
  return `${matched.replace(/[^\uAC00-\uD7A3]/g, '')}${soft[1]}`;
}

function linebreakJoinedGluedSurface(matchedText, inst, pageTexts) {
  const withNext = softWrapNextHangulSuffix(matchedText, inst, pageTexts);
  if (!startsWithAeoConnective(matchedText)) return withNext;
  const pageNum = inst?.pageNum;
  const at = Number.isFinite(inst?.index) ? inst.index : inst?.start;
  const page = (pageTexts ?? []).find((p) => p?.pageNum === pageNum);
  const prev = prevHangulSyllable(page?.text ?? '', at);
  if (!prev) return withNext;
  return `${prev}${withNext.replace(/[^\uAC00-\uD7A3]/g, '')}`;
}

/** @type {[string, string][] | null} */
let auxOnsetBases = null;

/** 시트 stem의 보조 토큰 → `주다` 같은 기본형. 토큰이 두 기본형에 겹치면 뺀다. */
function auxOnsetBaseList() {
  if (auxOnsetBases) return auxOnsetBases;
  /** @type {Map<string, Set<string>>} */
  const byOnset = new Map();
  for (const group of getBonBojoGroups()) {
    for (const item of group.items) {
      if (item.id === BON_BOJO_LONG_COMPOUND_SPLIT_ID) continue;
      const base = auxiliaryBaseForm(item.id, item.displayLabel);
      if (!base) continue;
      for (const tail of auxiliarySearchTailsFromBonBojoItem(item)) {
        const parts = tail.trim().split(/\s+/).filter(Boolean);
        if (parts.length !== 2 || !parts[1]) continue;
        const onset = parts[1];
        if (!byOnset.has(onset)) byOnset.set(onset, new Set());
        byOnset.get(onset).add(base);
      }
    }
  }
  auxOnsetBases = [...byOnset.entries()]
    .filter(([, bases]) => bases.size === 1)
    .map(([onset, bases]) => [onset, [...bases][0]])
    .sort(
      (a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0], 'ko'),
    );
  return auxOnsetBases;
}

/**
 * 띄어쓰기 제안 `어루만져 주세요` → 사전 표제어 `어루만져주다`.
 * @param {string} suggestedText
 */
export function longCompoundSplitLemma(suggestedText) {
  const parts = String(suggestedText ?? '').trim().split(/\s+/);
  if (parts.length < 2) return '';
  const head = parts[0].replace(/[^\uAC00-\uD7A3]/g, '');
  const tail = parts.slice(1).join('').replace(/[^\uAC00-\uD7A3]/g, '');
  if (head.length < 3 || !tail) return '';
  const hit = auxOnsetBaseList().find(([onset]) => tail.startsWith(onset));
  if (!hit) return '';
  return `${head}${hit[1]}`;
}

const CITATION_STEM = /^(NNG|NNP|XR|XPN|XSN|MAG|VV|VA|VX|XSV|XSA)(-|$)/;

/**
 * 활용형 분석에서 사전 기본형을 만든다. `어루만지/VV` → `어루만지다`.
 * 어미·선어말어미는 빼며, 분석이 없으면 빈 문자열이다.
 * @param {{ str?: string, tag?: string }[] | null | undefined} tokens
 */
export function bonVerbCitation(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return '';
  const parts = [];
  for (const token of tokens) {
    if (!CITATION_STEM.test(String(token?.tag ?? ''))) continue;
    const piece = String(token?.str ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
    if (piece) parts.push(piece);
  }
  if (!parts.length) return '';
  const stem = parts.join('');
  return stem.endsWith('다') ? stem : `${stem}다`;
}

/**
 * 표제어 글자가 질의와 같고 `-`가 있으며 품사가 용언이면 합성·파생.
 * `^`만 있는 표제어는 해당하지 않는다.
 * @param {{ word?: string, pos?: string }[] | null | undefined} headwords
 * @param {string} citation
 */
export function headwordHasCompoundHyphen(headwords, citation) {
  const q = String(citation ?? '').trim();
  if (!q || !Array.isArray(headwords)) return false;
  return headwords.some((hit) => {
    const raw = String(hit?.word ?? '').trim();
    const plain = raw.replace(/[-^]/g, '');
    return (
      plain === q &&
      raw.includes('-') &&
      /동사|형용사|보조/.test(String(hit?.pos ?? ''))
    );
  });
}

/** @param {string} suggestedText */
function splitHead(suggestedText) {
  const head = String(suggestedText ?? '').trim().split(/\s+/)[0] ?? '';
  return head.replace(/[^\uAC00-\uD7A3]/g, '');
}

/**
 * 긴 합성어 띄어쓰기 제안에서 사전 질의용 기본형(citation)을 만든다.
 * API·로컬 게이트 측정이 같은 앞단을 쓰도록 루프에서 분리한다.
 * @param {{ suggestedText?: string }} row
 * @param {typeof analyzeLine} analyze
 */
export function citationOfSplitRow(row, analyze) {
  const head = splitHead(row?.suggestedText);
  let tokens = null;
  if (head) {
    try {
      tokens = analyze(head)?.tokens ?? null;
    } catch {
      tokens = null;
    }
  }
  return bonVerbCitation(tokens);
}

export function clearAuxiliaryDictSolidCache() {
  clearStdictVerbFormsCache();
}

/**
 * 추출본 기본형 키, 또는 활용형 표면→유일 기본형으로 등재.
 * @param {string} lemma
 * @param {{ verbForms?: object, fetchImpl?: typeof fetch, dataUrl?: string, surface?: string }} [opts]
 */
export async function isRegisteredPredicateLemma(lemma, opts = {}) {
  await ensureStdictVerbFormsLoaded(opts);
  return Boolean(resolveSpaceRequiredLemma(lemma, opts.surface));
}


/**
 * 붙여쓰기 가능 칸에서 본용언 활용형. 띄운 제안·표면의 첫 어절, 없으면 보조 onset으로 자른다.
 * @param {import('./ruleEngine.js').MatchInstance | null | undefined} inst
 * @param {string} [itemId]
 */
export function bonVerbHeadFromAuxInstance(inst, itemId = '') {
  const suggested = String(inst?.suggestedText ?? '').trim();
  if (/\s/.test(suggested)) return headEojeol(suggested);
  const matched = String(inst?.matchedText ?? '').trim();
  if (/\s/.test(matched)) return headEojeol(matched);
  const solid = matched.replace(/[^\uAC00-\uD7A3]/g, '');
  if (!solid) return '';
  for (const onset of stemOnsetsForItem(itemId)) {
    if (!onset) continue;
    for (let i = 2; i <= solid.length - onset.length; i += 1) {
      if (solid.startsWith(onset, i)) return solid.slice(0, i);
    }
  }
  return '';
}

/**
 * 추출본에 있는 3음절+ 복합 본용언은 띄움 필수 칸으로 보내고,
 * 단일어·mixed·미등재와 bon_allow 예외는 붙여쓰기 가능 칸에 남긴다.
 * 붙여쓰기 필수(지다·하다)는 건드리지 않는다 — `익숙해 지라고`처럼
 * 앞절이 추출본 활용형이어도 필수 칸에서 지우면 안 된다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 */
export function pruneCompoundHeadsFromGlueOptional(groups) {
  return (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    if (group.auxSplitLongCompound || group.auxNonAeoSpace) return group;
    if (
      bonBojoUiGroupForItemId(group.bonBojoItemId) !==
      BON_BOJO_UI_GROUP.GLUE_OPTIONAL
    ) {
      return group;
    }
    const allow = bonVerbAllowForItemId(group.bonBojoItemId);
    const instances = (group.instances ?? []).filter((inst) => {
      // 내버⏎려 두라 표시 이음 — head「내버려」합성어 가지치기로 지우지 않는다.
      if (inst?.auxSoftWrapDisplay) return true;
      // 내버려 둘 — 앞절「내버려」가 합성어 활용형이어도 통째「내버려두다」가 등재돼 사전 안내를 받았으면 남긴다.
      if (auxiliaryDictEntryLemma(inst?.tip)) return true;
      const head = bonVerbHeadFromAuxInstance(inst, group.bonBojoItemId);
      if (!head) return true;
      if (isBonVerbHeadOnAllowList(head, '', allow)) return true;
      return !isSpaceRequiredVerbForm(head);
    });
    return { ...group, instances };
  });
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, analyze?: typeof analyzeLine, verbForms?: object, dataUrl?: string, pageTexts?: readonly { pageNum?: number, text?: string }[] }} [opts]
 */
/**
 * 합성어 등재로 칠하기 전에, 글자열이 그 보조용언인지 본다.
 * 분석이 없으면 등재 판정은 그대로 두고, 분석이 있으면 관문을 넘긴 것만 낸다.
 * @param {typeof analyzeLine} analyze
 * @param {string} matched
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
function passesAuxiliaryDictGate(analyze, matched, group, inst) {
  const lemma = auxiliaryLemmaFromGroup(group);
  const surfaces = [];
  if (inst?.auxSoftWrapDisplay && inst?.auxSoftWrapOrig) {
    surfaces.push(String(inst.auxSoftWrapOrig));
  }
  surfaces.push(String(matched ?? ''));
  for (const surface of surfaces) {
    if (!surface) continue;
    let analyzed = null;
    try {
      analyzed = analyze(surface);
    } catch {
      analyzed = null;
    }
    if (!analyzed) {
      if (isNounJosaRiskAuxLemma(lemma)) continue;
      return true;
    }
    if (isConfirmedAuxiliaryMorph(analyzed, lemma, surface) === true) {
      return true;
    }
  }
  return false;
}

export async function enrichAuxiliaryDictSolid(groups, opts = {}) {
  const list = groups ?? [];
  await ensureStdictVerbFormsLoaded(opts);
  /** @type {{ groupIndex: number, instIndex: number, lemma: string, kind: 'solid' | 'glued-solid' | 'registered' | 'plain', solid?: string, surface?: string, ok?: boolean }[]} */
  const jobs = [];
  /** @type {Set<string>} */
  const blocked = new Set();
  /** @type {{ groupIndex: number, instIndex: number, suggestedText: string }[]} */
  const pendingSplit = [];
  const analyze = opts.analyze ?? analyzeLine;
  const blockKey = (groupIndex, instIndex) => `${groupIndex}:${instIndex}`;
  const withoutBlocked = (groups) => {
    if (!blocked.size) return groups;
    return groups.map((group, groupIndex) => {
      if (group?.auxSplitLongCompound) return group;
      const instances = (group?.instances ?? []).filter(
        (_, instIndex) => !blocked.has(blockKey(groupIndex, instIndex)),
      );
      return { ...group, instances };
    });
  };

  list.forEach((group, groupIndex) => {
    if (group?.patternKind !== 'auxiliary-verb') return;
    if (group.auxSplitLongCompound) {
      (group.instances ?? []).forEach((inst, instIndex) => {
        pendingSplit.push({
          groupIndex,
          instIndex,
          suggestedText: String(inst?.suggestedText ?? ''),
        });
      });
      return;
    }
    const itemId = group.bonBojoItemId;
    const displayLabel = group.groupDisplayLabel || group.label;
    (group.instances ?? []).forEach((inst, instIndex) => {
      const matched = String(inst?.matchedText ?? '');
      if (!passesAuxiliaryDictGate(analyze, matched, group, inst)) {
        blocked.add(blockKey(groupIndex, instIndex));
        return;
      }
      if (/\s/.test(matched)) {
        const lemma = compoundLemma(matched, itemId, displayLabel);
        const solid = solidSurface(matched);
        if (!solid || solid === matched.trim()) return;
        jobs.push({
          groupIndex,
          instIndex,
          lemma: lemma || '',
          kind: 'solid',
          solid,
          surface: solid,
        });
        return;
      }
      const gluedSurface = bonBojoDictCompoundExceptForItemId(itemId)
        ? linebreakJoinedGluedSurface(matched, inst, opts.pageTexts)
        : softWrapNextHangulSuffix(matched, inst, opts.pageTexts);
      const surface = gluedSurface.replace(/[^\uAC00-\uD7A3]/g, '');
      const lemma = gluedCompoundLemma(gluedSurface, itemId, displayLabel);
      if (!lemma && !surface) return;
      jobs.push({
        groupIndex,
        instIndex,
        lemma: lemma || '',
        kind: 'glued-solid',
        surface,
      });
    });
  });

  if (pendingSplit.length && typeof opts.analyze !== 'function') {
    await fillMorphRemoteCache(
      pendingSplit.map((row) => splitHead(row.suggestedText)),
    ).catch(() => 0);
  }

  if (pendingSplit.length && !hasCompoundHyphenIndex()) {
    console.warn(
      '[auxiliaryDictSolid] 붙임표 인덱스 없음 — 긴 합성어 칸을 닫습니다',
    );
  }
  for (const row of pendingSplit) {
    const splitHeadSurface = splitHead(row.suggestedText);
    // head itself registered lemma (...da): connective false split
    if (shouldSilenceLongCompoundHostAsRegisteredLemma(splitHeadSurface)) {
      jobs.push({
        ...row,
        lemma: splitHeadSurface,
        kind: 'registered',
        surface: splitHeadSurface,
      });
      continue;
    }
    const citation = citationOfSplitRow(row, analyze);
    if (!citation || !citationHasCompoundHyphen(citation)) {
      jobs.push({ ...row, lemma: '', kind: 'plain' });
      continue;
    }
    const lemma = longCompoundSplitLemma(row.suggestedText);
    if (!lemma) continue;
    jobs.push({
      ...row,
      lemma,
      kind: 'registered',
      surface: lemma,
      displayAsSolid: true,
    });
  }

  if (!jobs.length) {
    lastRunStdictCalls = 0;
    return pruneCompoundHeadsFromGlueOptional(withoutBlocked(list));
  }

  for (const job of jobs) {
    if (job.kind === 'plain') continue;
    const resolved = resolveSpaceRequiredLemma(job.lemma, job.surface || '');
    if (resolved) {
      job.lemma = resolved;
      job.ok = true;
    }
  }
  lastRunStdictCalls = 0;

  const hasHit = jobs.some((job) => job.ok);
  const hasPlain = jobs.some((job) => job.kind === 'plain');
  const next =
    !hasHit && !hasPlain
      ? withoutBlocked(list)
      : list.flatMap((group, groupIndex) => {
    const plainIndexes = new Set(
      jobs
        .filter((job) => job.kind === 'plain' && job.groupIndex === groupIndex)
        .map((job) => job.instIndex),
    );
    const registeredHits = jobs.filter(
      (job) => job.groupIndex === groupIndex && job.kind !== 'plain' && job.ok,
    );
    if (!plainIndexes.size && !registeredHits.length) {
      const instances = (group.instances ?? []).filter(
        (_, instIndex) => !blocked.has(blockKey(groupIndex, instIndex)),
      );
      if (instances.length === (group.instances ?? []).length) return [group];
      return [{ ...group, instances }];
    }
    const instances = (group.instances ?? [])
      .map((inst, instIndex) => {
        if (blocked.has(blockKey(groupIndex, instIndex))) return null;
        if (plainIndexes.has(instIndex)) return null;
        const job = registeredHits.find((row) => row.instIndex === instIndex);
        if (!job) return inst;
        if (job.kind === 'registered') {
          if (job.displayAsSolid && job.lemma) {
            return {
              ...inst,
              auxDictSolid: true,
              tip: DICT_TIP(job.lemma),
            };
          }
          return null;
        }
        if (job.kind === 'glued-solid') {
          if (bonBojoDictCompoundExceptForItemId(group.bonBojoItemId)) {
            return null;
          }
          return {
            ...inst,
            auxDictSolid: true,
            tip: DICT_TIP(job.lemma),
          };
        }
        return {
          ...inst,
          suggestedText: job.solid,
          tip: DICT_TIP(job.lemma),
        };
      })
      .filter(Boolean);
    if (group.auxSplitLongCompound && instances.length === 0) return [];
    return [{ ...group, instances }];
  });
  const pruned = pruneCompoundHeadsFromGlueOptional(next);
  // 붙임 추가·사전 관문 뒤 원형 칸 — 캐시를 다시 데운 다음 attach.
  await warmAuxiliaryMorphCache(pruned, opts).catch(() => 0);
  return appendAuxiliaryVerbPairUnifyGroups(
    attachAuxiliaryVerbPairFields(pruned, opts),
  );
}
