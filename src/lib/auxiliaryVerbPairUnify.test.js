import { describe, expect, it } from 'vitest';
import {
  AUX_VERB_PAIR_UNIFY_DIRECTION,
  AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
  AUX_VERB_PAIR_UNIFY_GRADE,
  AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
  appendAuxiliaryVerbPairUnifyGroups,
  buildAuxiliaryVerbPairUnifyGroups,
} from './auxiliaryVerbPairUnify.js';

function auxGroup(instances, extra = {}) {
  return {
    patternKind: 'auxiliary-verb',
    bonBojoItemId: 'verb-juda',
    tip: '붙임 허용(제47항)',
    instances,
    ...extra,
  };
}

function confirmed(matchedText, main, pair) {
  return {
    matchedText,
    pageNum: 1,
    index: 0,
    auxMainLemma: main,
    auxPairLemma: pair,
    auxPairStatus: '확인',
  };
}

describe('buildAuxiliaryVerbPairUnifyGroups', () => {
  it('같은 원형 쌍에 붙임·띄움이 있으면 통일 권고·붙임 통일 묶음을 낸다', () => {
    const groups = [
      auxGroup([
        confirmed('보여준다', '보이다', '주다'),
        confirmed('보여 준다', '보이다', '주다'),
        confirmed('만들어낸', '만들다', '내다'),
      ]),
    ];
    const unify = buildAuxiliaryVerbPairUnifyGroups(groups);
    expect(unify).toHaveLength(1);
    expect(unify[0]).toMatchObject({
      patternKind: AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
      label: '보이다 + 주다',
      tip: AUX_VERB_PAIR_UNIFY_GRADE,
      auxPairUnifyDirection: AUX_VERB_PAIR_UNIFY_DIRECTION,
    });
    expect(unify[0].instances).toHaveLength(2);
    const spaced = unify[0].instances.find((i) => /\s/.test(i.matchedText));
    expect(spaced?.suggestedText).toBe('보여준다');
  });

  it('붙임만 있거나 띄움만 있으면 묶지 않는다', () => {
    const groups = [
      auxGroup([
        confirmed('보여준다', '보이다', '주다'),
        confirmed('만들어 낸', '만들다', '내다'),
      ]),
    ];
    expect(buildAuxiliaryVerbPairUnifyGroups(groups)).toEqual([]);
  });

  it('3음절 복합어 칸은 후보에서 뺀다', () => {
    const groups = [
      auxGroup(
        [
          confirmed('생각해본', '생각하다', '보다'),
          confirmed('생각해 본', '생각하다', '보다'),
        ],
        { auxSplitLongCompound: true },
      ),
      auxGroup([
        confirmed('알려준다', '알리다', '주다'),
        confirmed('알려 준다', '알리다', '주다'),
      ]),
    ];
    const unify = buildAuxiliaryVerbPairUnifyGroups(groups);
    expect(unify.map((g) => g.label)).toEqual(['알리다 + 주다']);
  });

  it('원형 미확인 붙임도 같은 한글의 확인된 띄움이 있으면 그 쌍에 넣는다', () => {
    const groups = [
      auxGroup([
        {
          matchedText: '보여준다',
          auxPairStatus: '분석 없음',
          auxMainLemma: '',
          auxPairLemma: '',
        },
        confirmed('보여 준다', '보이다', '주다'),
      ]),
    ];
    const unify = buildAuxiliaryVerbPairUnifyGroups(groups);
    expect(unify).toHaveLength(1);
    expect(unify[0].label).toBe('보이다 + 주다');
    expect(unify[0].instances).toHaveLength(2);
  });

  it('확인된 쌍이 전혀 없으면 미확인 표면만으로 묶지 않는다', () => {
    const groups = [
      auxGroup([
        {
          matchedText: '보여준다',
          auxPairStatus: '분석 없음',
          auxMainLemma: '',
          auxPairLemma: '',
        },
        {
          matchedText: '보여 준다',
          auxPairStatus: '분석 없음',
          auxMainLemma: '',
          auxPairLemma: '',
        },
      ]),
    ];
    expect(buildAuxiliaryVerbPairUnifyGroups(groups)).toEqual([]);
  });

  it('보조용언 있다 쌍은 띄움 통일(붙임 → 띄움)이다', () => {
    const groups = [
      auxGroup(
        [
          confirmed('살아있는', '살다', '있다'),
          confirmed('살아 있는', '살다', '있다'),
          confirmed('얽혀있다', '얽히다', '있다'),
          confirmed('얽혀 있다', '얽히다', '있다'),
        ],
        { bonBojoItemId: 'verb-itta' },
      ),
      auxGroup([
        confirmed('보여준다', '보이다', '주다'),
        confirmed('보여 준다', '보이다', '주다'),
      ]),
    ];
    const unify = buildAuxiliaryVerbPairUnifyGroups(groups);
    const byLabel = Object.fromEntries(unify.map((g) => [g.label, g]));
    expect(byLabel['살다 + 있다']?.auxPairUnifyDirection).toBe(
      AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
    );
    expect(byLabel['얽히다 + 있다']?.auxPairUnifyDirection).toBe(
      AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
    );
    expect(byLabel['보이다 + 주다']?.auxPairUnifyDirection).toBe(
      AUX_VERB_PAIR_UNIFY_DIRECTION,
    );
    const sal = byLabel['살다 + 있다']?.instances.find(
      (i) => i.matchedText === '살아있는',
    );
    expect(sal?.suggestedText).toBe('살아 있는');
    const eok = byLabel['얽히다 + 있다']?.instances.find(
      (i) => i.matchedText === '얽혀있다',
    );
    expect(eok?.suggestedText).toBe('얽혀 있다');
    const boida = byLabel['보이다 + 주다']?.instances.find(
      (i) => i.matchedText === '보여 준다',
    );
    expect(boida?.suggestedText).toBe('보여준다');
  });
});

describe('appendAuxiliaryVerbPairUnifyGroups', () => {
  it('기존 통일 묶음을 지우고 다시 붙인다', () => {
    const base = [
      auxGroup([
        confirmed('알려준다', '알리다', '주다'),
        confirmed('알려 준다', '알리다', '주다'),
      ]),
      {
        patternKind: AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
        label: '옛것',
        instances: [{ matchedText: 'x' }],
      },
    ];
    const next = appendAuxiliaryVerbPairUnifyGroups(base);
    expect(
      next.filter((g) => g.patternKind === AUX_VERB_PAIR_UNIFY_PATTERN_KIND),
    ).toHaveLength(1);
    expect(next.at(-1)?.label).toBe('알리다 + 주다');
    expect(next.some((g) => g.label === '옛것')).toBe(false);
  });
});
