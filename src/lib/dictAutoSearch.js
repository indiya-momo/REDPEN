/**
 * 맞춤법 규칙 탭 — 사전 자동 검색.
 * 띄어 쓴 어절 둘 이상을 붙인 키가 표준국어대사전 색인에 해당 품사로 있으면 붙인다.
 * 명사는 마지막이 아닌 조각이 색인에 없거나 관형사·수사면 건너뛴다.
 * 바로 앞이 공백·줄 시작·여는 괄호·여는 따옴표가 아니면 건너뛴다(하면 안 → 면 안, 다.전통 문화).
 * 여는 괄호·따옴표 뒤((전통 문화))는 어절 시작으로 본다.
 * 바로 앞이 숫자여도 건너뛴다.
 * 조각이 정확히 두 개이고 둘 다 한 글자면 건너뛴다(줄 때, 방 안).
 * 세 조각(발 행 일)과 2+1(마음 속)은 남긴다. 시트 A1(봄 날)은 자동 검색 밖.
 * 예외는 listedNounJoinExcept.js, 편집자 검토
 * 「띄어쓰기로 뜻이 달라지는 경우」의 띄어 쓴 줄기, 뜻풀이 「→」키 목록.
 * 색인이 없으면 내지 않는다.
 * ruleEngine 핫패스에 넣지 않는다. 켠 항목만, 시트 결과 뒤에 붙인다.
 */

