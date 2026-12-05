export const SPACE_INPUT_PLACEHOLDER = '공백은 ˅로 표시';

export const CONSISTENCY_LITERAL_INPUT_PLACEHOLDER = '고구려,백제,신라,Silla';

/** 직접 작업 항목 찾기 — 여러 단어 · @포함 · -제외 */
export const CONSISTENCY_FIND_INPUT_PLACEHOLDER =
  '고구려, 백제, @시대, -고려';

/** 직접 작업 표기 통일하기 안내 */
export const DIRECT_WORK_UNIFY_HINT =
  '쉼표로 입력하고, 통일할 표기를 눌러 📌 지정(예 조선시대 → 조선 시대 통일)';

/** 직접 작업 항목 찾기 안내 */
export const DIRECT_WORK_FIND_HINT =
  "여러 단어는 ,(쉼표)로 입력하며 @는 공통, -는 제외 사항";

export const DIRECT_WORK_FIND_HINT_EXAMPLE =
  "(예: 고구려,백제,@시대-고려 → '고구려, 백제, 신라시대' 표시, '고려'는 제외됨)";

/** 직접 작업 항목 찾기 — 등록 전 시안 예시 칩 */
export const DIRECT_WORK_FIND_EXAMPLE_CHIPS = [
  { label: '고구려' },
  { label: '백제' },
  { label: '@시대', note: '포함' },
  { label: '-고려', note: '제외' },
];

/** 둘러보기 — 여러 항목 찾기 검색창 샘플 */
export const GUEST_BROWSE_LITERAL_INPUT_PLACEHOLDER = '사람,모모,친구,coat';

export const CONSISTENCY_UNIFY_INPUT_PLACEHOLDER = '조선시대, 조선 시대';

/** 직접 작업 표기 통일하기 — 등록 전 시안 예시 칩 */
export const DIRECT_WORK_UNIFY_EXAMPLE_ENTRIES = [
  { tailWord: '조선시대' },
  { tailWord: '조선 시대' },
];
export const DIRECT_WORK_UNIFY_EXAMPLE_PINNED = '조선 시대';

/** 둘러보기 — 표기 통일하기 검색창 샘플 (첫 항목이 통일형) */
export const GUEST_BROWSE_UNIFY_INPUT_PLACEHOLDER = '붉은 잉크,붉은잉크';

export const CONSISTENCY_PHRASE_SLOT_INPUT_PLACEHOLDER = '@시대';

export const CONSISTENCY_EXCLUDE_INPUT_PLACEHOLDER = '소녀시대';

