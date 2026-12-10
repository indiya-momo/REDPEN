import { describe, expect, it } from 'vitest';
import {
  AUXILIARY_SPACING_BREAKDOWN_TIP,
  countAuxiliaryMatchedSpacingSurfaces,
  formatAuxiliarySpacingBreakdown,
  formatAuxiliarySpacingDualLine,
} from './auxiliaryVerbSpacingSummary.js';

describe('auxiliaryVerbSpacingSummary', () => {
  it('matchedText 공백 여부로 띄움·붙임 건수를 센다', () => {
    expect(
      countAuxiliaryMatchedSpacingSurfaces([
        { matchedText: '들어 온', pageNum: 1, index: 0 },
        { matchedText: '들어온', pageNum: 2, index: 0 },
        { matchedText: '해 보', pageNum: 3, index: 0 },
      ]),
    ).toEqual({ spaced: 2, glued: 1, spacedSolid: 0, gluedSolid: 0 });
    expect(formatAuxiliarySpacingBreakdown({ spaced: 2, glued: 1 })).toBe(
      '띄움 2건 · 붙임 1건',
    );
  });

  it('한쪽만 있으면 해당 칸만', () => {
    expect(formatAuxiliarySpacingBreakdown({ spaced: 3, glued: 0 })).toBe(
      '띄움 3건',
    );
    expect(AUXILIARY_SPACING_BREAKDOWN_TIP.length).toBeGreaterThan(10);
  });

  it('붙임 옆에 합성어 건수가 있으면 I 합성어 N을 붙인다', () => {
    expect(
      formatAuxiliarySpacingDualLine({
        doc: { spaced: 5, glued: 9 },
        match: { spaced: 3, glued: 0 },
      }),
    ).toBe('띄움 3');
    expect(
      formatAuxiliarySpacingDualLine({
        doc: { spaced: 5, glued: 9 },
        match: { spaced: 3, glued: 9, spacedSolid: 1 },
      }),
    ).toBe('띄움 3 - 합성어 1 I 붙임 9');
    expect(
      formatAuxiliarySpacingDualLine({
        match: { spaced: 3, glued: 9, spacedSolid: 1, gluedSolid: 2 },
      }),
    ).toBe('띄움 3 - 합성어 1 I 붙임 9 I 합성어 2');
    expect(
      formatAuxiliarySpacingDualLine({
        match: { spaced: 0, glued: 3, gluedSolid: 2 },
      }),
    ).toBe('붙임 3 I 합성어 2');
    expect(
      formatAuxiliarySpacingDualLine({
        match: { spaced: 0, glued: 11, gluedSolid: 11 },
      }),
    ).toBe('붙임 11 I 합성어 11');
  });
});