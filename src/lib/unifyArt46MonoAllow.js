/**
 * 「한글 맞춤법」 제46항 — 단음절 연이어 나타날 때 원칙 띄움·허용 붙임.
 * UNIFY_SPACED_PART_MIN_HANGUL(2) 가드는 유지하고, 조항 예시·같은 꼴만 띄움 유효로 받음.
 * 뜻 갈림(한번·잘못·또한 등)은 넣지 않음.
 */

/** @type {ReadonlySet<string>} 띄움 표면(정규화 후 `어절 어절`) */
export const UNIFY_ART46_MONO_SPACED_ALLOW = Object.freeze(
  new Set([
    // 조항 해설 예시
    '좀 더',
    '내 것',
    '네 것',
    '한 병',
    '옛 차',
    // ruleExamples: 좀더 큰것. / 이말 저말. / 한잎 두잎.
    '큰 것',
    '이 말',
    '저 말',
    '한 잎',
    '두 잎',
    // 「잘 할」은 제46항 해설 예시가 아님. 사용자 지정 1차(단음절 부사+용언 연이음 같은 꼴). 더할·못할 등은 아직 우회하지 않음.
    '잘 할',
  ]),
);

/**
 * @param {string} spacedVariant 이미 normalizeUnifyVariant 한 띄움 문자열
 * @returns {boolean}
 */
export function isUnifyArt46MonoSpacedAllow(spacedVariant) {
  const v = String(spacedVariant ?? '').trim().replace(/\s+/g, ' ');
  return UNIFY_ART46_MONO_SPACED_ALLOW.has(v);
}
