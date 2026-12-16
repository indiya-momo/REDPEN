/**
 * 제목 표기(기호·로마 숫자) 규칙 — 목차와 본문 제목을 견줄 때
 *
 * - 찾을 때: 기호는 있어도 되고 없어도 되는 표시. 로마 숫자 Ⅰ(한 글자)와 I(영문)는 같은 것.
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

/** 정규식 문자 집합 — 제목 기호 1글자 (집합 안 특수문자 `\ ] [ ^ -` 이스케이프) */
export const TITLE_SYMBOL_CLASS = `[${[...ALL_SYMBOL_CHARS]
  .map((c) => (/[\\\]\[^-]/.test(c) ? `\\${c}` : c))
  .join('')}]`;

const SYMBOL_RE = new RegExp(TITLE_SYMBOL_CLASS, 'gu');

/** @type {Record<string, string>} */
const UNICODE_ROMAN_TO_ASCII = {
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
  return romanToAscii(String(s ?? '').replace(SYMBOL_RE, ' '))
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
  return [...text].filter((c) => kind.chars.includes(c)).join('');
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
 * }} G
 * @param {G[]} groups
 * @returns {Map<G, NotationKind>} 불일치로 바꿔야 할 항목과 그 표기 종류
 */
export function findNotationOutliers(groups) {
  /** @type {Map<G, NotationKind>} */
  const outliers = new Map();
  for (const kind of [...SYMBOL_KINDS, ROMAN_KIND]) {
    /** @type {{ group: G, way: string }[]} */
    const votes = [];
    for (const group of groups) {
      if (group.tocStatus !== 'match') continue;
      const body = group.instances[0]?.matchedText;
      if (body == null) continue;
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
