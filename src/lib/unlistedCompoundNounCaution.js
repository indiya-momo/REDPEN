/**
 * 편집자 검토 — 사전 미등재 복합명사 붙임(이분)을 「검토」로만 낸다.
 * 「한글 맞춤법」 제2항(원칙 띄어쓰기). 제50항(전문용어 붙임 허용)이 있어 틀림으로 올리지 않는다.
 * 앞·뒤가 각각 명사 등재이고 전체가 미등재인 한 갈래 이분만. 색인 없으면 fail-closed.
 */

import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  isNounsJoinedReading,
  sentenceBounds,
  tokensOverlappingSpan,
} from './nounNounSpan.js';
import {
  isStdictCommonNoun,
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const UNLISTED_COMPOUND_NOUN_CAUTION_ID = 'unlisted-compound-noun-caution';
export const UNLISTED_COMPOUND_NOUN_CAUTION_LABEL =
  '사전에 없는 복합명사 붙임(검토)';
export const UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER = '띄어 쓰는 경우';
export const UNLISTED_COMPOUND_NOUN_CAUTION_TIP =
  '「한글 맞춤법」 제2항: 사전에 없는 명사+명사는 띄어 씀을 원칙으로 검토. 제50항으로 붙여 써도 됨(전문용어).';

/** 앞·뒤 최소 음절(가드). */
export const UNLISTED_COMPOUND_MIN_PART = 2;

/**
 * 오른쪽 조각 차단(사전 명사 동음·활용·접미 오분할).
 * 닫힌 목록 — 핫패스 형태소 없이 폭증을 막는다.
 */
const BLOCKED_RIGHT = new Set([
  '들',
  '들이',
  '적',
  '적인',
  '분의',
  '성이',
  '마다',
  '에서',
  '으로',
  '로서',
  '로써',
  '하면',
  '해서',
  '하고',
  '하자',
  '한다',
  '했다',
  '하는',
  '하여',
  '하게',
  '하기',
  '하지',
  '해',
  '함',
  '이기',
  '라면',
  '지만',
  '나서',
  '나면',
  '나고',
  '나다',
  '나지',
  '나기',
  '이고',
  '이지',
  '기가',
  '진다',
  '에도',
  '이나',
  '귀가',
  '가가',
  '심이',
  '연을',
  '라스',
  '한지',
  '해요',
  '피한',
  '서다',
  '감에',
  '대로',
  '자나',
  '도록',
  '젖이',
  '감이',
  '루가',
  '장기',
  '절한',
  '인지',
  '지면',
  '지고',
  '지지',
  '보고',
  '치지',
  '주기',
  '세요',
  '정한',
  '리라',
]);

/** 문서 안 같은 줄기 최소 출현(폭증 가드). */
export const UNLISTED_COMPOUND_MIN_STEM_COUNT = 4;

/** 어절 끝 조사. 긴 것 우선. */
const CASE_PARTICLES = Object.freeze(
  [
    '에서부터',
    '으로부터',
    '에게서는',
    '한테서는',
    '으로서',
    '으로써',
    '에서는',
    '에서도',
    '에서만',
    '으로는',
    '으로도',
    '에게서',
    '한테서',
    '까지도',
    '에서',
    '에도',
    '에만',
    '에게',
    '한테',
    '으로',
    '로서',
    '로써',
    '부터',
    '까지',
    '처럼',
    '만큼',
    '보다',
    '대로',
    '마저',
    '조차',
    '밖에',
    '마다',
    '이나',
    '이랑',
    '하고',
    '은',
    '는',
    '이',
    '가',
    '을',
    '를',
    '의',
    '에',
    '와',
    '과',
    '도',
    '만',
    '께',
    '로',
  ].sort((a, b) => b.length - a.length || a.localeCompare(b, 'ko')),
);

/**
 * 화면 카드가 쓰는 줄기 — 어절 끝 조사만 벗긴다.
 * @param {string} matchedText
 */
export function unlistedCompoundStemOf(matchedText) {
  const word = String(matchedText ?? '').normalize('NFC');
  for (const p of CASE_PARTICLES) {
    if (!word.endsWith(p) || word.length <= p.length) continue;
    const next = word.slice(0, -p.length);
    if (next.length < 2) continue;
    return next;
  }
  return word;
}

/**
 * @param {string} bare
 */
function isHeadword(bare) {
  return lookupStdictPosHits(bare).length > 0;
}

/**
 * 복수 접미 「들」·관형 「적(인|으로)」 줄기를 이분 대상에서 뺀다.
 * @param {string} stem
 */
function normalizeStemForSplit(stem) {
  let s = String(stem ?? '').normalize('NFC');
  if (s.endsWith('들') && s.length > UNLISTED_COMPOUND_MIN_PART) {
    s = s.slice(0, -1);
  }
  const jeok = s.match(/^(.*)적(?:인|으로)?$/);
  if (jeok && jeok[1].length >= UNLISTED_COMPOUND_MIN_PART) {
    return null;
  }
  return s;
}

/**
 * 이분점: 앞·뒤 모두 최소 음절·명사 등재. 여러 후보면 앞을 길게(오른쪽 짧게) 우선.
 * @param {string} stem
 * @returns {{ left: string, right: string } | null}
 */
export function pickUnlistedCompoundSplit(stem) {
  const normalized = normalizeStemForSplit(stem);
  if (normalized == null) return null;
  const word = normalized;
  const min = UNLISTED_COMPOUND_MIN_PART;
  if (word.length < min * 2) return null;
  if (isHeadword(word)) return null;

  /** @type {{ left: string, right: string } | null} */
  let best = null;
  for (let i = word.length - min; i >= min; i -= 1) {
    const left = word.slice(0, i);
    const right = word.slice(i);
    if (left === right) continue;
    if (BLOCKED_RIGHT.has(right)) continue;
    if (!isStdictCommonNoun(left) || !isStdictCommonNoun(right)) continue;
    best = { left, right };
    break;
  }
  return best;
}

/**
 * 문장 전체를 분석한 뒤, 이 어절 구간이 명사(NNG·NNP)+명사일 때만 가르기 후보.
 * 어절만 떼어 분석하지 않는다. 위치 정보가 없으면 어절 자체가 문장인 경우만 통과.
 * @param {string} eojeol
 * @param {{ text?: string, index?: number }} [loc]
 * @returns {{ matchedText: string, suggestedText: string, stem: string, particle: string, left: string, right: string } | null}
 */
export function suggestUnlistedCompoundSplit(eojeol, loc) {
  const word = String(eojeol ?? '').normalize('NFC');
  if (word.length < UNLISTED_COMPOUND_MIN_PART * 2) return null;

  const source = loc?.text != null ? String(loc.text) : word;
  const start = loc?.text != null && Number.isFinite(loc.index) ? loc.index : 0;
  const end = start + word.length;
  const bounds = sentenceBounds(source, start, end);
  const sentence = source.slice(bounds.from, bounds.to);
  const morph = analyzeLine(sentence);
  const covered =
    loc?.text != null
      ? tokensOverlappingSpan(morph?.tokens, start - bounds.from, end - bounds.from)
      : morph?.tokens;
  if (!isNounsJoinedReading(covered)) return null;

  /** 조사가 붙으면 벗긴 줄기만 본다(조사를 오른쪽 명사로 쓰지 않음). */
  let particle = '';
  let stem = unlistedCompoundStemOf(word);
  const minStem = UNLISTED_COMPOUND_MIN_PART * 2;
  if (stem !== word) particle = word.slice(stem.length);
  if (particle) {
    if (isHeadword(stem)) return null;
    if (stem.length < minStem) return null;
  }

  const split = pickUnlistedCompoundSplit(stem);
  if (!split) return null;
  const suggested = `${split.left} ${split.right}${particle}`;
  if (suggested === word) return null;
  return {
    matchedText: word,
    suggestedText: suggested,
    stem,
    particle,
    left: split.left,
    right: split.right,
  };
}

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, stem: string, left: string, right: string }[]}
 */