import { UNITS as DIGIT_UNITS } from './digitUnitSpacing.js';
import { dictAutoSearchSkipSpacedSurfaces } from './cautionRules.js';
import { LISTED_NOUN_JOIN_EXCEPT } from './listedNounJoinExcept.js';
import { formatVariantPairsLabel } from './spellingFindReplaces.js';
import { collectSheetLoanwordRanges, charRangesOverlap } from './spacingFolderCheck.js';
import { isStdictArrowRedirectKey } from './stdictArrowKeys.js';
import {
  isStdictCommonNoun,
  isStdictPronoun,
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const DICT_AUTO_SEARCH_NOUN_ID = 'dict-auto-search-noun';
export const DICT_AUTO_SEARCH_PRONOUN_ID = 'dict-auto-search-pronoun';

export const DICT_AUTO_SEARCH_NOUN_LABEL = '사전 자동 검색(명사)';
export const DICT_AUTO_SEARCH_PRONOUN_LABEL = '사전 자동 검색(대명사)';

export const DICT_AUTO_NOUN_DIVIDER = '표준국어대사전 등재(명사)';
export const DICT_AUTO_PRONOUN_DIVIDER = '표준국어대사전 등재(대명사)';

const NOUN_TIP =
  '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 명사는 붙여 씀';
const PRONOUN_TIP =
  '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 대명사는 붙여 씀';

/** @type {import('./ruleTypes.js').Rule} */
export const DICT_AUTO_SEARCH_NOUN_RULE = {
  ruleId: DICT_AUTO_SEARCH_NOUN_ID,
  find: DICT_AUTO_SEARCH_NOUN_ID,
  replace: '',
  displayLabel: DICT_AUTO_SEARCH_NOUN_LABEL,
  dividerGroup: 'A1',
  dividerLabel: DICT_AUTO_NOUN_DIVIDER,
  enabled: false,
  builtIn: true,
  visible: true,
  countsInQuota: true,
  tip: NOUN_TIP,
};

/** @type {import('./ruleTypes.js').Rule} */
export const DICT_AUTO_SEARCH_PRONOUN_RULE = {
  ruleId: DICT_AUTO_SEARCH_PRONOUN_ID,
  find: DICT_AUTO_SEARCH_PRONOUN_ID,
  replace: '',
  displayLabel: DICT_AUTO_SEARCH_PRONOUN_LABEL,
  dividerGroup: 'A2',
  dividerLabel: DICT_AUTO_PRONOUN_DIVIDER,
  enabled: false,
  builtIn: true,
  visible: true,
  countsInQuota: true,
  tip: PRONOUN_TIP,
};

/** 기준 목록·활성 수·마이페이지 표시에 넣는 두 항목. 정규식 엔진 규칙이 아니라 검사 뒤에 붙는다. */
export const DICT_AUTO_SEARCH_RULES = [DICT_AUTO_SEARCH_NOUN_RULE, DICT_AUTO_SEARCH_PRONOUN_RULE];

/** @param {Record<string, boolean> | null | undefined} builtInEnabled */
export function isAnyDictAutoSearchEnabled(builtInEnabled) {
  return DICT_AUTO_SEARCH_RULES.some((rule) => builtInEnabled?.[rule.ruleId] === true);
}

const HANGUL_RUN = /[\uAC00-\uD7A3]+/g;
const HORIZONTAL_GAP = /^[ \t\u00A0\u3000]+$/;
const ASCII_DIGIT = /[0-9]/;
/** digitUnitSpacing의 단위 명사. 개수·시각·화폐처럼 세는 말. */
const UNIT_COUNTERS = new Set(DIGIT_UNITS);
const MEANING_CHANGE_SPACED = dictAutoSearchSkipSpacedSurfaces();
const DETERMINER_NUMERAL_POS = /관형사|수사/;

/**
 * 세는 「수」가 조각이거나, 단위 명사끼리 맞닿으면 붙이지 않는다.
 * 한쪽만 단위인 구분·발행일은 남긴다.
 * @param {string[]} tokens
 */
function numberJoinBlocked(tokens) {
  if (tokens.some((token) => token === '수')) return true;
  for (let i = 1; i < tokens.length; i += 1) {
    if (UNIT_COUNTERS.has(tokens[i - 1]) && UNIT_COUNTERS.has(tokens[i])) {
      return true;
    }
  }
  return false;
}

/**
 * 바로 앞이 숫자면 건너뛴다. 단위 글자(만·억)에 한정하지 않는다.
 * @param {string} text
 * @param {number} index
 */
function digitImmediatelyBefore(text, index) {
  if (index <= 0) return false;
  return ASCII_DIGIT.test(text[index - 1]);
}

/** 여는 괄호·여는 따옴표. 이 뒤의 말은 어절의 시작이다. */
const OPENING_MARK = /[([{「『“‘〈《]/;

/**
 * 찾은 자리 바로 앞이 공백·줄 시작·여는 괄호·여는 따옴표가 아니면 앞이 잘린 조각이다.
 * (하면 안 → 면 안, 다.전통 문화 → 건너뜀. (전통 문화) → 어절 시작으로 본다.)
 * @param {string} text
 * @param {number} index
 */
function notAtEojeolStart(text, index) {
  if (index <= 0) return false;
  const prev = text[index - 1];
  if (/\s/.test(prev)) return false;
  return !OPENING_MARK.test(prev);
}

/**
 * 한 글자+한 글자만. 세 조각 발 행 일은 남긴다.
 * @param {string[]} tokens
 */
function isTwoSingletonHangulTokens(tokens) {
  return tokens.length === 2 && tokens.every((token) => token.length === 1);
}

/**
 * 명사만. 마지막이 아닌 조각이 색인에 없거나 관형사·수사면 건너뛴다.
 * 대명사는 한 글자+한 글자(그 편)를 여기 두지 않는다. 시트 A1이 잡는다.
 * @param {string[]} tokens
 */
function nonLastPiecesBlockNounJoin(tokens) {
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const hits = lookupStdictPosHits(tokens[i]);
    if (hits.length === 0) return true;
    if (hits.some((hit) => DETERMINER_NUMERAL_POS.test(String(hit?.pos ?? '')))) {
      return true;
    }
  }
  return false;
}

/**
 * @param {import('./ruleTypes.js').Rule[]} rules
 */
export function insertDictAutoSearchRules(rules) {
  /** @type {import('./ruleTypes.js').Rule[]} */
  const out = [];
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i];
    out.push(rule);
    const group = String(rule.dividerGroup ?? '').trim();
    const next = String(rules[i + 1]?.dividerGroup ?? '').trim();
    if (group === 'A1' && next !== 'A1') out.push(DICT_AUTO_SEARCH_NOUN_RULE);
    if (group === 'A2' && next !== 'A2') out.push(DICT_AUTO_SEARCH_PRONOUN_RULE);
  }
  return out;
}

/**
 * @param {Record<string, boolean>} map
 * @param {Record<string, boolean> | null | undefined} saved
 */
export function applyDictAutoSearchEnabled(map, saved) {
  const next = { ...map };
  for (const id of [DICT_AUTO_SEARCH_NOUN_ID, DICT_AUTO_SEARCH_PRONOUN_ID]) {
    next[id] = saved?.[id] === true;
  }
  return next;
}

/**
 * @param {{ spellingRuleId?: string } | null | undefined} group
 */
export function isDictAutoSearchGroup(group) {
  const id = String(group?.spellingRuleId ?? '');
  return id === DICT_AUTO_SEARCH_NOUN_ID || id === DICT_AUTO_SEARCH_PRONOUN_ID;
}

/**
 * @param {string} text
 * @returns {{ text: string, index: number, end: number }[][]}
 */
function spacedSequences(text) {
  /** @type {{ text: string, index: number, end: number }[]} */
  const tokens = [];
  HANGUL_RUN.lastIndex = 0;
  let match;
  while ((match = HANGUL_RUN.exec(text)) !== null) {
    tokens.push({
      text: match[0].normalize('NFC'),
      index: match.index,
      end: match.index + match[0].length,
    });
  }
  /** @type {{ text: string, index: number, end: number }[][]} */
  const sequences = [];
  /** @type {{ text: string, index: number, end: number }[]} */
  let current = [];
  for (const token of tokens) {
    if (current.length === 0) {
      current = [token];
      continue;
    }
    const prev = current[current.length - 1];
    const between = text.slice(prev.end, token.index);
    if (HORIZONTAL_GAP.test(between)) {
      current.push(token);
      continue;
    }
    if (current.length >= 2) sequences.push(current);
    current = [token];
  }
  if (current.length >= 2) sequences.push(current);
  return sequences;
}

/**
 * @param {'noun' | 'pronoun'} kind
 * @param {string} joined
 */
function posMatches(kind, joined) {
  if (kind === 'pronoun') return isStdictPronoun(joined);
  return isStdictCommonNoun(joined);
}

/**
 * @param {string} text
 * @param {'noun' | 'pronoun'} kind
 * @returns {{ index: number, matchedText: string, suggestedText: string }[]}
 */
export function findDictAutoSearchHits(text, kind) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  for (const sequence of spacedSequences(text)) {
    let i = 0;
    while (i < sequence.length - 1) {
      let taken = 0;
      for (let len = sequence.length - i; len >= 2; len -= 1) {
        const slice = sequence.slice(i, i + len);
        const surface = slice.map((token) => token.text).join(' ');
        if (LISTED_NOUN_JOIN_EXCEPT.has(surface)) continue;
        if (MEANING_CHANGE_SPACED.has(surface)) continue;
        if (numberJoinBlocked(slice.map((token) => token.text))) continue;
        if (digitImmediatelyBefore(text, slice[0].index)) continue;
        if (notAtEojeolStart(text, slice[0].index)) continue;
        const tokenTexts = slice.map((token) => token.text);
        if (isTwoSingletonHangulTokens(tokenTexts)) continue;
        if (kind === 'noun' && nonLastPiecesBlockNounJoin(tokenTexts)) continue;
        const joined = tokenTexts.join('');
        if (isStdictArrowRedirectKey(joined)) continue;
        if (!posMatches(kind, joined)) continue;
        const start = slice[0].index;
        const end = slice[slice.length - 1].end;
        hits.push({
          index: start,
          matchedText: text.slice(start, end),
          suggestedText: joined,
        });
        taken = len;
        break;
      }
      i += taken || 1;
    }
  }
  return hits;
}

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {import('./ruleEngine.js').GroupedResult[]} sheetGroups
 * @param {{ noun?: boolean, pronoun?: boolean }} enabled
 */
