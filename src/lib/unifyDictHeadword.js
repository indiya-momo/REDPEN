/**
 * 표기 통일 목록 — 사전 밑줄은 붙여 쓴 표기만.
 * 띄운 표기는 표준국어대사전 표제어가 아니므로 조회하지 않는다.
 * 등재 여부는 맞춤법 카드 링크 색인이 아니라 품사 색인으로 본다.
 * 명사이거나, 색인 표제어가 ^로 이어진 경우(관광^산업)도 밑줄.
 */

import { isStdictCommonNoun, lookupStdictPosHits } from './stdictPosIndex.js';
import { hangulOnlyKey } from './unifyStdictPos.js';

/** 등재여도 밑줄 두지 않음 — 수사+단위 붙임(한명). */
const UNIFY_DICT_UNDERLINE_EXCEPTIONS = new Set(['한명']);

/**
 * @param {unknown} variant
 * @returns {boolean}
 */
export function isUnifyDictGluedForm(variant) {
  const s = String(variant ?? '');
  return s.length > 0 && !/\s/.test(s);
}

/**
 * 품사 색인 표제어에 ^ 연결이 있는가(관광^산업).
 * @param {string} bare
 * @returns {boolean}
 */
function hasCaretLinkedHeadword(bare) {
  return lookupStdictPosHits(bare).some((hit) => String(hit?.word ?? '').includes('^'));
}

/**
 * 붙여 쓴 표기가 표준국어대사전 밑줄 대상인가.
 * 명사 표제어이거나, 색인에 ^로 이어진 표제어면 true.
 * 숫자·기호가 있으면 조회하지 않는다(1명→명 오탐 금지).
 * 품사 색인이 비어 있으면 false.
 * @param {unknown} variant
 * @returns {boolean}
 */
export function isUnifyDictHeadword(variant) {
  if (!isUnifyDictGluedForm(variant)) return false;
  const s = String(variant).normalize('NFC');
  if (/[0-9０-９]/.test(s)) return false;
  const bare = hangulOnlyKey(s);
  if (!bare || bare !== s) return false;
  if (UNIFY_DICT_UNDERLINE_EXCEPTIONS.has(bare)) return false;
  return isStdictCommonNoun(bare) || hasCaretLinkedHeadword(bare);
}