/**
 * 줄 끝 조각에 다음 줄 한글을 이어 온전한 어절로 본다(경제위⏎기 → 경제위기).
 * @param {string} text
 * @param {number} index
 * @param {string} word
 */
function softWrappedHangulContinuation(text, index, word) {
  const end = index + word.length;
  const m = String(text ?? '')
    .slice(end)
    .match(/^[\n\r]+([\uAC00-\uD7A3]+)/);
  return m ? `${word}${m[1]}` : word;
}

export function findUnlistedCompoundNounCautionHits(text) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string, stem: string, left: string, right: string }[]} */
  const hits = [];
  const re = /[\uAC00-\uD7A3]+/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const joined = softWrappedHangulContinuation(text, m.index, raw);
    // 줄바꿈만 이은 온전 표제어면 조각 후보를 내지 않는다.
    if (joined !== raw && lookupStdictPosHits(joined).length > 0) continue;
    const suggestion = suggestUnlistedCompoundSplit(raw, {
      text,
      index: m.index,
    });
    if (!suggestion) continue;
    hits.push({
      index: m.index,
      matchedText: suggestion.matchedText,
      suggestedText: suggestion.suggestedText,
      stem: suggestion.stem,
      left: suggestion.left,
      right: suggestion.right,
    });
  }
  return hits;
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pages
 * @param {{ minStemCount?: number }} [opts]
 */
