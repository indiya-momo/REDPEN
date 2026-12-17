import { describe, expect, it } from 'vitest';
import {
  cutsAtLinebreakBoundary,
  pruneConsistencyHitsCutAtLinebreak,
} from './consistencyLinebreakCutFilter.js';

describe('cutsAtLinebreakBoundary', () => {
  it('시⏎청하는지와 — 앞이 한글+줄바꿈이면 뺀다', () => {
    const text = '시\n청하는지와 다른 말';
    expect(
      cutsAtLinebreakBoundary(
        { index: text.indexOf('청하는지와'), matchedText: '청하는지와' },
        text,
      ),
    ).toBe(true);
  });

  it('받아들⏎이지 — 뒤가 줄바꿈+한글이면 뺀다', () => {
    const text = '그대로 받아들\n이지 못한다';
    expect(
      cutsAtLinebreakBoundary(
        { index: text.indexOf('받아들'), matchedText: '받아들' },
        text,
      ),
    ).toBe(true);
  });

  it('한 줄 안 정상 지적은 남긴다', () => {
    const text = '그대로 받아들이지 못한다';
    expect(
      cutsAtLinebreakBoundary(
        { index: text.indexOf('받아들이지'), matchedText: '받아들이지' },
        text,
      ),
    ).toBe(false);
  });

  it('쪽 첫머리이고 앞 쪽 끝이 한글이면 뺀다', () => {
    expect(
      cutsAtLinebreakBoundary(
        { index: 0, matchedText: '어봤다' },
        '어봤다 다음',
        '앞에서 시',
      ),
    ).toBe(true);
  });
});

describe('pruneConsistencyHitsCutAtLinebreak', () => {
  it('끊긴 조각만 빼고 한 줄 지적은 남긴다', () => {
    const pages = [
      { pageNum: 1, text: '시\n청하는지와\n그대로 받아들이지\n' },
    ];
    const cut = {
      pageNum: 1,
      index: pages[0].text.indexOf('청하는지와'),
      matchedText: '청하는지와',
    };
    const keep = {
      pageNum: 1,
      index: pages[0].text.indexOf('받아들이지'),
      matchedText: '받아들이지',
    };
    const next = pruneConsistencyHitsCutAtLinebreak(
      [{ find: 'x', instances: [cut, keep] }],
      pages,
    );
    expect(next[0].instances).toEqual([keep]);
  });
});
