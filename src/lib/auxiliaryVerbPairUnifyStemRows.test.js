import { describe, expect, it } from 'vitest';
import {
  AUX_VERB_PAIR_UNIFY_DIRECTION,
  AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
  AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
} from './auxiliaryVerbPairUnify.js';
import {
  AUX_VERB_PAIR_STEM_MIXED_BADGE,
  auxPairSuffixForSetGroup,
  buildAuxVerbPairUnifyStemRows,
  unifyGroupsForSetGroup,
} from './auxiliaryVerbPairUnifyStemRows.js';

function setGroup(itemId, displayLabel, instances) {
  return {
    patternKind: 'auxiliary-verb',
    bonBojoItemId: itemId,
    groupDisplayLabel: displayLabel,
    label: displayLabel,
    tip: '붙임 허용(제47항)',
    instances,
  };
}

function confirmed(matchedText, main, pair, extra = {}) {
  return {
    matchedText,
    pageNum: 1,
    index: 0,
    auxMainLemma: main,
    auxPairLemma: pair,
    auxPairStatus: '확인',
    ...extra,
  };
}

function unifyGroup(label, direction, instances) {
  return {
    patternKind: AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
    label,
    find: label,
    tip: '통일 권고',
    auxPairUnifyDirection: direction,
    instances,
  };
}

describe('auxPairSuffixForSetGroup / unifyGroupsForSetGroup', () => {
  it('세트 보조용언 접미로 통일 묶음을 고른다', () => {
    const set = setGroup('verb-gada', '(아/어) + 가다', []);
    expect(auxPairSuffixForSetGroup(set)).toBe(' + 가다');
    const unify = [
      unifyGroup('만들다 + 가다', AUX_VERB_PAIR_UNIFY_DIRECTION, []),
      unifyGroup('보이다 + 주다', AUX_VERB_PAIR_UNIFY_DIRECTION, []),
    ];
    expect(unifyGroupsForSetGroup(set, unify).map((g) => g.label)).toEqual([
      '만들다 + 가다',
    ]);
  });
});

