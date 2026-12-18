import { describe, expect, it } from 'vitest';
import { isBatchimSyllable, shouldSkipMatch } from './matchFilters.js';

const rule = { find: '이예요', requirePrevBatchim: true };
function at(text) {
  const index = text.indexOf('이예요');
  const match = Object.assign(['이예요'], { index });
  return shouldSkipMatch(rule, match, text);
}

describe('「이예요」 받침 뒤만', () => {
  it('받침 판정', () => {
    expect(isBatchimSyllable('월')).toBe(true);
    expect(isBatchimSyllable('아')).toBe(false);
    expect(isBatchimSyllable('A')).toBe(false);
  });
  it('개월이예요는 잡는다', () => {
    expect(at('18개월이예요')).toBe(false);
  });
  it('아이예요·나이예요는 둔다', () => {
    expect(at('우리 아이예요')).toBe(true);
    expect(at('그 나이예요')).toBe(true);
  });
});
