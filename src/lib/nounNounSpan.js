/**
 * 붙임·가르기 공통: 문장 안에서 본 구간이 명사(NNG·NNP)+명사일 때만 통과.
 * 끝의 기호·조사는 떼고 본다. 분석이 없거나 관형사·동사·어미가 있으면 통과하지 않는다.
 */

import { isJosaTag, isSkippableTrailingTag } from './kiwiMorph/tokens.js';

const SENTENCE_END = /[.?!。…]/;

/**
 * 지적 구간이 들어 있는 문장의 [from, to). 줄바꿈은 문장 끝이 아니다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @returns {{ from: number, to: number }}
 */
export function sentenceBounds(text, start, end) {
  const src = String(text ?? '');
  const a = Math.max(0, Math.min(start, src.length));
  const b = Math.max(a, Math.min(end, src.length));
  let from = 0;
  for (let i = a - 1; i >= 0; i -= 1) {
    if (SENTENCE_END.test(src[i])) {
      from = i + 1;
      break;
    }
  }
  while (from < a && /\s/.test(src[from])) from += 1;
  let to = src.length;
  for (let i = b; i < src.length; i += 1) {
    if (SENTENCE_END.test(src[i])) {
      to = i + 1;
      break;
    }
  }
  return { from, to };
}

/**
 * @param {{ tag?: string }[] | null | undefined} tokens
 */
export function isNounsJoinedReading(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  let end = tokens.length;
  while (end > 0 && isSkippableTrailingTag(tokens[end - 1].tag)) end -= 1;
  while (end > 0 && isJosaTag(tokens[end - 1].tag)) end -= 1;
  if (end < 2) return false;
  for (let i = 0; i < end; i += 1) {
    const base = String(tokens[i].tag ?? '').split('-')[0];
    if (base !== 'NNG' && base !== 'NNP') return false;
  }
  return true;
}

/**
 * 문장 분석 토큰 가운데 구간과 겹치는 것만. 위치가 없으면 빈 배열(통과 안 함).
 * @param {{ position?: number, length?: number, tag?: string }[] | null | undefined} tokens
 * @param {number} relStart
 * @param {number} relEnd
 */
export function tokensOverlappingSpan(tokens, relStart, relEnd) {
  if (!Array.isArray(tokens)) return [];
  /** @type {typeof tokens} */
  const covered = [];
  for (const token of tokens) {
    const pos = Number(token?.position);
    const len = Number(token?.length);
    if (!Number.isFinite(pos) || !Number.isFinite(len) || len <= 0) continue;
    if (pos < relEnd && pos + len > relStart) covered.push(token);
  }
  return covered;
}
