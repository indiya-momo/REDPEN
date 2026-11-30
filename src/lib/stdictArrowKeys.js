/**
 * 표준국어대사전 뜻풀이가 모두 「→」인 표제어 키.
 * 품사 색인에는 그대로 두고, 사전 자동 검색만 이 목록을 건너뛴다.
 * 표기 통일·이음·띄어쓰기 폴더는 쓰지 않는다.
 */

import arrowKeysJson from '../../public/data/stdict-arrow-keys.json';

/** @type {ReadonlySet<string>} */
export const STDICT_ARROW_KEYS = new Set(
  Array.isArray(arrowKeysJson?.keys) ? arrowKeysJson.keys.map((key) => String(key).normalize('NFC')) : [],
);

/**
 * @param {string} bare hangulOnlyKey 결과
 */
export function isStdictArrowRedirectKey(bare) {
  const key = String(bare ?? '').normalize('NFC');
  return key.length > 0 && STDICT_ARROW_KEYS.has(key);
}
