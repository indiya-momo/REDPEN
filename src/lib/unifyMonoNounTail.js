/**
 * ⑤ 표기 통일 — 뒤 조각이 한 글자 명사인 띄움형(엄마 젖 / 엄마젖).
 *
 * 기본 가드(띄운 조각마다 한글 2음절 이상, UNIFY_SPACED_PART_MIN_HANGUL)는 그대로 둔다.
 * 그 가드에 걸리는 띄움형 가운데 아래를 모두 만족하는 두 어절만 띄움형으로 받는다.
 *   - 앞 어절: 한글 2음절 이상, 표준국어대사전 표제어이고 뜻이 모두 일반 명사(조사 없음)
 *   - 뒤 어절: 한 글자, 또는 한 글자 + 받침이 맞는 목록의 조사(젖을·젖이·젖은)
 *   - 그 한 글자: 표준국어대사전 뜻이 모두 일반 명사
 *     (중·수·날처럼 의존 명사로도, 안·잘처럼 부사로도 쓰이는 글자는 「생각 중」「하면 안」
 *      잡음이라 뺀다. 다시·혼자·매일처럼 부사로도 쓰는 앞말도 뺀다.)
 * 묶음은 같은 책에 붙임형(엄마젖)이 있을 때만 생기므로(buildSpacingConflictClustersFromIndex),
 * 이 함수는 띄움 쪽 수집만 넓힌다. 1차 스캔 규칙대로 Kiwi는 쓰지 않는다.
 *
 * 사전 색인이 안 읽혔으면 null — 지금과 같은 결과(받지 않음).
 */
import { UNIFY_TRAILING_JOSA, hangulSyllableCount } from './unifyHangulBasics.js';
import { isStdictCommonNounPos, lookupStdictPosHits } from './stdictPosIndex.js';

const HANGUL_ONLY_RE = /^[가-힣]+$/u;

/** @type {ReadonlySet<string>} */
const TRAILING_JOSA_SET = new Set(UNIFY_TRAILING_JOSA);

/** @param {string} syllable */
function batchimOf(syllable) {
  const code = String(syllable ?? '').charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return -1;
  return code % 28;
}

/**
 * 조사 첫 글자와 앞 글자 받침이 맞는가 (젖이 O · 아이→아+이 X · 분유 로→유+로).
 * 받침과 상관없는 조사(에·의·도·만 등)는 그대로 통과.
 * @param {string} noun 한 글자
 * @param {string} josa
 */
export function josaFitsBatchim(noun, josa) {
  const b = batchimOf(noun);
  if (b < 0) return false;
  const has = b > 0;
  const j = String(josa ?? '');
  if (/^(?:이|을|은|으|과)/u.test(j)) return has;
  if (/^(?:가|를|는|와|라)/u.test(j)) return !has;
  if (/^로/u.test(j)) return !has || b === 8; // ㄹ 받침은 「로」
  return true;
}

/**
 * 사전 없이 거르는 꼴 검사.
 * @param {string} spaced
 * @returns {{ head: string, noun: string } | null}
 */
export function monoNounTailShape(spaced) {
  const parts = String(spaced ?? '')
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const [head, tail] = parts;
  if (!HANGUL_ONLY_RE.test(head) || !HANGUL_ONLY_RE.test(tail)) return null;
  if (hangulSyllableCount(head) < 2) return null;
  if (tail.length > 1) {
    const josa = tail.slice(1);
    if (!TRAILING_JOSA_SET.has(josa)) return null;
    if (!josaFitsBatchim(tail[0], josa)) return null;
  }
  return { head, noun: tail[0] };
}

/**
 * 사전 뜻이 모두 일반 명사인가 — 부사·대명사·의존 명사 뜻이 하나라도 있으면 아님.
 * (다시·혼자·매일처럼 부사로도 쓰는 말, 중·수·날처럼 의존 명사로도 쓰는 글자를 뺀다.)
 * 접사·품사 없음 항목은 보지 않는다.
 * @param {string} word
 * @returns {boolean}
 */
export function isPureStdictCommonNoun(word) {
  const hits = lookupStdictPosHits(word).filter((hit) => {
    const pos = String(hit?.pos ?? '');
    return pos && !pos.includes('접사') && !pos.includes('품사 없음');
  });
  if (!hits.length) return false;
  return hits.every((hit) => isStdictCommonNounPos(hit?.pos));
}

/**
 * @param {string} spaced 정규화·기호 제거 뒤 띄움 문자열 (예: 「엄마 젖을」)
 * @returns {string | null} 조사 뗀 띄움형(「엄마 젖」) 또는 null
 */
export function monoNounTailSpacedVariant(spaced) {
  const shape = monoNounTailShape(spaced);
  if (!shape) return null;
  if (!isPureStdictCommonNoun(shape.head)) return null;
  if (!isPureStdictCommonNoun(shape.noun)) return null;
  return `${shape.head} ${shape.noun}`;
}
