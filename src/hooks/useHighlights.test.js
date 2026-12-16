import { describe, expect, it } from 'vitest';
import {
  highlightResultSources,
  highlightUsesRoundOval,
} from './useHighlights.js';

describe('highlightResultSources', () => {
  const spelling = [{ category: 'spelling' }];
  const consistency = [{ patternKind: 'auxiliary-verb' }];

  it('all이면 맞춤법·표기 통일 둘 다', () => {
    expect(highlightResultSources('all', spelling, consistency)).toEqual([
      ['spelling', spelling],
      ['consistency', consistency],
    ]);
  });

  it('탭이면 그 쪽만', () => {
    expect(highlightResultSources('spelling', spelling, consistency)).toEqual([
      ['spelling', spelling],
    ]);
    expect(
      highlightResultSources('consistency', spelling, consistency),
    ).toEqual([['consistency', consistency]]);
  });

  it('일관성 탭에서도 수정 리스트·찾기는 그린다', () => {
    const mixed = [
      { category: 'spelling' },
      { category: 'manual' },
      { category: 'manuscript-search' },
    ];
    expect(highlightResultSources('consistency', mixed, consistency)).toEqual([
      ['spelling', [{ category: 'manual' }, { category: 'manuscript-search' }]],
      ['consistency', consistency],
    ]);
  });

  it('찾기 발견은 동그란 하이라이트를 쓴다', () => {
    expect(highlightUsesRoundOval({ category: 'manuscript-search' })).toBe(
      true,
    );
    expect(highlightUsesRoundOval({ category: 'spelling' })).toBe(false);
    expect(highlightUsesRoundOval({ category: 'manual' })).toBe(false);
  });

  it('맞춤법만 돌려도 all 탭에 맞춤법 하이라이트가 남는다', () => {
    expect(highlightResultSources('all', spelling, [])).toEqual([
      ['spelling', spelling],
      ['consistency', []],
    ]);
  });
});
