import { describe, expect, it } from 'vitest';
import { highlightResultSources } from './useHighlights.js';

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

  it('맞춤법만 돌려도 all 탭에 맞춤법 하이라이트가 남는다', () => {
    expect(highlightResultSources('all', spelling, [])).toEqual([
      ['spelling', spelling],
      ['consistency', []],
    ]);
  });
});
