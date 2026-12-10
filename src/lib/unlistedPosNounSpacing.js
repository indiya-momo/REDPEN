/**
 * 한글 맞춤법 제2항 — 사전에 없는 명사+위치·시점 명사 붙임은 띄어 쓴다.
 * 띄어쓰기 폴더 findHits만. ruleEngine·시트 핫패스에 붙이지 않는다.
 *
 * 끝 조각: 위치(위·아래·앞·뒤·안·밖·옆·속·밑), 시점(전·후·말), 명사 「동안」.
 * 붙여 쓴 전체가 표준국어대사전 표제어이면 침묵(눈앞·손위·그동안·오후·월말).
 * 앞말이 명사(의존명사·대명사 제외)이고 두 음절 이상일 때만 제안한다.
 * 아라비아 숫자 바로 뒤 1음절 단위(3일·2월)는 예외로 앞말로 받는다.
 * 「2월말」은 표제어 「월말」이어도 숫자+월+말로 띄운다(2월 말).
 * 원고에서 같은 붙임 줄기(조사 앞)가 다른 조사와 함께 나오면 한 단어로 보고 넘긴다.
 * 고유명사 목록이 아니다. 「동안」·숫자+월말·숫자+단위+동안은 이 넘김을 쓰지 않는다.
 * 색인이 없으면 내지 않는다(fail-closed).
 */

