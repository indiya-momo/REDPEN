/**
 * 표기 통일 — 아라비아 숫자 + 셈 단위명사 (18가구 · 18 가구).
 * 아라비아 숫자 뒤 단위명사는 붙여 써도 되므로 맞춤법 오류가 아니라 통일 후보로 본다.
 * 측정 단위(원·킬로그램·년·월 등)는 넣지 않는다.
 */

/** 셈 단위명사. 긴 것이 먼저 맞도록 정규식에서 길이순으로 정렬한다. */
export const UNIFY_COUNT_UNIT_NOUNS = Object.freeze([
  '가구',
  '개',
  '명',
  '곳',
  '점',
  '편',
  '장',
  '권',
  '채',
  '마리',
  '척',
  '벌',
  '켤레',
  '그루',
  '송이',
  '자루',
  '포기',
  '알',
  '병',
  '잔',
  '그릇',
  '사람',
  '회',
  '건',
  '가지',
  '통',
  '칸',
  '상자',
]);

const UNIT_ALT = [...UNIFY_COUNT_UNIT_NOUNS]
  .sort((a, b) => b.length - a.length)
  .join('|');
/** 단위 뒤에 올 수 있는 조사(없어도 됨). 이 밖의 한글이 붙으면 셈 단위가 아니다(3개월 등). */
const JOSA_TAIL = '(?:을|를|이|가|은|는|의|에|도|만|과|와|으로|로|에서|부터|까지)?';
const DIGITS = '\\d+(?:,\\d{3})*';

const GLUED_RE = new RegExp(`^${DIGITS}(?:${UNIT_ALT})${JOSA_TAIL}$`, 'u');
const DIGITS_ONLY_RE = new RegExp(`^${DIGITS}$`, 'u');
const UNIT_PART_RE = new RegExp(`^(?:${UNIT_ALT})${JOSA_TAIL}$`, 'u');

/**
 * 붙은 한 덩어리 — `18가구`, `18가구를`.
 * @param {string} part
 */
export function isDigitCountUnitGluedPart(part) {
  return GLUED_RE.test(String(part ?? ''));
}

/**
 * 띄움 두 덩어리 — `18` + `가구`(`가구를`).
 * @param {string} numberPart
 * @param {string} unitPart
 */
export function isDigitCountUnitSpacedPair(numberPart, unitPart) {
  return (
    DIGITS_ONLY_RE.test(String(numberPart ?? '')) &&
    UNIT_PART_RE.test(String(unitPart ?? ''))
  );
}

/**
 * 공백을 뺀 키 — `18개`처럼 한글이 한 음절뿐이어도 셈 단위 키면 받는다.
 * @param {string} key
 */
export function isDigitCountUnitKey(key) {
  return GLUED_RE.test(String(key ?? ''));
}
