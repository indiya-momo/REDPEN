/**
 * 표기 통일 목록 — 사전 밑줄은 붙여 쓴 표기만.
 * 띄운 표기는 표준국어대사전 표제어가 아니므로 조회하지 않는다.
 */

/**
 * @param {unknown} variant
 * @returns {boolean}
 */
export function isUnifyDictGluedForm(variant) {
  const s = String(variant ?? '');
  return s.length > 0 && !/\s/.test(s);
}
