import { describe, expect, it } from 'vitest';
import {
  BAREUN_ANALYZE_MAX_CHARS,
  parseBareunAnalyzeBody,
} from './contract.js';

describe('parseBareunAnalyzeBody', () => {
  it('한 문장이 상한을 넘으면 TOO_LONG', () => {
    const text = '가'.repeat(BAREUN_ANALYZE_MAX_CHARS + 1);
    expect(parseBareunAnalyzeBody({ text })).toEqual({
      error: 'BAREUN_TEXT_TOO_LONG',
    });
  });

  it('상한 이하면 통과', () => {
    expect(parseBareunAnalyzeBody({ text: '살펴 줄' })).toEqual({
      texts: ['살펴 줄'],
    });
  });
});
