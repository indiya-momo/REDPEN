import { describe, expect, it } from 'vitest';
import { findJiAnhaSpacingHits } from './jiAnhaSpacing.js';

describe('-지 않다 띄어쓰기', () => {
  it('당연하지않나요 → 1건, 못지않게·머지않아·이미 띈 하지 않다는 0건', () => {
    expect(findJiAnhaSpacingHits('당연하지않나요')).toEqual([
      expect.objectContaining({
        matchedText: '하지않',
        suggestedText: '하지 않',
      }),
    ]);
    expect(findJiAnhaSpacingHits('못지않게')).toEqual([]);
    expect(findJiAnhaSpacingHits('머지않아')).toEqual([]);
    expect(findJiAnhaSpacingHits('하지 않다')).toEqual([]);
  });
});
