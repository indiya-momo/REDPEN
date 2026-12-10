import { describe, expect, it } from 'vitest';
import { mergePageBoundaryJoinsIntoSpellingResults } from './pageBoundaryJoinCheck.js';

function line(text, y, fontH) {
  return { text, y, fontH };
}

describe('mergePageBoundaryJoinsIntoSpellingResults', () => {
  const pages = [
    {
      pageNum: 1,
      text: '그래서 내자\n',
      joinLines: [line('그래서 내자', 400, 12)],
    },
    {
      pageNum: 2,
      text: '리는 것이\n',
      joinLines: [line('리는 것이', 400, 12)],
    },
  ];
  const rules = [
    { find: '내자리는', replace: '내 자리는', enabled: true },
  ];

  it('does not rewrite page.text', async () => {
    await mergePageBoundaryJoinsIntoSpellingResults(pages, [], rules, {
      confirm: { analyze: () => null },
    });
    expect(pages[0].text).toBe('그래서 내자\n');
    expect(pages[1].text).toBe('리는 것이\n');
  });

  it('does not attach joins when morph tokens are missing', async () => {
    const grouped = await mergePageBoundaryJoinsIntoSpellingResults(
      pages,
      [],
      rules,
      { confirm: { analyze: () => null } },
    );
    expect(grouped.flatMap((g) => g.instances ?? [])).toHaveLength(0);
  });

  it('attaches head and tail instances with per-page highlight ranges', async () => {
    const grouped = await mergePageBoundaryJoinsIntoSpellingResults(
      pages,
      [],
      rules,
      {
        confirm: {
          analyze: () => ({
            surface1to1: true,
            tokens: [{ position: 0, length: 4 }],
          }),
        },
      },
    );
    const insts = grouped.flatMap((g) => g.instances);
    expect(insts).toHaveLength(2);
    const head = insts.find((i) => i.pageBoundaryJoin?.role === 'head');
    const tail = insts.find((i) => i.pageBoundaryJoin?.role === 'tail');
    expect(head.pageNum).toBe(1);
    expect(head.matchedText).toBe('내자리는');
    expect(head.highlightText).toBe('내자');
    expect(pages[0].text.slice(head.highlightIndex, head.highlightIndex + 2)).toBe(
      '내자',
    );
    expect(tail.pageNum).toBe(2);
    expect(tail.highlightText).toBe('리는');
    expect(pages[1].text.slice(tail.highlightIndex, tail.highlightIndex + 2)).toBe(
      '리는',
    );
    expect(head.pageBoundaryJoin.pairId).toBe(tail.pageBoundaryJoin.pairId);
  });
});
