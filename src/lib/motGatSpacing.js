/**
 * ① 띄어쓰기 확정 두 가지.
 * - 「-지 못 하다」: -지 뒤 보조용언 「못하다」는 붙여 쓴다(잊지 못 할 → 잊지 못할).
 * - 명사 + 「같은·같다…」: 형용사 「같다」는 띄어 쓴다(천사같은 → 천사 같은). 「귀신같다」처럼 등재어는 뺀다.
 * 색인이 비면 내지 않는다. ③ 같은 카드와 겹치면 spacingFolderCheck가 ③을 뺀다.
 */

import {
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const MOT_GAT_LABEL = '붙이거나 띄는 용언(못하다·같다)';
export const MOT_GAT_TIP = '';
export const MOT_GAT_MODULE_ID = 'mot-gat';

const JI_MOT_HA =
  /(?<![가-힣])([가-힣]*지)[ \t ]+못[ \t ]+(하|할|한|해|했|합|함)/g;
const NOUN_GAT =
  /(?<![가-힣])([가-힣]+)같(은|다|아|았|던|을|고)/g;

/** @param {string} bare */
function isNoun(bare) {
  return lookupStdictPosHits(bare).some((hit) =>
    String(hit?.pos ?? '').includes('명사'),
  );
}

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string }[]}
 */
export function findMotGatSpacingHits(text) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  const s = String(text).normalize('NFC');
  /** @type {{ index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  JI_MOT_HA.lastIndex = 0;
  let m;
  while ((m = JI_MOT_HA.exec(s)) !== null) {
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${m[1]} 못${m[2]}`,
    });
  }
  NOUN_GAT.lastIndex = 0;
  while ((m = NOUN_GAT.exec(s)) !== null) {
    const left = m[1];
    if (!isNoun(left)) continue;
    if (lookupStdictPosHits(`${left}같다`).length > 0) continue;
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${left} 같${m[2]}`,
    });
  }
  return hits.sort((a, b) => a.index - b.index);
}
