/**
 * 표기 통일 — 아라비아 숫자 + 셈 단위명사 (18가구 · 18 가구).
 * 아라비아 숫자 뒤 단위명사는 붙여 써도 되므로 맞춤법 오류가 아니라 통일 후보로 본다.
 * 측정 단위(원·킬로그램·년·월 등)는 넣지 않는다.
 *
 * 한글 수사 + 셈 단위 (두 명 · 2명): 같은 (값, 단위)를 가리키면 숫자 키로 묶는다.
 * 허용 목록은 고유어 수사와 한자어 수사만 쓴다(단독 일·이·사·오·구, 「한편」 제외).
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

/* ───────── 한글 수사 ───────── */

/** 고유어 수사 → 값. 관형사형 기준(한·두·세·네·스무…). */
const NATIVE_NUMERAL_VALUE = Object.freeze({
  한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9,
  열: 10, 열한: 11, 열두: 12, 열세: 13, 열네: 14, 열다섯: 15, 열여섯: 16,
  열일곱: 17, 열여덟: 18, 열아홉: 19,
  스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90,
});
const NATIVE_NUMERAL_ALT = Object.keys(NATIVE_NUMERAL_VALUE)
  .sort((a, b) => b.length - a.length)
  .join('|');
/**
 * 한자어 수사 — 단독 일·이·사·오·구는 넣지 않는다(이 회·일이 벌·사회·오명·구명 오탐).
 * 여러 음절(이십·오백…)은 그대로 받는다.
 */
const SINO_NUMERAL_SRC =
  '(?:(?:[이삼오육칠팔구]?(?:십|백|천|만|억))+[일이삼오육칠팔구]?|[삼육칠팔]|십)';
const HANGUL_NUM_SRC = `(?:${NATIVE_NUMERAL_ALT}|${SINO_NUMERAL_SRC})`;
/** 「한편」(그리고)과 겹치므로 한글 수사 쪽에서는 「편」을 빼둔다. */
const HANGUL_UNIT_ALT = [...UNIFY_COUNT_UNIT_NOUNS]
  .filter((u) => u !== '편')
  .sort((a, b) => b.length - a.length)
  .join('|');

const HANGUL_NUM_ONLY_RE = new RegExp(`^${HANGUL_NUM_SRC}$`, 'u');
const HANGUL_UNIT_PART_RE = new RegExp(`^(?:${HANGUL_UNIT_ALT})${JOSA_TAIL}$`, 'u');
const HANGUL_GLUED_RE = new RegExp(
  `^${HANGUL_NUM_SRC}(?:${HANGUL_UNIT_ALT})${JOSA_TAIL}$`,
  'u',
);
const HANGUL_PARSE_RE = new RegExp(
  `^(${HANGUL_NUM_SRC})(${HANGUL_UNIT_ALT})${JOSA_TAIL}$`,
  'u',
);

const SINO_DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const SINO_UNIT = { 십: 10, 백: 100, 천: 1000 };
const SINO_BIG = { 만: 10000, 억: 100000000 };

/**
 * 한자어 수사 → 값 (이백오십칠 → 257). 고유어는 표에서 읽는다.
 * @param {string} s
 */
function parseSinoNumeral(s) {
  let total = 0;
  let section = 0;
  let num = 0;
  for (const ch of s) {
    if (ch in SINO_DIGIT) num = SINO_DIGIT[ch];
    else if (ch in SINO_UNIT) {
      section += (num || 1) * SINO_UNIT[ch];
      num = 0;
    } else if (ch in SINO_BIG) {
      section += num;
      total += (section || 1) * SINO_BIG[ch];
      section = 0;
      num = 0;
    }
  }
  return total + section + num;
}

/**
 * @param {string} numeral 고유어 또는 한자어 수사 한 덩어리
 * @returns {number}
 */
function numeralValue(numeral) {
  if (numeral in NATIVE_NUMERAL_VALUE) return NATIVE_NUMERAL_VALUE[numeral];
  return parseSinoNumeral(numeral);
}

