/**
 * 제목 표기(기호·로마 숫자) 규칙 — 목차와 본문 제목을 견줄 때
 *
 * - 찾을 때: 기호(글자·숫자·빈칸이 아닌 모든 문자 — ●, ★ 등 목록에 없는 것도)는 있어도 되고
 *   없어도 되는 표시. 로마 숫자 Ⅰ(한 글자)와 I(영문)는 같은 것.
 * - 판정할 때: 책 한 권 안에서 표기 방식이 일관되면 일치, 섞여 있으면 소수 쪽만 불일치 예상.
 *
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */

/** @typedef {{ id: string, label: string, chars: string }} NotationKind */

/** @type {NotationKind[]} */
export const SYMBOL_KINDS = [
  { id: 'colon', label: '콜론', chars: ':：;；' },
  { id: 'period', label: '마침표', chars: '.．。' },
  { id: 'comma', label: '쉼표', chars: ',，、' },
  { id: 'question', label: '물음표', chars: '?？' },
  { id: 'exclaim', label: '느낌표', chars: '!！' },
  { id: 'ellipsis', label: '말줄임표', chars: '…' },
  { id: 'middot', label: '가운뎃점', chars: '·ㆍ・•' },
  { id: 'dash', label: '줄표', chars: '—–―‐-' },
  { id: 'tilde', label: '물결표', chars: '~～' },
  { id: 'equals', label: '등호', chars: '=＝' },
  { id: 'quote', label: '따옴표', chars: '‘’“”\'"' },
  { id: 'bracket', label: '괄호', chars: '()[]（）「」『』〈〉《》' },
];

/** @type {NotationKind} */
export const ROMAN_KIND = { id: 'roman', label: '로마 숫자', chars: '' };

const ALL_SYMBOL_CHARS = SYMBOL_KINDS.map((k) => k.chars).join('');

/** 정규식 문자 집합 — 제목 기호 1글자: 글자·숫자·빈칸이 아닌 모든 문자 (u 플래그 필요) */
export const TITLE_SYMBOL_CLASS = String.raw`[^\p{L}\p{N}\s]`;

/** 목록에 없는 기호 — 책 안에서 섞일 때 「기호」로 묶어 알린다 */
export const OTHER_SYMBOL_KIND = { id: 'other', label: '기호', chars: '' };

const SYMBOL_RE = new RegExp(TITLE_SYMBOL_CLASS, 'gu');

/** 같은 기호가 2개 이상 이어진 덩어리 */
const SYMBOL_RUN_RE = /([^\p{L}\p{N}\s])\1+/gu;

/**
 * 내용으로 보는 기호 덩어리인가 — 목록에 없는 같은 기호 2개 이상(○○○, ★★).
 * 문장부호 반복(…, --, ··)은 내용이 아니다.
 * @param {string} run
 */
export function isContentSymbolRun(run) {
  return /^([^\p{L}\p{N}\s])\1+$/u.test(run) && !ALL_SYMBOL_CHARS.includes(run[0]);
}

/** 유니코드 로마 숫자 → 영문자 로마 숫자 */
/** @type {Record<string, string>} */
export const UNICODE_ROMAN_TO_ASCII = {
  'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI',
  'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X', 'Ⅺ': 'XI', 'Ⅻ': 'XII',
  'Ⅼ': 'L', 'Ⅽ': 'C', 'Ⅾ': 'D', 'Ⅿ': 'M',
};

/** 로마 숫자 한 덩어리 — 한 글자 로마 숫자, 또는 앞뒤가 영문자가 아닌 IVX… */
const ROMAN_TOKEN_RE = /[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫⅬⅭⅮⅯ]+|(?<![A-Za-z])[IVXLCDM]+(?![A-Za-z])/gu;

/**
 * @param {string} s
 */
export function romanToAscii(s) {
  return [...String(s ?? '')].map((c) => UNICODE_ROMAN_TO_ASCII[c] ?? c).join('');
}

/**
 * 표기 무시 비교 열쇠 — 기호를 빼고 로마 숫자를 영문으로, 띄어쓰기·줄바꿈은 한 칸으로.
 * (띄어쓰기 차이는 남긴다: 「보여 준다」≠「보여준다」)
 * @param {string} s
 */
