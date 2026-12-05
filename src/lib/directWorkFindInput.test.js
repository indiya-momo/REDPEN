import { describe, expect, it } from 'vitest';
import { classifyDirectWorkFindTokens } from './directWorkFindInput.js';

describe('classifyDirectWorkFindTokens', () => {
  it('쉼표 항목을 찾기·포함·제외로 나눈다', () => {
    expect(
      classifyDirectWorkFindTokens('고구려, 백제, @시대, -소녀시대'),
    ).toEqual({
      literals: ['고구려', '백제'],
      slots: ['@시대'],
      excludes: ['소녀시대'],
    });
  });

  it('빈 값과 하이픈만 있는 항목은 빼 둔다', () => {
    expect(classifyDirectWorkFindTokens('  , -, @시대')).toEqual({
      literals: [],
      slots: ['@시대'],
      excludes: [],
    });
  });
});
