/**
 * 맞춤법 규칙 탭 — 사전 자동 검색.
 * 띄어 쓴 어절 둘 이상을 붙인 키가 표준국어대사전 색인에 해당 품사로 있으면 붙인다.
 * 명사만: 조각이 정확히 두 개이고 둘 다 한 글자면 맞춤법 붙여 쓰기에서는 뺀다.
 * 편집자 검토(뜻 갈림) 카드는 문 하나다. 붙인 꼴이 명사 등재이고, 앞 조각이 관형사·수사로
 * 색인에 있거나(한 걸음), 1·2번에 걸려 버리던 후보(한 글자+한 글자, 앞 조각 색인 없음)면
 * 후보가 된다. 후보는 앞 조각을 Kiwi로 보고, MM·NR이거나 용언+ETM이면 카드로 남긴다.
 * 이 항목은 기본 켜짐. 폴더는 「띄어쓰기로 뜻이 달라지는 경우(명사)」 하나다.
 * 수 관형사·수사 앞 조각과, 관형형 뒤 의존 명사·때 명사(후·때·전·뒤·동안·다음)는 내지 않는다.
 * 붙임이든 가르기(뜻 갈림)든, 문장 전체 분석에서 해당 구간이 명사(NNG·NNP)+명사일 때만 카드를 낸다.
 * 그다음·그동안·저번·요번은 뜻 갈림이 아니라 명사 붙여 쓰기 후보로만 보낸다. 구간이 명사+명사가 아니면 내지 않는다.
 * 앞 조각이 색인에 없고 뜻 갈림에도 안 맞으면 건너뛴다. 바로 앞이 숫자여도 건너뛴다.
 * 바로 앞이 공백·줄 시작·여는 괄호·여는 따옴표가 아니면 건너뛴다(하면 안 → 면 안, 다.전통 문화).
 * 여는 괄호·따옴표 뒤((전통 문화))는 어절 시작으로 본다.
 * 붙여 쓰기 후보만, 마지막 조각이 명사이고 조각 끝에서 끝날 때 제안한다(Kiwi, 없으면 바른).
 * 뜻 갈림 검토에도 마지막 조각 형태소 조건을 건다. 분석이 없으면 지금처럼 버린다.
 * 마지막 조각이 줄 끝이면 다음 줄 첫 조각을 붙여 다시 보고, 한 말로 이어지면 내지 않는다.
 * 대명사(그 편) 맞춤법 분기는 이 분기를 쓰지 않는다.
 * 붙여 쓰기(명사·대명사)는 조각이나 붙인 꼴이 조사·수사 동음이면 내지 않는다(이 네).
 * 뜻 갈림은 관형사·수사 앞 조각을 그대로 둔다.
 * 예외는 listedNounJoinExcept.js, 시트 「띄어쓰기로 뜻이 달라지는 경우」 띄어 쓴 줄기,
 * 뜻풀이 「→」키 목록. 색인이 없으면 내지 않는다.
 * ruleEngine 핫패스에 넣지 않는다. 켠 항목만, 시트 결과 뒤에 붙인다.
 */

