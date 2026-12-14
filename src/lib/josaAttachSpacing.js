/**
 * 한글 맞춤법 제41항 — 조사·접사(투성이·커녕·가량·쯤·처럼·에서부터)는 앞말에 붙여 쓴다.
 * 띄어 쓴 형태만 잡는다. 앞말이 명사(가량·쯤은 수사·숫자 포함)일 때만. 색인 없으면 내지 않는다.
 * ruleEngine·시트 핫패스에 붙이지 않는다. 띄어쓰기 폴더 findHits만.
 *
 * ③ 「붙여 쓰는 경우」에서 올림. 「밖에」는 보조사/명사 밖+에 갈림이라 올리지 않는다.
 */

import {
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

export const JOSA_ATTACH_LABEL = '붙여 쓰는 경우';
export const JOSA_ATTACH_TIP = '';
export const JOSA_ATTACH_MODULE_ID = 'josa-attach';

/** 시트 displayLabel·tip. 화면 문구는 시트와 같게. */
export const JOSA_ATTACH_STEMS = Object.freeze([
  Object.freeze({
    stem: '에서부터',
    kind: 'noun',
    cautionId: 'jubsa-attach-eseobuteo',
    label: '에서부터(조사)',
    tip: '격조사 ‘에서’와 보조사 ‘부터’가 결합, 앞말에 붙여 쓴다.',
  }),
  Object.freeze({
    stem: '투성이',
    kind: 'noun',
    cautionId: 'jubsa-attach-tuseongi',
    label: '투성이(접미사)',
    tip: "접미사 '투성이'는 앞말에 붙여 쓴다",
  }),
  Object.freeze({
    stem: '은커녕',
    kind: 'noun',
    cautionId: 'josa-attach-keonyeong',
    label: '커녕(조사)',
    tip: "보조사 '커녕'은 앞말에 붙여 쓴다",
  }),
  Object.freeze({
    stem: '는커녕',
    kind: 'noun',
    cautionId: 'josa-attach-keonyeong',
    label: '커녕(조사)',
    tip: "보조사 '커녕'은 앞말에 붙여 쓴다",
  }),
  Object.freeze({
    stem: '가량',
    kind: 'quantity',
    cautionId: 'jubsa-garyang',
    label: '가량, 쯤(접사)',
    tip: '"가량", "쯤"은 \'정도\'의 뜻을 더하는 접사로 수량을 나타내는 명사 뒤에 붙여 쓴다',
  }),
  Object.freeze({
    stem: '커녕',
    kind: 'keonyeong',
    cautionId: 'josa-attach-keonyeong',
    label: '커녕(조사)',
    tip: "보조사 '커녕'은 앞말에 붙여 쓴다",
  }),
  Object.freeze({
    stem: '처럼',
    kind: 'noun',
    cautionId: 'josa-attach-cheoreom',
    label: '처럼(조사)',
    tip: "처럼'은 앞말과 비슷하거나 같음을 나타내는 격조사로, 앞말에 붙여 쓴다",
  }),
  Object.freeze({
    stem: '쯤',
    kind: 'quantity',
    cautionId: 'jubsa-garyang',
    label: '가량, 쯤(접사)',
    tip: '"가량", "쯤"은 \'정도\'의 뜻을 더하는 접사로 수량을 나타내는 명사 뒤에 붙여 쓴다',
  }),
]);

const STEM_BY_FORM = new Map(JOSA_ATTACH_STEMS.map((row) => [row.stem, row]));
const SPACED_ATTACH =
  /([0-9]+|[\uAC00-\uD7A3]+)[ \t\u00A0]+(에서부터|투성이|은커녕|는커녕|가량|커녕|처럼|쯤)/g;

/**
 * 일반·고유·의존 명사. 대명사만 있는 경우는 아니다.
 * @param {string} pos
 */
function isNounPos(pos) {
  const p = String(pos ?? '');
  return p.includes('명사') && !p.includes('대명사');
}

/**
 * @param {string} bare
 */
function isNoun(bare) {
  return lookupStdictPosHits(bare).some((hit) => isNounPos(hit?.pos));
}

/**
 * @param {string} bare
 */
function isNumeral(bare) {
  return lookupStdictPosHits(bare).some((hit) =>
    String(hit?.pos ?? '').includes('수사'),
  );
}

/**
 * @param {string} left
 * @param {{ kind: string }} row
 */
function leftAllowed(left, row) {
  if (row.kind === 'quantity') {
    if (/^[0-9]+$/.test(left)) return true;
    return isNoun(left) || isNumeral(left);
  }
  let bare = left;
  if (row.kind === 'keonyeong') {
    if (
      (bare.endsWith('은') || bare.endsWith('는')) &&
      bare.length > 1
    ) {
      bare = bare.slice(0, -1);
    }
  }
  if (/^[0-9]+$/.test(bare)) return false;
  return isNoun(bare);
}

/**
 * @param {string} text
 * @returns {{
 *   index: number,
 *   matchedText: string,
 *   suggestedText: string,
 *   label: string,
 *   tip: string,
 *   cautionId: string,
 * }[]}
 */
export function findJosaAttachSpacingHits(text) {
  if (!text || stdictPosIndexBareKeyCount() === 0) return [];
  const s = String(text).normalize('NFC');
  /** @type {{ index: number, matchedText: string, suggestedText: string, label: string, tip: string, cautionId: string }[]} */
  const hits = [];
  SPACED_ATTACH.lastIndex = 0;
  let m;
  while ((m = SPACED_ATTACH.exec(s)) !== null) {
    const left = m[1];
    const stem = m[2];
    const row = STEM_BY_FORM.get(stem);
    if (!row || !leftAllowed(left, row)) continue;
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${left}${stem}`,
      label: row.label,
      tip: row.tip,
      cautionId: row.cautionId,
    });
  }
  return hits;
}