describe('buildAuxVerbPairUnifyStemRows', () => {
  it('섞인 어간만 펼치고 뱃지는 섞임이며 붙임 통일 때 띄움이 고칠 쪽이다', () => {
    const set = setGroup('verb-gada', '(아/어) + 가다', [
      confirmed('만들어 가시길', '만들다', '가다', { pageNum: 9, index: 1 }),
      confirmed('만들어가는', '만들다', '가다', { pageNum: 9, index: 2 }),
      confirmed('되어 간다', '되다', '가다', { pageNum: 2, index: 0 }),
    ]);
    const unify = [
      unifyGroup('만들다 + 가다', AUX_VERB_PAIR_UNIFY_DIRECTION, [
        {
          ...confirmed('만들어 가시길', '만들다', '가다', {
            pageNum: 9,
            index: 1,
          }),
          suggestedText: '만들어가시길',
        },
        {
          ...confirmed('만들어가는', '만들다', '가다', { pageNum: 9, index: 2 }),
          suggestedText: '만들어가는',
        },
      ]),
    ];
    const tree = buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: unify });
    expect(tree.stems).toHaveLength(1);
    expect(tree.stems[0]).toMatchObject({
      label: '만들다 + 가다',
      badge: AUX_VERB_PAIR_STEM_MIXED_BADGE,
      unifyToSpace: false,
    });
    expect(tree.stems[0].rows.map((r) => [r.mark, r.fix, r.instances.length])).toEqual([
      ['띄움', true, 1],
      ['붙임', false, 1],
    ]);
    // 붙임 통일 — 고칠(띄움) 칩 대치는 붙임형
    expect(tree.stems[0].rows[0].instances[0].suggestedText).toBe('만들어가시길');
    expect(tree.collapsedStemCount).toBe(1);
  });

  it('있다 쌍은 띄움 통일이라 붙임·합성이 고칠 쪽이다', () => {
    const set = setGroup('verb-itta', '(아/어) + 있다', [
      confirmed('살아있는', '살다', '있다'),
      confirmed('살아 있을까', '살다', '있다'),
    ]);
    const unify = [
      unifyGroup('살다 + 있다', AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE, [
        {
          ...confirmed('살아있는', '살다', '있다'),
          suggestedText: '살아 있는',
          auxDictSolid: true,
        },
        {
          ...confirmed('살아 있을까', '살다', '있다'),
          suggestedText: '살아 있을까',
        },
      ]),
    ];
    const tree = buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: unify });
    expect(tree.stems[0].unifyToSpace).toBe(true);
    expect(tree.stems[0].rows.map((r) => [r.mark, r.fix])).toEqual([
      ['띄움', false],
      ['붙임', true],
    ]);
  });

  it('3음절 복합어 칸 세트는 트리를 비운다', () => {
    const set = {
      ...setGroup('verb-long', '3음절', [
        confirmed('생각해본', '생각하다', '보다'),
        confirmed('생각해 본', '생각하다', '보다'),
      ]),
      auxSplitLongCompound: true,
    };
    const unify = [
      unifyGroup('생각하다 + 보다', AUX_VERB_PAIR_UNIFY_DIRECTION, [
        confirmed('생각해본', '생각하다', '보다'),
        confirmed('생각해 본', '생각하다', '보다'),
      ]),
    ];
    expect(buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: unify })).toEqual({
      stems: [],
      collapsedStemCount: 0,
    });
  });

  it('합성어 인스턴스는 붙임 줄로 합친다', () => {
    const set = setGroup('verb-juda1', '(아/어) + 주다', []);
    const unify = [
      unifyGroup('보이다 + 주다', AUX_VERB_PAIR_UNIFY_DIRECTION, [
        confirmed('보여 준다', '보이다', '주다', { pageNum: 1, index: 1 }),
        confirmed('보여준다', '보이다', '주다', { pageNum: 2, index: 1 }),
        {
          ...confirmed('보여준바', '보이다', '주다', { pageNum: 3, index: 1 }),
          auxDictSolid: true,
        },
      ]),
    ];
    const tree = buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: unify });
    const glued = tree.stems[0].rows.find((r) => r.mark === '붙임');
    expect(glued?.instances).toHaveLength(2);
  });

  it('같은 label 통일 묶음이 여러 개여도 어간 트리 1개로 합치고 쪽:위치:원문 중복을 뺀다', () => {
    const set = setGroup('verb-gada', '(아/어) + 가다', [
      confirmed('만들어 가시길', '만들다', '가다', { pageNum: 9, index: 1 }),
      confirmed('만들어가는', '만들다', '가다', { pageNum: 9, index: 2 }),
    ]);
    const one = [
      {
        ...confirmed('만들어 가시길', '만들다', '가다', {
          pageNum: 9,
          index: 1,
        }),
        suggestedText: '만들어가시길',
      },
      {
        ...confirmed('만들어가는', '만들다', '가다', { pageNum: 9, index: 2 }),
        suggestedText: '만들어가는',
      },
    ];
    const unify = [
      unifyGroup('만들다 + 가다', AUX_VERB_PAIR_UNIFY_DIRECTION, one),
      unifyGroup('만들다 + 가다', AUX_VERB_PAIR_UNIFY_DIRECTION, one),
      unifyGroup('만들다 + 가다', AUX_VERB_PAIR_UNIFY_DIRECTION, [
        ...one,
        {
          ...confirmed('만들어 가시길', '만들다', '가다', {
            pageNum: 9,
            index: 1,
          }),
          suggestedText: '만들어가시길',
        },
      ]),
    ];
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: unify,
    });
    expect(tree.stems).toHaveLength(1);
    expect(tree.stems[0].label).toBe('만들다 + 가다');
    const spaced = tree.stems[0].rows.find((r) => r.mark === '띄움');
    const glued = tree.stems[0].rows.find((r) => r.mark === '붙임');
    expect(spaced?.instances).toHaveLength(1);
    expect(glued?.instances).toHaveLength(1);
  });
});