import { UNITS as DIGIT_UNITS } from './digitUnitSpacing.js';
import {
  MEANING_SPLIT_TOGGLE_ID,
  MEANING_SPLIT_TOGGLE_LABEL,
  dictAutoSearchSkipSpacedSurfaces,
} from './cautionRules.js';
import { LISTED_NOUN_JOIN_EXCEPT } from './listedNounJoinExcept.js';
import { formatVariantPairsLabel } from './spellingFindReplaces.js';
import { collectSheetLoanwordRanges, charRangesOverlap } from './spacingFolderCheck.js';
import { isStdictArrowRedirectKey } from './stdictArrowKeys.js';
import { sentenceBounds } from './nounNounSpan.js';
import { UNIFY_TRAILING_JOSA } from './unifyHangulBasics.js';
import {
  dictAutoSearchMorphWindow,
  isMeaningSplitNoise,
  judgeFrontPieceMeaningSplit,
  judgeNounJoinByMorph,
  spanIsNounNounReading,
  lastPieceBlockedByNonHangulNextLine,
  lastPieceIsJaSleepVerb,
} from './dictAutoSearchMorph.js';
import {
  isStdictCommonNoun,
  isStdictPronoun,
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const DICT_AUTO_SEARCH_NOUN_ID = 'dict-auto-search-noun';
export const DICT_AUTO_SEARCH_PRONOUN_ID = 'dict-auto-search-pronoun';
export const DICT_AUTO_SEARCH_SPLIT_ID = MEANING_SPLIT_TOGGLE_ID;

export const DICT_AUTO_SEARCH_NOUN_LABEL = '사전 자동 검색(명사)';
export const DICT_AUTO_SEARCH_PRONOUN_LABEL = '사전 자동 검색(대명사)';
export const DICT_AUTO_SEARCH_SPLIT_LABEL = MEANING_SPLIT_TOGGLE_LABEL;

export const DICT_AUTO_NOUN_DIVIDER = '표준국어대사전 등재(명사)';
export const DICT_AUTO_PRONOUN_DIVIDER = '표준국어대사전 등재(대명사)';

const NOUN_TIP =
  '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 명사는 붙여 씀';
const PRONOUN_TIP =
  '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 대명사는 붙여 씀';
/** 편집자 검토 카드는 이 문 하나로 나온다(dest 'split'). 폴더도 하나다. */
const MEANING_SPLIT_GROUP = 'noun-noun';
const MEANING_SPLIT_TIP = '뜻에 따라 붙이거나 띄우세요';
const MEANING_SPLIT_FOLDER = '띄어쓰기로 뜻이 달라지는 경우(명사)';

/** @type {import('./ruleTypes.js').Rule} */
export const DICT_AUTO_SEARCH_NOUN_RULE = {
  ruleId: DICT_AUTO_SEARCH_NOUN_ID,
  find: DICT_AUTO_SEARCH_NOUN_ID,
  replace: '',
  displayLabel: DICT_AUTO_SEARCH_NOUN_LABEL,
  dividerGroup: 'A1',
  dividerLabel: DICT_AUTO_NOUN_DIVIDER,
  enabled: true,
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
  enabled: true,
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
const JOSA_NUMERAL_POS = /조사|수사/;

/**
 * 붙여 쓰기에서 뺀다. 마지막이 아닌 조각이나 붙인 꼴이 조사·수사 동음이면 참.
 * 마지막 조각까지 보면 발행일(일=수사)처럼 한 단어가 빠진다.
 * @param {string[]} tokens
 */
function hasJosaOrNumeralHomonym(tokens) {
  const keys = [...tokens.slice(0, -1), tokens.join('')];
  return keys.some((key) =>
    lookupStdictPosHits(key).some((hit) => JOSA_NUMERAL_POS.test(String(hit?.pos ?? ''))),
  );
}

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
 * 명사만. 조각이 둘이고 둘 다 한 글자면 자동 검색에서 뺀다.
 * 대명사는 한 글자+한 글자(그 편)를 여기 두지 않는다. 시트 A1이 잡는다.
 * @param {string[]} tokens
 */
function isTwoSingleHangulTokens(tokens) {
  return tokens.length === 2 && tokens.every((token) => token.length === 1);
}

/**
 * 명사만. 마지막이 아닌 조각이 색인에 없으면 missing, 관형사·수사면 det-num.
 * 대명사는 「그 편」처럼 관형사+체언이 등재 대명사인 경우가 대상이라 여기 두지 않는다.
 * @param {string[]} tokens
 * @returns {'ok' | 'missing' | 'det-num'}
 */
function nonLastNounPieceKind(tokens) {
  let detNum = false;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const hits = lookupStdictPosHits(tokens[i]);
    if (hits.length === 0) return 'missing';
    if (hits.some((hit) => DETERMINER_NUMERAL_POS.test(String(hit?.pos ?? '')))) {
      detNum = true;
    }
  }
  return detNum ? 'det-num' : 'ok';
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
    if (group === 'A1' && next !== 'A1') {
      out.push(DICT_AUTO_SEARCH_NOUN_RULE);
    }
    if (group === 'A2' && next !== 'A2') out.push(DICT_AUTO_SEARCH_PRONOUN_RULE);
  }
  return out;
}

