import { describe, expect, it } from 'vitest';
import { buildThousandsSeparatorCautionGroups } from './thousandsSeparatorMix.js';

describe('천 단위 쉼표 혼용', () => {
  it('1900개…1,900개 → 묶음 1개', () => {
    const groups = buildThousandsSeparatorCautionGroups([
      { pageNum: 1, text: '1900개 학원, 1,900개 학원' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].find).toBe('1,900');
    expect(groups[0].label).toBe('1,900, 1900');
    expect(groups[0].instances.map((i) => i.matchedText)).toEqual(['1900']);
  });

  it('한 꼴만 있으면 0', () => {
    expect(
      buildThousandsSeparatorCautionGroups([
        { pageNum: 1, text: '1900개 1900개' },
      ]),
    ).toEqual([]);
    expect(
      buildThousandsSeparatorCautionGroups([
        { pageNum: 1, text: '1,900개 1,900개' },
      ]),
    ).toEqual([]);
  });

  it('1900년·3쪽은 제외', () => {
    expect(
      buildThousandsSeparatorCautionGroups([
        { pageNum: 1, text: '1900년 1,900년 3쪽' },
      ]),
    ).toEqual([]);
  });

  it('값이 다르면(1,900과 2000) 0', () => {
    expect(
      buildThousandsSeparatorCautionGroups([
        { pageNum: 1, text: '1,900개와 2000개' },
      ]),
    ).toEqual([]);
  });
});