export function titleNotationKey(s) {
  // ㆍ(U+318D)는 유니코드에서 한글 낱자(글자)로 분류돼 기호 정리에서 빠지므로 가운뎃점으로 바꿔 둔다
  const text = String(s ?? '').replace(/[ㆍ・•]/g, '·');
  // 내용 기호 덩어리(○○○)는 남기고 나머지 기호는 빈칸으로
  let out = '';
  let last = 0;
  for (const m of text.matchAll(SYMBOL_RUN_RE)) {
    if (!isContentSymbolRun(m[0])) continue;
    out += `${text.slice(last, m.index).replace(SYMBOL_RE, ' ')} ${m[0]} `;
    last = (m.index ?? 0) + m[0].length;
  }
  out += text.slice(last).replace(SYMBOL_RE, ' ');
  return romanToAscii(out)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 표기·띄어쓰기 모두 무시한 열쇠 — 「제목만 있는 줄인가」 판단용
 * @param {string} s
 */
export function titleLooseKey(s) {
  return titleNotationKey(s).replace(/\s+/g, '');
}

/**
 * 한 종류 표기의 모양 — 기호면 그 기호들, 로마 숫자면 U(Ⅰ)/A(I) 순서
 * @param {string} s
 * @param {NotationKind} kind
 */
export function notationSignature(s, kind) {
  const text = String(s ?? '');
  if (kind.id === ROMAN_KIND.id) {
    return [...text.matchAll(ROMAN_TOKEN_RE)]
      .map((m) => (/^[IVXLCDM]+$/.test(m[0]) ? 'A' : 'U'))
      .join('');
  }
  if (kind.id === OTHER_SYMBOL_KIND.id) {
    return [...text]
      .filter((c) => /[^\p{L}\p{N}\s]/u.test(c) && !ALL_SYMBOL_CHARS.includes(c))
      .join('');
  }
  if (kind.id === 'middot') {
    // 가운뎃점 글자는 종류가 달라도(·ㆍ・•) 같은 표기로 센다
    return [...text].filter((c) => kind.chars.includes(c)).map(() => '·').join('');
  }
  return [...text].filter((c) => kind.chars.includes(c)).join('');
}

/** 글자 바로 뒤에 붙은 각주 번호: 1) · 위첨자 숫자 · 별표 */
const BODY_FOOTNOTE_MARK_RE =
  /(?<=[가-힣A-Za-z])(?:\d{1,2}\)|[¹²³⁴⁵⁶⁷⁸⁹⁰]+|\*{1,3})(?=\s|$)/gu;

/**
 * 본문 제목에서 각주 번호만 뺀다. 줄 앞 번호(「2) 제목」)는 글자 뒤가 아니라 그대로 둔다.
 * @param {string} text
 */
export function stripBodyFootnoteMarks(text) {
  return String(text ?? '').replace(BODY_FOOTNOTE_MARK_RE, '');
}

/**
 * 책 한 권 단위 일관성 — 기호·로마 숫자 종류별로 「목차 → 본문」 표기 방식을 모아
 * 다수 방식은 일치로 두고, 소수 방식만 불일치 예상으로 바꾼다.
 * 방식이 하나뿐이거나 1위가 동률이면 아무것도 바꾸지 않는다.
 *
 * @template {{
 *   label: string,
 *   tocStatus: string,
 *   instances: { matchedText: string }[],
 *   tocMismatchReason?: string,
 *   tocNotationLabel?: string,
 *   tocAdvice?: string,
 * }} G
 * @param {G[]} groups
 * @returns {Map<G, NotationKind>} 불일치로 바꿔야 할 항목과 그 표기 종류
 */
/**
 * 본문 제목 양끝에 딸려 온 장식·잘못 붙은 기호를 떼어 낸다.
 * 목차 제목 양끝에 있는 기호 종류만 남긴다(예: 「…필요해요!♥」의 ♥, 「…무엇인가?‘」의 ‘).
 * @param {string} body
 * @param {string} tocLabel
 */
function trimBodyEdgeNoise(body, tocLabel) {
  const sym = /[^\p{L}\p{N}\s]/u;
  const toc = String(tocLabel ?? '').trim();
  const tocLead = (toc.match(/^[^\p{L}\p{N}\s]+/u) ?? [''])[0];
  const tocTrail = (toc.match(/[^\p{L}\p{N}\s]+$/u) ?? [''])[0];
  const chars = [...String(body ?? '').trim()];
  while (chars.length && sym.test(chars[0]) && !tocLead.includes(chars[0])) {
    chars.shift();
  }
  while (
    chars.length &&
    sym.test(chars[chars.length - 1]) &&
    !tocTrail.includes(chars[chars.length - 1])
  ) {
    chars.pop();
  }
  return chars.join('').trim();
}

export function findNotationOutliers(groups) {
  /** @type {Map<G, NotationKind>} */
  const outliers = new Map();
  for (const kind of [...SYMBOL_KINDS, OTHER_SYMBOL_KIND, ROMAN_KIND]) {
    /** @type {{ group: G, way: string }[]} */
    const votes = [];
    for (const group of groups) {
      if (group.tocStatus !== 'match') continue;
      // 목차 뒷부분(날짜 괄호 등)이 본문에 통째로 없는 항목은 표기 방식이 아니므로 세지 않는다
      if (group.tocAdvice === 'suffix') continue;
      const rawBody = group.instances[0]?.matchedText;
      if (rawBody == null) continue;
      // 본문 제목의 각주 번호(「…1) 총량」)는 표기 방식이 아니다
      const body = trimBodyEdgeNoise(
        stripBodyFootnoteMarks(rawBody),
        group.label,
      );
      const toc = notationSignature(group.label, kind);
      const found = notationSignature(body, kind);
      if (!toc && !found) continue;
      votes.push({ group, way: toc === found ? '=' : `${toc}→${found}` });
    }
    /** @type {Map<string, number>} */
    const counts = new Map();
    for (const v of votes) counts.set(v.way, (counts.get(v.way) ?? 0) + 1);
    if (counts.size < 2) continue;
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked[0][1] === ranked[1][1]) continue;
    const majority = ranked[0][0];
    for (const v of votes) {
      if (v.way !== majority && !outliers.has(v.group)) {
        outliers.set(v.group, kind);
      }
    }
  }
  return outliers;
}