/**
 * 명사·대명사 칸은 키가 없으면 기본 켬. 저장된 false는 유지한다.
 * @param {Record<string, boolean>} map
 * @param {Record<string, boolean> | null | undefined} saved
 */
export function applyDictAutoSearchEnabled(map, saved) {
  const next = { ...map };
  const src =
    saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : next;
  for (const id of [DICT_AUTO_SEARCH_NOUN_ID, DICT_AUTO_SEARCH_PRONOUN_ID]) {
    if (Object.prototype.hasOwnProperty.call(src, id)) {
      next[id] = src[id] === true;
    } else {
      next[id] = true;
    }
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
 * @param {{ text: string, index: number, end: number }[]} slice
 * @param {'spelling' | 'split'} dest
 */
function makeHit(text, slice, dest) {
  const start = slice[0].index;
  const end = slice[slice.length - 1].end;
  const last = slice[slice.length - 1];
  return {
    index: start,
    matchedText: text.slice(start, end),
    suggestedText: slice.map((token) => token.text).join(''),
    dest,
    firstPieceStart: slice[0].index,
    firstPieceEnd: slice[0].end,
    lastPieceStart: last.index,
    lastPieceEnd: last.end,
  };
}

/**
 * 굽은 따옴표 안 은유(‘흰색 금’)만 붙여 쓰기 후보에서 뺀다.
 * 「」·“” 인용 안 등재 명사는 그대로 잡는다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 */
function isInsideSingleQuoteMarks(text, start, end) {
  const left = text.slice(Math.max(0, start - 1), start);
  const right = text.slice(end, end + 1);
  return left === '‘' && right === '’';
}

/**
 * 띄어 써도 다른 뜻이 없는 명사. 뜻 갈림으로 보내지 않고 명사 붙여 쓰기 카드로 보낸다.
 * 이·그·저·첫 판정은 그대로 두고, 이 붙인 말만 뺀다.
 * 요는 조사 동음이라, 이 목록에 있으면 조사·수사 동음 거르기도 건너뛴다.
 */
const NOT_MEANING_SPLIT_JOINED = new Set(['그다음', '그동안', '저번', '요번']);

/**
 * NOT_MEANING_SPLIT_JOINED를 앞 조각(그·저·요)과 뒤 명사로 나눈 것.
 * 일반 경로는 한글 덩어리를 통째로 보므로 「그 다음에는」(뒤 조각에 조사)이나
 * 줄 끝에서 갈린 「그 \n다음에」를 놓친다. 이 네 말만 따로 찾는다.
 */
const FORCED_JOIN_SPLITS = Object.freeze([
  Object.freeze({ front: '그', tail: '다음' }),
  Object.freeze({ front: '그', tail: '동안' }),
  Object.freeze({ front: '저', tail: '번' }),
  Object.freeze({ front: '요', tail: '번' }),
]);

/** 뒤 명사 뒤에 붙어도 되는 조사(없어도 된다). */
const FORCED_JOIN_JOSA = new Set([
  ...UNIFY_TRAILING_JOSA,
  '에는',
  '에야',
  '에만',
  '엔',
  '에서야',
]);

/**
 * 「그 다음에는」「그 \n다음」처럼 띄어 쓴 그다음·그동안·저번·요번.
 * 앞 조각과 뒤 명사 사이에 공백이 있어야 한다(줄 끝 공백 뒤 줄바꿈 포함). 뒤 명사 뒤에는 조사만 온다.
 * 지적 구간은 앞 조각부터 뒤 명사 끝까지다(조사 빼고).
 * @param {string} text
 */
function findForcedNounJoinHits(text) {
  /** @type {ReturnType<typeof makeHit>[]} */
  const hits = [];
  HANGUL_RUN.lastIndex = 0;
  /** @type {{ text: string, index: number, end: number }[]} */
  const runs = [];
  let match;
  while ((match = HANGUL_RUN.exec(text)) !== null) {
    runs.push({ text: match[0].normalize('NFC'), index: match.index, end: match.index + match[0].length });
  }
  for (let i = 0; i < runs.length - 1; i += 1) {
    const front = runs[i];
    const next = runs[i + 1];
    const between = text.slice(front.end, next.index);
    // 줄 끝 공백 없이 줄이 바뀐 「그\n동안」은 한 말이 줄에서 갈린 것이라 세지 않는다.
    if (!/^\s+$/.test(between) || !/[ \t\u00A0\u3000]/.test(between)) continue;
    if (between.split('\n').length > 2) continue;
    if (digitImmediatelyBefore(text, front.index)) continue;
    if (notAtEojeolStart(text, front.index)) continue;
    for (const pair of FORCED_JOIN_SPLITS) {
      if (front.text !== pair.front) continue;
      if (!next.text.startsWith(pair.tail)) continue;
      const rest = next.text.slice(pair.tail.length);
      if (rest && !FORCED_JOIN_JOSA.has(rest)) continue;
      const tailEnd = next.index + pair.tail.length;
      hits.push({
        index: front.index,
        matchedText: text.slice(front.index, tailEnd),
        suggestedText: `${pair.front}${pair.tail}`,
        dest: /** @type {'spelling'} */ ('spelling'),
        forcedJoin: true,
        firstPieceStart: front.index,
        firstPieceEnd: front.end,
        lastPieceStart: next.index,
        lastPieceEnd: tailEnd,
      });
      break;
    }
  }
  return hits;
}

/**
 * 1·2번에 걸려 맞춤법으로는 버리는 후보. 붙인 꼴이 명사 등재일 때만 뜻 갈림 후보로 남긴다.
 * 맞춤법 탐지 칸을 소비하지 않는다.
 * @param {ReturnType<typeof makeHit>[]} hits
 * @param {string} text
 * @param {{ text: string, index: number, end: number }[]} slice
 * @param {string[]} tokenTexts
 */
function tryPushMeaningSplit(hits, text, slice, tokenTexts) {
  const joined = tokenTexts.join('');
  if (isStdictArrowRedirectKey(joined)) return;
  if (!isStdictCommonNoun(joined)) return;
  hits.push(makeHit(text, slice, 'split'));
}

/**
 * @param {string} text
 * @param {'noun' | 'pronoun'} kind
 * @returns {{ index: number, matchedText: string, suggestedText: string, dest: 'spelling' | 'split', firstPieceStart: number, firstPieceEnd: number, lastPieceStart: number, lastPieceEnd: number }[]}
 */
export function findDictAutoSearchHits(text, kind) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  /** @type {ReturnType<typeof makeHit>[]} */
  const hits = [];
  for (const sequence of spacedSequences(text)) {
    let i = 0;
    while (i < sequence.length - 1) {
      let taken = 0;
      for (let len = sequence.length - i; len >= 2; len -= 1) {
        const slice = sequence.slice(i, i + len);
        const tokenTexts = slice.map((token) => token.text);
        const surface = tokenTexts.join(' ');
        if (LISTED_NOUN_JOIN_EXCEPT.has(surface)) continue;
        if (MEANING_CHANGE_SPACED.has(surface)) continue;
        if (numberJoinBlocked(tokenTexts)) continue;
        if (digitImmediatelyBefore(text, slice[0].index)) continue;
        if (notAtEojeolStart(text, slice[0].index)) continue;
        if (
          isInsideSingleQuoteMarks(
            text,
            slice[0].index,
            slice[slice.length - 1].end,
          )
        ) {
          continue;
        }
        const forceNounJoin = kind === 'noun' && NOT_MEANING_SPLIT_JOINED.has(tokenTexts.join(''));
        if (kind === 'noun' && isTwoSingleHangulTokens(tokenTexts) && !forceNounJoin) {
          tryPushMeaningSplit(hits, text, slice, tokenTexts);
          continue;
        }
        /** @type {'spelling' | 'split'} */
        let dest = 'spelling';
        if (kind === 'noun' && !forceNounJoin) {
          const piece = nonLastNounPieceKind(tokenTexts);
          if (piece === 'missing') {
            tryPushMeaningSplit(hits, text, slice, tokenTexts);
            continue;
          }
          if (piece === 'det-num') dest = 'split';
        }
        if (dest === 'spelling' && !forceNounJoin && hasJosaOrNumeralHomonym(tokenTexts)) continue;
        const joined = tokenTexts.join('');
        if (isStdictArrowRedirectKey(joined)) continue;
        if (!posMatches(kind, joined)) continue;
        hits.push(
          forceNounJoin
            ? { ...makeHit(text, slice, dest), forcedJoin: true }
            : makeHit(text, slice, dest),
        );
        taken = len;
        break;
      }
      i += taken || 1;
    }
  }
  if (kind === 'noun') {
    const taken = new Set(hits.map((hit) => hit.index));
    for (const hit of findForcedNounJoinHits(text)) {
      if (!taken.has(hit.index)) hits.push(hit);
    }
    hits.sort((a, b) => a.index - b.index);
  }
  return hits;
}

/**
 * 형태소가 필요한 문맥 창만 모은다. 관형사·수사 검토·대명사는 넣지 않는다.
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {import('./ruleEngine.js').GroupedResult[]} sheetGroups
 * @param {{ spelling?: boolean, split?: boolean }} [opts]
 * @returns {string[]}
 */
export function collectDictAutoSearchNounWindows(pages, sheetGroups, opts = {}) {
  if (stdictPosIndexBareKeyCount() === 0) return [];
  const wantSpelling = opts.spelling !== false;
  const wantSplit = opts.split === true;
  const ranges = collectSheetLoanwordRanges(sheetGroups);
  /** @type {Set<string>} */
  const windows = new Set();
  for (const page of pages ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text) continue;
    for (const found of findDictAutoSearchHits(text, 'noun')) {
      if (found.dest === 'spelling' && !wantSpelling) continue;
      if (found.dest === 'split' && !wantSplit) continue;
      const start = found.index;
      const end = start + found.matchedText.length;
      if (
        Number.isFinite(pageNum) &&
        ranges.some(
          (range) =>
            range.pageNum === pageNum &&
            charRangesOverlap(start, end, range.start, range.end),
        )
      ) {
        continue;
      }
      const ctx = dictAutoSearchMorphWindow(text, start, end, found.lastPieceEnd);
      if (ctx.window) windows.add(ctx.window);
    }
  }
  return [...windows];
}

