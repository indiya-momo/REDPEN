import { describe, expect, it } from 'vitest';
import {
  formatManualSeriesLabel,
  groupManualListBySeries,
} from './groupManualListBySeries.js';

/** @param {string} find @param {string} replace @param {number} [n] */
function card(find, replace, n = 1) {
  return {
    find,
    replace,
    instances: Array.from({ length: n }, (_, i) => ({
      matchedText: find,
      suggestedText: replace,
      pageNum: 1,
      index: i,
    })),
  };
}

describe('groupManualListBySeries', () => {
  it('같은 뒷말 카드는 @사람으로 묶는다', () => {
    const groups = [
      card('그런 사람', '그런사람', 16),
      card('주변 사람', '주변사람', 3),
      card('고향 사람', '고향사람', 2),
      card('어촌계 사람', '어촌계사람', 2),
      card('업계 사람', '업계사람', 2),
      card('주켄 사람', '주켄사람', 2),
      card('회사 사람', '회사사람', 2),
    ];
    const sections = groupManualListBySeries(groups);
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({
      type: 'series',
      affix: '사람',
      affixType: 'suffix',
      label: '@사람',
    });
    expect(sections[0].groups).toHaveLength(7);
    expect(sections[0].groups[0].find).toBe('그런 사람');
  });

  it('같은 앞말은 경제@로 묶는다', () => {
    const groups = [
      card('경제 상황', '경제상황'),
      card('경제 생활', '경제생활'),
    ];
    const sections = groupManualListBySeries(groups);
    expect(sections[0]).toMatchObject({
      type: 'series',
      label: '경제@',
      affixType: 'prefix',
    });
    expect(sections[0].groups).toHaveLength(2);
  });

  it('카드가 하나면 계열을 만들지 않는다', () => {
    const sections = groupManualListBySeries([
      card('그런 사람', '그런사람', 16),
    ]);
    expect(sections).toEqual([
      { type: 'single', group: expect.objectContaining({ find: '그런 사람' }) },
    ]);
  });

  it('묶이지 않은 카드는 계열 아래에 그대로 둔다', () => {
    const groups = [
      card('그런 사람', '그런사람'),
      card('주변 사람', '주변사람'),
      card('완전 다른말', '완전다른말'),
    ];
    const sections = groupManualListBySeries(groups);
    expect(sections[0].label).toBe('@사람');
    expect(sections[1]).toMatchObject({ type: 'single' });
    expect(sections[1].group.find).toBe('완전 다른말');
  });

  it('접미 표기는 @affix다', () => {
    expect(formatManualSeriesLabel('사람', 'suffix')).toBe('@사람');
    expect(formatManualSeriesLabel('경제', 'prefix')).toBe('경제@');
  });
});
