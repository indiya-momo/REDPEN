/**
 * 한글 맞춤법 제2항 — 띄어 쓴 두 어절의 붙임이 일반 명사이면 한 단어로 붙인다.
 * 띄어쓰기 폴더 findHits만. ruleEngine·시트 핫패스에 붙이지 않는다.
 *
 * 앞·뒤가 각각 명사일 것은 요구하지 않는다.
 * 예외 쌍은 listedNounJoinExcept.js 한 곳. 색인이 없으면 내지 않는다(fail-closed).
 */

import { LISTED_NOUN_JOIN_EXCEPT } from './listedNounJoinExcept.js';
import {
  isStdictCommonNoun,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const LISTED_NOUN_JOIN_LABEL = '사전에 등재된 합성 명사 (2항)';
export const LISTED_NOUN_JOIN_TIP =
  '「한글 맞춤법」 제2항: 사전에 한 단어로 등재된 합성 명사는 붙여 씀';

/** 어절 사이는 공백·탭·전각 공백. 줄바꿈은 넣지 않는다. */
const PAIR =
  /(?<![\uAC00-\uD7A3])([\uAC00-\uD7A3]+)([ \t\u00A0\u3000]+)([\uAC00-\uD7A3]+)(?![\uAC00-\uD7A3])/g;

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string }[]}
 */
export function findListedNounJoinHits(text) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  PAIR.lastIndex = 0;
  let match;
  while ((match = PAIR.exec(text)) !== null) {
    const left = match[1].normalize('NFC');
    const right = match[3].normalize('NFC');
    const except = LISTED_NOUN_JOIN_EXCEPT.has(`${left} ${right}`);
    const joined = left + right;
    if (except || !isStdictCommonNoun(joined)) {
      const next = match.index + left.length;
      if (PAIR.lastIndex > next) PAIR.lastIndex = next;
      continue;
    }
    hits.push({
      index: match.index,
      matchedText: match[0],
      suggestedText: joined,
    });
  }
  return hits;
}
