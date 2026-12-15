import { describe, expect, it } from 'vitest';
import { findLatinAcronymJosaHits } from './latinAcronymJosa.js';

describe('영문 약어 조사', () => {
  it('SNS을 → SNS를, SNS은 → SNS는', () => {
    expect(findLatinAcronymJosaHits('SNS을 사용한')).toEqual([
      expect.objectContaining({
        matchedText: 'SNS을',
        suggestedText: 'SNS를',
      }),
    ]);
    expect(findLatinAcronymJosaHits('SNS은')).toEqual([
      expect.objectContaining({
        matchedText: 'SNS은',
        suggestedText: 'SNS는',
      }),
    ]);
  });

  it('PR을·BBT를·SNS이다·NASA를는 0건', () => {
    expect(findLatinAcronymJosaHits('PR을')).toEqual([]);
    expect(findLatinAcronymJosaHits('BBT를')).toEqual([]);
    expect(findLatinAcronymJosaHits('SNS이다')).toEqual([]);
    expect(findLatinAcronymJosaHits('NASA를')).toEqual([]);
  });
});
