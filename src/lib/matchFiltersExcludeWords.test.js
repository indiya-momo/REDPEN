import { describe, expect, it } from 'vitest';
import { isInsideExcludedWord } from './matchFilters.js';
describe('excludeWords', () => {
  it('피곤했 안의 곤했은 뺀다, 깜박이다 전체는 뺀다, 다른 말은 남긴다', () => {
    const t = '피곤했을 것이다';
    expect(isInsideExcludedWord(t, 1, 2, ['피곤'])).toBe(true);
    expect(isInsideExcludedWord('깜박이다', 0, 3, ['깜박이다'])).toBe(true);
    expect(isInsideExcludedWord('가곤했다', 1, 2, ['피곤'])).toBe(false);
  });
});