export function findUnlistedCompoundNounCautionInPages(pages, opts = {}) {
  const minStemCount = Math.max(
    1,
    Number(opts.minStemCount) || UNLISTED_COMPOUND_MIN_STEM_COUNT,
  );
  /** @type {{ pageNum: number, index: number, matchedText: string, suggestedText: string, stem: string, left: string, right: string }[]} */
  const raw = [];
  /** @type {Map<string, number>} */
  const stemCounts = new Map();
  for (const page of pages ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    for (const hit of findUnlistedCompoundNounCautionHits(text)) {
      raw.push({ pageNum, ...hit });
      stemCounts.set(hit.stem, (stemCounts.get(hit.stem) || 0) + 1);
    }
  }
  return raw.filter((hit) => (stemCounts.get(hit.stem) || 0) >= minStemCount);
}

/**
 * 편집자 검토 카드 묶음(검토 등급).
 * @param {{ pageNum?: number, text?: string }[]} pages
 * @param {{ minStemCount?: number }} [opts]
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function buildUnlistedCompoundNounCautionGroups(pages, opts = {}) {
  if (stdictPosIndexBareKeyCount() === 0) return [];
  /** @type {Map<string, object[]>} */
  const byPair = new Map();
  for (const hit of findUnlistedCompoundNounCautionInPages(pages, opts)) {
    const key = `${hit.stem}\0${hit.left}\0${hit.right}`;
    const spaced = `${hit.left} ${hit.right}`;
    const solid = hit.stem;
    const instance = {
      dest: 'caution',
      find: hit.matchedText,
      replace: '(검토)',
      matchedText: hit.matchedText,
      suggestedText: hit.matchedText,
      pageNum: hit.pageNum,
      index: hit.index,
      highlightText: hit.matchedText,
      highlightIndex: hit.index,
      pairFind: spaced,
      pairReplace: solid,
    };
    const list = byPair.get(key);
    if (list) list.push(instance);
    else byPair.set(key, [instance]);
  }
  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const groups = [];
  for (const instances of byPair.values()) {
    const first = instances[0];
    const spaced = String(first.pairFind ?? '');
    const solid = String(first.pairReplace ?? '');
    // 뜻 갈림과 같이 「띄움, 붙임」 두 후보. 전용 「붙여 써도 됨」 버튼은 없음.
    groups.push({
      find: spaced,
      replace: '(검토)',
      label: `${spaced}, ${solid}`,
      category: 'caution',
      cautionId: `${UNLISTED_COMPOUND_NOUN_CAUTION_ID}:${spaced}`,
      cautionStems: [spaced, solid],
      dividerGroup: 'unlisted-compound',
      dividerLabel: UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
      tip: UNLISTED_COMPOUND_NOUN_CAUTION_TIP,
      unlistedCompoundNoun: true,
      instances,
    });
  }
  return groups;
}
