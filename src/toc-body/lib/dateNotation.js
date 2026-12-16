/**
 * 날짜 표기 규칙 — 목차와 본문의 날짜가 「형식만」 다른지 가린다.
 *
 * 예: 목차 「(2008년 10월 11일)」 ↔ 본문 「2008. 10. 11.」 → 같은 날짜, 형식만 다름.
 * 날짜 값(연·월·일)이 같으면 형식 다름, 값이 다르면 다른 날짜로 본다.
 *
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */

/** @typedef {{ y: number, m: number, d: number }} DateValue */

/**
 * 연·월·일 날짜 하나 — 「2008년 10월 11일」, 「2008. 10. 11.」, 「2008.10.11」, 「2008-10-11」, 「2008/10/11」
 * 앞뒤가 다른 숫자에 붙어 있으면 날짜로 보지 않는다.
 */
const DATE_SOURCE =
  '(?<![0-9０-９])([12][0-9]{3})\\s*(?:년\\s*|[.．\\-/]\\s*)([0-9]{1,2})\\s*(?:월\\s*|[.．\\-/]\\s*)([0-9]{1,2})(?:\\s*일|\\s*[.．])?(?![0-9０-９])';

/** @returns {RegExp} */
function dateRegex() {
  return new RegExp(DATE_SOURCE, 'gu');
}

/**
 * @param {RegExpExecArray} m
 * @returns {DateValue | null}
 */
function toValue(m) {
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/**
 * 글 안의 날짜를 모두 찾는다.
 * @param {string} text
 * @returns {{ value: DateValue, text: string, index: number }[]}
 */
export function findDates(text) {
  const out = [];
  const re = dateRegex();
  let m;
  while ((m = re.exec(String(text ?? ''))) !== null) {
    const value = toValue(m);
    if (value) out.push({ value, text: m[0].trim(), index: m.index });
  }
  return out;
}

/**
 * 목차 제목 끝에 괄호로 붙은 날짜를 떼어 낸다 — 「미안하다(2008년 10월 11일)」 → 제목 「미안하다」 + 「(2008년 10월 11일)」.
 * 괄호 안에 날짜가 없으면 null.
 * @param {string} title
 * @returns {{ head: string, tail: string } | null}
 */
export function splitTrailingDateBracket(title) {
  const m = /^(.*?\S)\s*([(（][^()（）]*[)）])\s*$/u.exec(String(title ?? ''));
  if (!m) return null;
  if (!findDates(m[2]).length) return null;
  return { head: m[1], tail: m[2] };
}

/**
 * 목차 쪽 덧붙은 말(날짜 포함)이 본문 쪽에 「날짜 형식만 다르게」 있는지 본다.
 *
 * - 덧붙은 말의 날짜와 값이 같은 날짜가 본문 쪽에 있어야 하고,
 * - 날짜 말고 남은 낱말(예: 「주간동아」)도 본문 쪽에 있어야 한다.
 *
 * @param {string} tocTail 목차 덧붙은 말 — 예: 「(2001년 1월 11일 주간동아)」
 * @param {string} pageText 본문 쪽 글
 * @returns {{ body: string } | null} 본문 날짜 표기, 없으면 null
 */
export function findSameDateOtherFormat(tocTail, pageText) {
  const tocDates = findDates(tocTail);
  if (tocDates.length !== 1) return null;
  const want = tocDates[0].value;
  const hit = findDates(pageText).find(
    (d) => d.value.y === want.y && d.value.m === want.m && d.value.d === want.d,
  );
  if (!hit) return null;
  const compact = (s) => String(s).replace(/\s+/gu, '');
  const rest = tocTail
    .replace(tocDates[0].text, ' ')
    .replace(/[()（）]/gu, ' ')
    .split(/\s+/u)
    .filter(Boolean);
  const page = compact(pageText);
  if (!rest.every((w) => page.includes(compact(w)))) return null;
  return { body: hit.text };
}
