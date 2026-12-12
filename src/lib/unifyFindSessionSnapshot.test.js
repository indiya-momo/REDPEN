import { describe, expect, it } from 'vitest';
import {
  buildUnifyFindSessionSnapshot,
  isUnifyFindSessionSnapshot,
  normalizeUnifyFindSessionSnapshot,
  trimUnifyFindSessionSnapshot,
} from './unifyFindSessionSnapshot.js';

describe('unifyFindSessionSnapshot', () => {
  it('build → normalize round-trip keeps list groups', () => {
    const groups = [
      {
        type: 'single',
        clusters: [
          {
            key: 'a|b',
            variants: ['a', 'b'],
            counts: { a: 1, b: 1 },
            totalCount: 2,
            occurrencesByVariant: {
              a: [{ pageNum: 1, index: 0, matchedText: 'a' }],
              b: [{ pageNum: 2, index: 0, matchedText: 'b' }],
            },
          },
        ],
      },
    ];
    const built = buildUnifyFindSessionSnapshot({
      findListGroups: groups,
      clusters: groups[0].clusters,
      hiddenPdfKeys: new Set(['x']),
      registeredVariants: new Map([['a|b', 'a']]),
      preSelected: new Map(),
      itemCount: 1,
      findings: 2,
    });
    expect(isUnifyFindSessionSnapshot(built)).toBe(true);
    const normalized = normalizeUnifyFindSessionSnapshot(built);
    expect(normalized?.findListGroups).toEqual(groups);
    expect(normalized?.hiddenPdfKeys).toEqual(['x']);
    expect(normalized?.registeredVariants).toEqual([['a|b', 'a']]);
  });

  it('trim drops oversized snapshots', () => {
    const huge = {
      searched: true,
      findListGroups: [{ type: 'single', clusters: [] }],
      clusters: [],
      hiddenPdfKeys: [],
      registeredVariants: [],
      preSelected: [],
      itemCount: 0,
      findings: 0,
      pad: 'x'.repeat(2_600_000),
    };
    expect(trimUnifyFindSessionSnapshot(huge)).toBe(null);
  });
});
