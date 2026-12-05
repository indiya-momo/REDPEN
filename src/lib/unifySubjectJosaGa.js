/**
 * 주격 조사 '가' — 문자열·로컬 사전 색인만 (형태소 없음).
 * ① 앞 음절에 받침이 없고 ② 어절 전체(한글만)가 stdict 명사 표제어가 아닐 때만 조사.
 */

import { lookupStdictPosHits } from './stdictPosIndex.js';

/**
 * @param {string} ch
 * @returns {boolean}
 */
export function hangulSyllableHasBatchim(ch) {
  const c = String(ch ?? '').charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}

/**
 * 끝 '가'를 주격 조사로 볼지. true면 떼거나 조사 잡음으로 본다.
 * @param {string} eojeol
 * @returns {boolean}
 */
export function isSubjectParticleGaEojeol(eojeol) {
  const h = String(eojeol ?? '')
    .normalize('NFC')
    .replace(/[^\uAC00-\uD7A3]/g, '');
  if (!h.endsWith('가') || h.length < 2) return false;
  const stem = h.slice(0, -1);
  const prev = stem[stem.length - 1];
  if (hangulSyllableHasBatchim(prev)) return false;
  if (lookupStdictPosHits(h).some((hit) => hit.pos === '명사')) return false;
  return true;
}