/**
 * 한글 수사 + 셈 단위 한 덩어리 — `두명`, `두명을`.
 * @param {string} part
 */
export function isHangulCountGluedPart(part) {
  return HANGUL_GLUED_RE.test(String(part ?? '').replace(/\s+/g, ''));
}

/**
 * 띄움 두 덩어리 — `두` + `명`(`명을`).
 * @param {string} numberPart
 * @param {string} unitPart
 */
export function isHangulCountSpacedPair(numberPart, unitPart) {
  return (
    HANGUL_NUM_ONLY_RE.test(String(numberPart ?? '')) &&
    HANGUL_UNIT_PART_RE.test(String(unitPart ?? ''))
  );
}

/**
 * 공백을 뺀 표면에서 (값, 단위)를 읽는다. 한글 수사 + 셈 단위가 아니면 null.
 * `두 명`·`두명을`·`열여덟가구` → { value, unit }
 * @param {string} surface
 * @returns {{ value: number, unit: string } | null}
 */
export function parseHangulCountValue(surface) {
  const compact = String(surface ?? '').replace(/\s+/g, '');
  const m = compact.match(HANGUL_PARSE_RE);
  if (!m) return null;
  const value = numeralValue(m[1]);
  if (!value) return null;
  return { value, unit: m[2] };
}

/**
 * 숫자 키와 같은 형식의 키 — `두명` → `2명`. 한글 수사가 아니면 null.
 * @param {string} key 공백 없는 키
 * @returns {string | null}
 */
export function canonicalDigitKeyForHangulCount(key) {
  const parsed = parseHangulCountValue(key);
  return parsed ? `${parsed.value}${parsed.unit}` : null;
}

/**
 * 변형 한 개가 한글 수사 + 셈 단위인지 (띄움·붙임 모두).
 * @param {string} variant
 */
export function isHangulCountVariant(variant) {
  return parseHangulCountValue(variant) !== null;
}

/**
 * 변형 한 개가 아라비아 숫자 + 셈 단위인지 (띄움·붙임 모두).
 * @param {string} variant
 */
export function isDigitCountVariant(variant) {
  const compact = String(variant ?? '').replace(/\s+/g, '');
  return GLUED_RE.test(compact);
}

/**
 * 한 클러스터 안에 한글 수사 형태(`두 명`·`두명`)와 숫자 형태(`2명`)가 함께 있는지.
 * @param {string[]} variants
 */
export function hasHangulDigitNumeralMix(variants) {
  const list = variants ?? [];
  return list.some(isHangulCountVariant) && list.some(isDigitCountVariant);
}

/* ───────── 숫자 ───────── */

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

/**
 * 표기 통일 한 항목이 셈 단위명사(18가구·두 명·2명)인지.
 * @param {{ key?: string, variants?: string[] }} cluster
 */
export function isUnifyCountUnitCluster(cluster) {
  const variants = cluster?.variants ?? [];
  if (variants.some((v) => isDigitCountVariant(v) || isHangulCountVariant(v))) {
    return true;
  }
  const key = String(cluster?.key ?? '').replace(/\s+/g, '');
  return isDigitCountUnitKey(key) || isHangulCountGluedPart(key);
}

/**
 * 계열 affix가 셈 단위명사(가구·사람…)이거나, 멤버가 모두 단위명사인지.
 * @param {{
 *   type?: string,
 *   affix?: string,
 *   clusters?: { key?: string, variants?: string[] }[],
 * }} group
 */
export function isUnifyCountUnitGroup(group) {
  if (group?.type === 'count-unit') return true;
  const affix = String(group?.affix ?? '').normalize('NFC');
  if (UNIFY_COUNT_UNIT_NOUNS.includes(affix)) return true;
  if (group?.type !== 'series') return false;
  const clusters = group.clusters ?? [];
  return clusters.length > 0 && clusters.every(isUnifyCountUnitCluster);
}
