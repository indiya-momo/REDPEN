import { describe, expect, it } from 'vitest';
import {
  DIRECT_WORK_FIND_EXAMPLE_CHIPS,
  DIRECT_WORK_FIND_HINT,
  DIRECT_WORK_FIND_HINT_EXAMPLE,
  DIRECT_WORK_UNIFY_HINT,
} from './constants.js';

describe('직접 작업 카드 안내', () => {
  it('표기 통일하기 안내는 📌 지정 예시를 넣는다', () => {
    expect(DIRECT_WORK_UNIFY_HINT).toBe(
      '쉼표로 입력하고, 통일할 표기를 눌러 📌 지정(예 조선시대 → 조선 시대 통일)',
    );
  });

  it('항목 찾기 안내는 쉼표·@·- 예시를 넣는다', () => {
    expect(DIRECT_WORK_FIND_HINT).toBe(
      '여러 단어는 ,(쉼표)로 입력하며 @는 공통, -는 제외 사항',
    );
    expect(DIRECT_WORK_FIND_HINT_EXAMPLE).toBe(
      "(예: 고구려,백제,@시대-고려 → '고구려, 백제, 신라시대' 표시, '고려'는 제외됨)",
    );
  });

  it('등록 전 찾기 예시 칩은 시안과 같다', () => {
    expect(
      DIRECT_WORK_FIND_EXAMPLE_CHIPS.map((chip) => {
        if (!chip.note) return chip.label;
        if (chip.label.startsWith('@')) {
          return `@(${chip.note})${chip.label.slice(1)}`;
        }
        return `${chip.label}(${chip.note})`;
      }),
    ).toEqual(['고구려', '백제', '@(포함)시대', '-고려(제외)']);
  });
});