/**
 * @param {import('./pdfService.js').PageData[]} pages
 * @param {import('./ruleEngine.js').GroupedResult[]} sheetGroups
 * @param {{ noun?: boolean, pronoun?: boolean, meaningSplit?: boolean }} enabled
 * @param {{ analyze?: (window: string) => { tokens?: { str?: string, tag?: string }[] } | null }} [opts]
 */
export function buildDictAutoSearchGroups(pages, sheetGroups, enabled, opts = {}) {
  if (stdictPosIndexBareKeyCount() === 0) return [];
  const ranges = collectSheetLoanwordRanges(sheetGroups);
  /** @type {{ id: string, dividerGroup: string, dividerLabel: string, tip: string, kind: 'noun' | 'pronoun' | 'split' }[]} */
  const specs = [];
  if (enabled?.noun) {
    specs.push({
      id: DICT_AUTO_SEARCH_NOUN_ID,
      dividerGroup: 'A1',
      dividerLabel: DICT_AUTO_NOUN_DIVIDER,
      tip: NOUN_TIP,
      kind: 'noun',
    });
  }
  if (enabled?.meaningSplit) {
    specs.push({
      id: DICT_AUTO_SEARCH_SPLIT_ID,
      dividerGroup: MEANING_SPLIT_GROUP,
      dividerLabel: MEANING_SPLIT_FOLDER,
      tip: MEANING_SPLIT_TIP,
      kind: 'split',
    });
  }
  if (enabled?.pronoun) {
    specs.push({
      id: DICT_AUTO_SEARCH_PRONOUN_ID,
      dividerGroup: 'A2',
      dividerLabel: DICT_AUTO_PRONOUN_DIVIDER,
      tip: PRONOUN_TIP,
      kind: 'pronoun',
    });
  }
  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const groups = [];
  for (const spec of specs) {
    /** @type {Map<string, object[]>} */
    const byPair = new Map();
    const findKind = spec.kind === 'split' ? 'noun' : spec.kind;
    for (const page of pages ?? []) {
      const text = String(page?.text ?? '');
      const pageNum = Number(page?.pageNum);
      if (!text || !Number.isFinite(pageNum)) continue;
      for (const found of findDictAutoSearchHits(text, findKind)) {
        if (spec.kind === 'split' && found.dest !== 'split') continue;
        if (spec.kind === 'noun' && found.dest === 'split') continue;
        const start = found.index;
        const end = start + found.matchedText.length;
        const blocked = ranges.some(
          (range) =>
            range.pageNum === pageNum &&
            charRangesOverlap(start, end, range.start, range.end),
        );
        if (blocked) continue;
        const hit = { ...found, dest: found.dest ?? 'spelling' };
        if (lastPieceBlockedByNonHangulNextLine(text, hit.lastPieceEnd)) continue;
        if (
          lastPieceIsJaSleepVerb(text, hit.lastPieceStart, hit.lastPieceEnd)
        ) {
          continue;
        }
        if (spec.kind === 'noun' && hit.dest === 'spelling') {
          const ctx = dictAutoSearchMorphWindow(text, start, end, hit.lastPieceEnd);
          const windowFrom = start - ctx.relStart;
          const analyzed = opts.analyze ? opts.analyze(ctx.window) : null;
          if (
            judgeNounJoinByMorph(
              ctx.window,
              hit.lastPieceStart - windowFrom,
              hit.lastPieceEnd - windowFrom,
              analyzed,
            ) !== 'join'
          ) {
            continue;
          }
        }
        if (spec.kind === 'split') {
          const ctx = dictAutoSearchMorphWindow(text, start, end, hit.lastPieceEnd);
          const windowFrom = start - ctx.relStart;
          const analyzed = opts.analyze ? opts.analyze(ctx.window) : null;
          const frontStart = hit.firstPieceStart - windowFrom;
          const frontEnd = hit.firstPieceEnd - windowFrom;
          const lastStart = hit.lastPieceStart - windowFrom;
          const lastEnd = hit.lastPieceEnd - windowFrom;
          if (
            judgeFrontPieceMeaningSplit(ctx.window, frontStart, frontEnd, analyzed) !== 'join' ||
            judgeNounJoinByMorph(ctx.window, lastStart, lastEnd, analyzed) !== 'join' ||
            isMeaningSplitNoise(ctx.window, frontStart, frontEnd, lastStart, lastEnd, analyzed)
          ) {
            continue;
          }
        }
        // 그다음·그동안·저번·요번: Kiwi는 앞 「그·저·요」를 늘 관형사(MM)로 보므로
        // 명사+명사 읽기를 요구하면 띄운 꼴이 하나도 안 나온다. 뒤 명사 판정(위)만 본다.
        if (
          !hit.forcedJoin &&
          ((spec.kind === 'noun' && hit.dest === 'spelling') ||
            spec.kind === 'split')
        ) {
          const bounds = sentenceBounds(text, start, end);
          const sentence = text.slice(bounds.from, bounds.to);
          const analyzed = opts.analyze ? opts.analyze(sentence) : null;
          if (
            !spanIsNounNounReading(
              sentence,
              start - bounds.from,
              end - bounds.from,
              analyzed,
            )
          ) {
            continue;
          }
        }
        const surface = hit.matchedText.replace(/\s+/g, ' ').trim();
        const pairKey = `${hit.dest}\0${surface}\0${hit.suggestedText}`;
        const instance = hit.dest === 'split'
          ? {
              dest: 'caution',
              find: surface,
              replace: '(검토)',
              matchedText: hit.matchedText,
              suggestedText: hit.matchedText,
              pageNum,
              index: start,
              highlightText: hit.matchedText,
              highlightIndex: start,
              pairFind: surface,
              pairReplace: hit.suggestedText,
            }
          : {
              dest: 'spelling',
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
      groups.push(
        first.dest === 'caution'
          ? {
              find: first.find,
              replace: '(검토)',
              label: `${first.find}, ${first.pairReplace}`,
              category: 'caution',
              cautionId: `dict-auto-split:${first.find}\0${first.pairReplace}`,
              cautionStems: [first.find],
              dividerGroup: MEANING_SPLIT_GROUP,
              dividerLabel: MEANING_SPLIT_FOLDER,
              tip: MEANING_SPLIT_TIP,
              dictAutoSearch: true,
              instances,
            }
          : {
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
            },
      );
    }
  }
  return groups;
}