import {
  isStdictCommonNoun,
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const UNLISTED_POS_NOUN_LABEL =
  '사전에 등재되지 않은 명사+명사 (2항)';
export const UNLISTED_POS_NOUN_TIP =
  '「한글 맞춤법」 제2항: 사전에 없는 명사+명사는 띄어 씀';

/** 긴 것 우선(「동안」이 「안」보다 앞). 전·후·말은 시점·끝. */
const POS_NOUNS = Object.freeze([
  '아래',
  '동안',
  '위',
  '앞',
  '뒤',
  '안',
  '밖',
  '옆',
  '속',
  '밑',
  '전',
  '후',
  '말',
]);

/** 아라비아 숫자 바로 뒤에서만 앞말로 받는 1음절 단위. */
const DIGIT_UNIT_SYLLABLES = Object.freeze(
  new Set(['일', '년', '월', '분', '주', '명', '개', '시', '초', '원', '장', '대', '회', '차', '세']),
);

const ASCII_DIGIT = /[0-9]/;

/**
 * 어절 끝 조사 하나. 긴 것 우선.
 * 이다·요·들·나처럼 어미·접사와 겹치는 것은 넣지 않는다.
 * @type {readonly string[]}
 */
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

const HANGUL_RUN = /[\uAC00-\uD7A3]+/g;

/** 위치 명사 1음절 + 앞 명사 2음절. 「아래」는 2음절이라 더 길다. */
const MIN_STEM = 3;

/**
 * @param {string} bare
 * @returns {boolean}
 */
function isHeadword(bare) {
  return lookupStdictPosHits(bare).length > 0;
}

/**
 * 일반 명사·고유 명사. 의존명사·대명사만 있는 경우는 아니다.
 * @param {string} bare
 * @returns {boolean}
 */
function isCommonNoun(bare) {
  return isStdictCommonNoun(bare);
}

/**
 * @param {string} stem
 * @returns {string}
 */
function positionNounEnding(stem) {
  return POS_NOUNS.find((noun) => stem.endsWith(noun) && stem.length > noun.length) ?? '';
}

/**
 * @param {string} eojeol
 * @param {boolean} [digitBefore] 한글 덩어리 바로 앞 문자가 숫자(HANGUL_RUN이 숫자를 자르므로 호출부가 판정)
 * @returns {{ matchedText: string, suggestedText: string, stem: string, particle: string, posNoun: string, withDigits: boolean } | 'registered' | null}
 */
function suggestPosNounSplit(eojeol, digitBefore = false) {
  const word = String(eojeol ?? '').normalize('NFC');
  const minStem = digitBefore ? 2 : MIN_STEM;
  if (word.length < minStem) return null;

  /** @type {string[]} */
  const particles = [''];
  for (const particle of CASE_PARTICLES) {
    if (word.length >= particle.length + minStem && word.endsWith(particle)) {
      particles.push(particle);
    }
  }
  // 긴 조사부터. 빈 조사(붙임 전체)는 맨 뒤.
  particles.sort((a, b) => b.length - a.length);

  for (const particle of particles) {
    const stem = particle ? word.slice(0, -particle.length) : word;
    const posNoun = positionNounEnding(stem);
    if (!posNoun) continue;
    // 「…밖에」는 조사 「밖에」(붙여 씀, 제41항)로도 쓰여 명사+에로 단정하지 않는다.
    if (posNoun === '밖' && particle === '에') continue;
    const left = stem.slice(0, -posNoun.length);
    const digitUnit = digitBefore && DIGIT_UNIT_SYLLABLES.has(left);
    // 「월말」은 등재어이나 「2월말」은 숫자+월+말로 띄운다. 「1주말」은 주말(등재)로 침묵.
    const digitWolmal =
      digitUnit && posNoun === '말' && left === '월';
    if (isHeadword(stem) && !digitWolmal) return 'registered';
    if (!digitUnit) {
      if (left.length < 2) continue;
      if (!isCommonNoun(left)) continue;
    }
    const suggested = `${left} ${posNoun}${particle}`;
    if (suggested === word) continue;
    return {
      matchedText: word,
      suggestedText: suggested,
      stem,
      particle,
      posNoun,
      withDigits: digitUnit && (posNoun === '동안' || digitWolmal),
    };
  }
  return null;
}

/**
 * 한글 덩어리 앞 아라비아 숫자(천 단위 쉼표 포함) 시작 위치.
 * @param {string} text
 * @param {number} end 한글 덩어리 시작
 * @returns {number}
 */
function digitRunStart(text, end) {
  let start = end;
  while (start > 0) {
    const ch = text[start - 1];
    if (ASCII_DIGIT.test(ch)) {
      start -= 1;
      continue;
    }
    if (ch === ',' && start >= 2 && ASCII_DIGIT.test(text[start - 2]) && ASCII_DIGIT.test(text[start])) {
      start -= 1;
      continue;
    }
    break;
  }
  return start;
}

/**
 * 한글 덩어리마다 조사 앞 줄기 → 그 줄기에 붙은 조사(없으면 '').
 * @param {string} corpus
 * @returns {Map<string, Set<string>>}
 */
function collectStemParticleVariety(corpus) {
  /** @type {Map<string, Set<string>>} */
  const map = new Map();
  const add = (stem, particle) => {
    if (!stem) return;
    let set = map.get(stem);
    if (!set) {
      set = new Set();
      map.set(stem, set);
    }
    set.add(particle);
  };
  const re = /[\uAC00-\uD7A3]+/g;
  const s = String(corpus ?? '');
  let m;
  while ((m = re.exec(s)) !== null) {
    const run = m[0];
    add(run, '');
    for (const particle of CASE_PARTICLES) {
      if (run.length > particle.length && run.endsWith(particle)) {
        add(run.slice(0, -particle.length), particle);
        break;
      }
    }
  }
  return map;
}

let varietyCacheKey = null;
/** @type {Map<string, Set<string>> | null} */
let varietyCache = null;

/**
 * @param {string} corpus
 * @returns {Map<string, Set<string>>}
 */
function stemParticleVariety(corpus) {
  const key = String(corpus ?? '');
  if (varietyCache && varietyCacheKey === key) return varietyCache;
  varietyCacheKey = key;
  varietyCache = collectStemParticleVariety(key);
  return varietyCache;
}

/**
 * 같은 줄기에 지금 조사와 다른 조사가 있으면 한 단어 증거.
 * @param {Map<string, Set<string>>} variety
 * @param {string} stem
 * @param {string} particle
 */
function hasOtherParticleWitness(variety, stem, particle) {
  const set = variety.get(stem);
  if (!set || set.size < 2) return false;
  for (const seen of set) {
    if (seen !== particle) return true;
  }
  return false;
}

/**
 * @param {string} text
 * @param {string} [manuscriptText] 같은 검사의 원고 전체. 없으면 text만 본다.
 * @returns {{ index: number, matchedText: string, suggestedText: string }[]}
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

export function findUnlistedPosNounSpacingHits(text, manuscriptText) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  const variety = stemParticleVariety(
    manuscriptText == null || manuscriptText === '' ? text : manuscriptText,
  );
  /** @type {{ index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  HANGUL_RUN.lastIndex = 0;
  let match;
  while ((match = HANGUL_RUN.exec(text)) !== null) {
    const prevChar = match.index > 0 ? text[match.index - 1] : '';
    const raw = match[0];
    const word = softWrappedHangulContinuation(text, match.index, raw);
    const decided = suggestPosNounSplit(word, ASCII_DIGIT.test(prevChar));
    if (!decided || decided === 'registered') continue;
    // 줄바꿈만 이은 온전 표제어·다른 끝조각이면 잘린 위치 명사 후보를 내지 않는다.
    if (word !== raw) continue;
    const skipAsOneWord =
      !decided.withDigits &&
      decided.posNoun !== '동안' &&
      hasOtherParticleWitness(variety, decided.stem, decided.particle);
    if (skipAsOneWord) continue;
    if (decided.withDigits) {
      const start = digitRunStart(text, match.index);
      const digits = text.slice(start, match.index);
      hits.push({
        index: start,
        matchedText: `${digits}${decided.matchedText}`,
        suggestedText: `${digits}${decided.suggestedText}`,
      });
      continue;
    }
    hits.push({
      index: match.index,
      matchedText: decided.matchedText,
      suggestedText: decided.suggestedText,
    });
  }
  return hits;
}
