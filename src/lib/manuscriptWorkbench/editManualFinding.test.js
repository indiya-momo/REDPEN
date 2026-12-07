import { describe, expect, it } from 'vitest';
import { addManualFinding } from './addManualFinding.js';
import { countManualInstances } from './findingsSink.js';
import {
  commitEditedManual,
  instanceToEditDraft,
  unifyEditMemo,
} from './editManualFinding.js';

const page = {
  pageNum: 15,
  text: '맞춰 두면',
  visualText: '맞춰 두면',
  items: [],
  itemRefs: [{ start: 0, end: 5, itemIndex: 0 }],
};

function addOnce() {
  return addManualFinding(
    [],
    {
      pageNum: 15,
      start: 0,
      end: 2,
      matchedText: '맞춰',
      replace: '맞혀',
      tip: '',
      source: 'manual',
    },
    page,
  );
}

describe('editManualFinding', () => {
  it('카드에서 입력창 초안을 채운다', () => {
    const groups = addOnce();
    const inst = groups[0].instances[0];
    expect(instanceToEditDraft(inst)).toEqual({
      draft: { pageNum: 15, start: 0, end: 2, matchedText: '맞춰' },
      replace: '맞혀',
      tip: '',
      editingTarget: { pageNum: 15, index: 0 },
    });
  });

  it('빈 카드는 초안이 없다', () => {
    expect(instanceToEditDraft(null)).toBeNull();
    expect(instanceToEditDraft({ pageNum: 1, index: 0, matchedText: '' })).toBeNull();
  });

  it('하이라이트 상자 구간을 원본으로 쓴다', () => {
    expect(
      instanceToEditDraft({
        pageNum: 4,
        index: 10,
        start: 12,
        end: 14,
        matchedText: '가는',
        suggestedText: '가늘다',
        tip: '굵기',
        fromHighlight: true,
      }),
    ).toEqual({
      draft: {
        pageNum: 4,
        start: 12,
        end: 14,
        matchedText: '가는',
        fromHighlight: true,
      },
      replace: '가늘다',
      tip: '굵기',
      editingTarget: { pageNum: 4, index: 10 },
    });
  });

  it('자동 「…」으로 통일 메모는 입력창에 넣지 않는다', () => {
    expect(
      instanceToEditDraft({
        pageNum: 4,
        index: 0,
        start: 0,
        end: 4,
        matchedText: '18 가구',
        suggestedText: '18가구',
        tip: '「18가구」으로 통일',
      })?.tip,
    ).toBe('');
  });

  it('표기 통일 첫 등장 메모는 건수를 넣는다', () => {
    const groups = [
      {
        find: '경제 성장',
        replace: '경제성장',
        fromUnify: true,
        instances: [
          {
            pageNum: 22,
            index: 0,
            matchedText: '경제 성장',
            suggestedText: '경제성장',
            fromUnify: true,
            unifyGroupCount: 10,
          },
          {
            pageNum: 93,
            index: 4,
            matchedText: '경제 성장',
            suggestedText: '경제성장',
            fromUnify: true,
            unifyGroupCount: 10,
          },
        ],
      },
    ];
    expect(unifyEditMemo(groups[0].instances[0], groups)).toBe('표기 통일 10건');
    expect(unifyEditMemo(groups[0].instances[1], groups)).toBe('');
    expect(instanceToEditDraft(groups[0].instances[0], groups)?.tip).toBe(
      '표기 통일 10건',
    );
    expect(instanceToEditDraft(groups[0].instances[1], groups)?.tip).toBe('');
  });

  it('고친 내용으로 그 카드만 덮어쓴다', () => {
    const groups = addOnce();
    const next = commitEditedManual(
      groups,
      { pageNum: 15, index: 0 },
      {
        pageNum: 15,
        start: 0,
        end: 2,
        matchedText: '맞춰',
        replace: '맞추어',
        tip: '표기',
        source: 'manual',
      },
      page,
    );
    expect(countManualInstances(next)).toBe(1);
    expect(next[0].replace).toBe('맞추어');
    expect(next[0].instances[0]).toMatchObject({
      pageNum: 15,
      index: 0,
      suggestedText: '맞추어',
      tip: '표기',
    });
  });

  it('원본을 다른 구간으로 바꾸면 옛 카드는 빠진다', () => {
    const groups = addOnce();
    const next = commitEditedManual(
      groups,
      { pageNum: 15, index: 0 },
      {
        pageNum: 15,
        start: 3,
        end: 5,
        matchedText: '두면',
        replace: '두다',
        source: 'manual',
      },
      page,
    );
    expect(countManualInstances(next)).toBe(1);
    expect(next[0].find).toBe('두면');
    expect(next[0].instances[0].index).toBe(3);
  });

  it('거부되면 목록을 그대로 둔다', () => {
    const groups = addOnce();
    const next = commitEditedManual(
      groups,
      { pageNum: 15, index: 0 },
      {
        pageNum: 15,
        start: 0,
        end: 2,
        matchedText: '맞춰',
        replace: '맞춰',
        source: 'manual',
      },
      page,
    );
    expect(next).toBe(groups);
    expect(next[0].replace).toBe('맞혀');
  });
});
