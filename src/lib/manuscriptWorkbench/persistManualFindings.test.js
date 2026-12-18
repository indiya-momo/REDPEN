import { describe, expect, it } from 'vitest';
import { addManualFinding } from './addManualFinding.js';
import { countManualInstances } from './findingsSink.js';
import {
  countStoredManualFindings,
  hydrateManualGroups,
  manualFindingsEqual,
  mergeManualFindingsForManuscript,
  normalizeManualFindings,
  removeStoredManualFinding,
  serializeManualGroups,
} from './persistManualFindings.js';

const page = {
  pageNum: 3,
  text: '방문할때면 마음 속',
  visualText: '방문할때면 마음 속',
  items: [],
  itemRefs: [{ start: 0, end: 10, itemIndex: 0 }],
};

describe('persistManualFindings', () => {
  it('정규화는 빈 원문·비숫자를 버린다', () => {
    expect(
      normalizeManualFindings([
        null,
        { pageNum: 1, start: 0, matchedText: '' },
        { pageNum: 'x', start: 0, matchedText: '가' },
        { pageNum: 2, start: 4, matchedText: '할때', replace: '할 때', tip: ' 띄어  ' },
      ]),
    ).toEqual([
      {
        pageNum: 2,
        start: 4,
        end: 6,
        matchedText: '할때',
        replace: '할 때',
        tip: '띄어',
        source: 'manual',
      },
    ]);
  });

  it('그룹 ↔ 저장 행을 왕복한다', () => {
    const groups = addManualFinding(
      [],
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        tip: '띄어쓰기',
        source: 'manual',
      },
      page,
    );
    const stored = serializeManualGroups(groups);
    expect(stored).toEqual([
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        tip: '띄어쓰기',
        source: 'manual',
      },
    ]);
    const restored = hydrateManualGroups(stored);
    expect(countManualInstances(restored)).toBe(1);
    expect(restored[0].find).toBe('할때');
    expect(restored[0].replace).toBe('할 때');
    expect(restored[0].instances[0]).toMatchObject({
      pageNum: 3,
      index: 2,
      matchedText: '할때',
      suggestedText: '할 때',
      manual: true,
    });
    expect(countStoredManualFindings(stored)).toBe(1);
  });

  it('목차 타원 칸을 저장했다가 다시 올린다', () => {
    const groups = addManualFinding(
      [],
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        source: 'manual',
        itemIndexes: [2, 3],
        highlightRound: true,
      },
      page,
    );
    const stored = serializeManualGroups(groups);
    expect(stored[0].itemIndexes).toEqual([2, 3]);
    expect(stored[0].highlightRound).toBe(true);
    const restored = hydrateManualGroups(stored);
    expect(restored[0].instances[0]).toMatchObject({
      itemIndexes: [2, 3],
      highlightRound: true,
    });
  });

  it('①~⑤ 칸 id를 저장한다', () => {
    const groups = addManualFinding(
      [],
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        source: 'manual',
        checkId: 'spelling',
      },
      page,
    );
    const stored = serializeManualGroups(groups);
    expect(stored[0].checkId).toBe('spelling');
    expect(hydrateManualGroups(stored)[0].instances[0].checkId).toBe('spelling');
  });

  it('표기 통일 계열 라벨을 저장한다', () => {
    const groups = addManualFinding(
      [],
      {
        pageNum: 3,
        start: 2,
        end: 4,
        matchedText: '할때',
        replace: '할 때',
        source: 'manual',
        fromUnify: true,
        unifySeriesLabel: '@때',
      },
      page,
    );
    const stored = serializeManualGroups(groups);
    expect(stored[0].unifySeriesLabel).toBe('@때');
    expect(
      hydrateManualGroups(stored)[0].instances[0].unifySeriesLabel,
    ).toBe('@때');
  });

  it('같은 구간은 한 줄만 남긴다', () => {
    const rows = normalizeManualFindings([
      { pageNum: 1, start: 2, matchedText: '할때', replace: '할 때' },
      { pageNum: 1, start: 2, matchedText: '할때', replace: '할때면' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].replace).toBe('할 때');
  });

  it('저장된 한 건을 지운다', () => {
    const next = removeStoredManualFinding(
      [
        { pageNum: 1, start: 2, matchedText: '할때', replace: '할 때' },
        { pageNum: 2, start: 0, matchedText: '마음', replace: '맘' },
      ],
      { pageNum: 1, index: 2 },
    );
    expect(next).toHaveLength(1);
    expect(next[0].matchedText).toBe('마음');
  });

  it('원고를 주면 그 원고 항목만 올리고, 원고 없는 옛 항목은 어느 원고에도 올리지 않는다', () => {
    const saved = [
      { pageNum: 1, start: 0, matchedText: '가', replace: '나', manuscript: 'a.pdf' },
      { pageNum: 1, start: 5, matchedText: '가', replace: '나', manuscript: 'b.pdf' },
      { pageNum: 15, start: 0, matchedText: '맞춰', replace: '맞혀' },
    ];
    expect(countManualInstances(hydrateManualGroups(saved, 'a.pdf'))).toBe(1);
    expect(countManualInstances(hydrateManualGroups(saved, 'b.pdf'))).toBe(1);
    expect(countManualInstances(hydrateManualGroups(saved, 'c.pdf'))).toBe(0);
    expect(countManualInstances(hydrateManualGroups(saved, ''))).toBe(0);
    expect(countManualInstances(hydrateManualGroups(saved))).toBe(3);
  });

  it('저장할 때 이 원고 항목만 바꾸고 다른 원고·옛 항목은 남긴다', () => {
    const saved = [
      { pageNum: 1, start: 0, matchedText: '가', replace: '나', manuscript: 'a.pdf' },
      { pageNum: 2, start: 0, matchedText: '다', replace: '라', manuscript: 'b.pdf' },
      { pageNum: 15, start: 0, matchedText: '맞춰', replace: '맞혀' },
    ];
    const groups = addManualFinding(
      [],
      { pageNum: 3, start: 2, end: 4, matchedText: '할때', replace: '할 때', source: 'manual' },
      page,
    );
    const next = mergeManualFindingsForManuscript(
      saved,
      'a.pdf',
      serializeManualGroups(groups, 'a.pdf'),
    );
    expect(next.map((r) => `${r.manuscript ?? ''}:${r.matchedText}`).sort()).toEqual(
      [':맞춰', 'a.pdf:할때', 'b.pdf:다'].sort(),
    );
  });

  it('원고가 다른 같은 쪽·자리 항목은 따로 지운다', () => {
    const rows = [
      { pageNum: 1, start: 0, matchedText: '가', replace: '나', manuscript: 'a.pdf' },
      { pageNum: 1, start: 0, matchedText: '가', replace: '나', manuscript: 'b.pdf' },
    ];
    const next = removeStoredManualFinding(rows, { ...rows[0] });
    expect(next).toHaveLength(1);
    expect(next[0].manuscript).toBe('b.pdf');
  });

  it('같은 내용이면 equal', () => {
    const a = [{ pageNum: 1, start: 0, matchedText: '가', replace: '나' }];
    expect(manualFindingsEqual(a, [...a])).toBe(true);
    expect(
      manualFindingsEqual(a, [
        { pageNum: 1, start: 0, matchedText: '가', replace: '다' },
      ]),
    ).toBe(false);
  });
});