export function buildDictAutoSearchGroups(pages, sheetGroups, enabled) {
  if (stdictPosIndexBareKeyCount() === 0) return [];
  const ranges = collectSheetLoanwordRanges(sheetGroups);
  /** @type {{ id: string, label: string, dividerGroup: string, dividerLabel: string, tip: string, kind: 'noun' | 'pronoun' }[]} */
  const specs = [];
  if (enabled?.noun) {
    specs.push({
      id: DICT_AUTO_SEARCH_NOUN_ID,
      label: DICT_AUTO_SEARCH_NOUN_LABEL,
      dividerGroup: 'A1',
      dividerLabel: DICT_AUTO_NOUN_DIVIDER,
      tip: NOUN_TIP,
      kind: 'noun',
    });
  }
  if (enabled?.pronoun) {
    specs.push({
      id: DICT_AUTO_SEARCH_PRONOUN_ID,
      label: DICT_AUTO_SEARCH_PRONOUN_LABEL,
      dividerGroup: 'A2',
      dividerLabel: DICT_AUTO_PRONOUN_DIVIDER,
      tip: PRONOUN_TIP,
      kind: 'pronoun',
    });
  }
  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const groups = [];
  for (const spec of specs) {
    // 시트 규칙과 같이 find·replace가 같은 것만 한 카드. 키는 ruleEngine의 find\0replace.
    /** @type {Map<string, object[]>} */
    const byPair = new Map();
    for (const page of pages ?? []) {
      const text = String(page?.text ?? '');
      const pageNum = Number(page?.pageNum);
      if (!text || !Number.isFinite(pageNum)) continue;
      for (const hit of findDictAutoSearchHits(text, spec.kind)) {
        const start = hit.index;
        const end = start + hit.matchedText.length;
        const blocked = ranges.some(
          (range) =>
            range.pageNum === pageNum &&
            charRangesOverlap(start, end, range.start, range.end),
        );
        if (blocked) continue;
        const surface = hit.matchedText.replace(/[ \t\u00A0\u3000]+/g, ' ').trim();
        const pairKey = `${surface}\0${hit.suggestedText}`;
        const instance = {
          find: surface,
          replace: hit.suggestedText,
          matchedText: hit.matchedText,
          suggestedText: hit.suggestedText,
          pageNum,
          index: start,
          pairFind: surface,
          pairReplace: hit.suggestedText,
        };
        const list = byPair.get(pairKey);
        if (list) list.push(instance);
        else byPair.set(pairKey, [instance]);
      }
    }
    for (const instances of byPair.values()) {
      const first = instances[0];
      groups.push({
        find: first.find,
        replace: first.replace,
        label: formatVariantPairsLabel(instances),
        category: 'spelling',
        spellingRuleId: spec.id,
        dividerGroup: spec.dividerGroup,
        dividerLabel: spec.dividerLabel,
        tip: spec.tip,
        dictAutoSearch: true,
        instances,
      });
    }
  }
  return groups;
}
