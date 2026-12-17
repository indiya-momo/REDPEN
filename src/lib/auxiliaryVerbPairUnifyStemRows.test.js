import { describe, expect, it } from 'vitest';
import { BON_BOJO_LONG_COMPOUND_SPLIT_ID } from './bonBojoRules.js';
import {
  AUX_VERB_PAIR_UNIFY_DIRECTION,
  AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
  AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
} from './auxiliaryVerbPairUnify.js';
import {
  AUX_VERB_PAIR_STEM_MIXED_BADGE,
  auxPairSuffixForSetGroup,
  auxVerbPairStemDictDisplayLemma,
  auxVerbPairStemLabelLinkParts,
  buildAuxVerbPairUnifyStemRows,
  formatAuxVerbPairStemMarkSummary,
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

describe('formatAuxVerbPairStemMarkSummary', () => {
  it('한 가지 표기면 「붙임 N」·합성이면 「합성 N」', () => {
    expect(
      formatAuxVerbPairStemMarkSummary([
        { mark: '붙임', fix: false, instances: [{}, {}] },
      ]),
    ).toBe('붙임 2');
    expect(
      formatAuxVerbPairStemMarkSummary([
        { mark: '합성', fix: false, instances: [{}, {}, {}] },
      ]),
    ).toBe('합성 3');
  });
});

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
  it('엑셀처럼 확인된 어간을 모두 두고, 섞인 어간만 섞임·고칠 쪽이다', () => {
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
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: unify,
    });
    expect(tree.stems.map((s) => [s.label, s.badge, s.rows.reduce((n, r) => n + r.instances.length, 0)])).toEqual([
      ['되다 + 가다', '', 1],
      ['만들다 + 가다', AUX_VERB_PAIR_STEM_MIXED_BADGE, 2],
    ]);
    const mixed = tree.stems.find((s) => s.label === '만들다 + 가다');
    expect(mixed?.unifyToSpace).toBe(false);
    // 붙임 허용(가다) — 섞임이어도 노란 칩(fix) 없음
    expect(mixed?.rows.map((r) => [r.mark, r.fix, r.instances.length])).toEqual([
      ['띄움', false, 1],
      ['붙임', false, 1],
    ]);
    expect(mixed?.rows[0].instances[0].suggestedText).toBe('만들어가시길');
    expect(tree.collapsedStemCount).toBe(0);
  });

  it('붙임 필수 세트는 띄움 칩만 노랗다', () => {
    const set = setGroup('verb-jida', '(아/어) + 지다', [
      confirmed('되어 지', '되다', '지다', { pageNum: 1, index: 1 }),
      confirmed('되어지', '되다', '지다', { pageNum: 2, index: 1 }),
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: [] });
    expect(tree.stems[0].rows.map((r) => [r.mark, r.fix])).toEqual([
      ['띄움', true],
      ['붙임', false],
    ]);
  });

  it('띄움 필수 세트는 붙임 칩만 노랗고 합성은 따로 둔다', () => {
    const set = setGroup('verb-boida', '(아/어) + 보이다', [
      confirmed('예뻐 보이', '예쁘다', '보이다', { pageNum: 1, index: 1 }),
      confirmed('예뻐보이', '예쁘다', '보이다', { pageNum: 2, index: 1 }),
      {
        ...confirmed('굽어보이다', '굽다', '보이다', { pageNum: 3, index: 1 }),
        auxDictSolid: true,
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({ setGroup: set, unifyGroups: [] });
    const pretty = tree.stems.find((s) => s.label === '예쁘다 + 보이다');
    const bent = tree.stems.find((s) => s.label === '굽다 + 보이다');
    expect(pretty?.rows.map((r) => [r.mark, r.fix])).toEqual([
      ['띄움', false],
      ['붙임', true],
    ]);
    expect(bent?.rows.map((r) => [r.mark, r.fix, r.instances.length])).toEqual([
      ['합성', false, 1],
    ]);
  });

  it('있다(허용) 쌍은 합성을 나누고 노란 칩은 없다', () => {
    const set = setGroup('verb-itta', '(아/어) + 있다', [
      {
        ...confirmed('살아있는', '살다', '있다'),
        auxDictSolid: true,
      },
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
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: unify,
    });
    expect(tree.stems[0].unifyToSpace).toBe(true);
    expect(tree.stems[0].badge).toBe(AUX_VERB_PAIR_STEM_MIXED_BADGE);
    expect(tree.stems[0].rows.map((r) => [r.mark, r.fix])).toEqual([
      ['띄움', false],
      ['합성', false],
    ]);
  });

  it('형태소 쌍·등재형이 없으면 표면으로 트리를 열지 않는다', () => {
    const set = setGroup('verb-gada', '(아/어) + 가다', [
      { matchedText: '살펴 가다', pageNum: 1, index: 0 },
      { matchedText: '살펴가다', pageNum: 2, index: 1 },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems).toEqual([]);
  });

  it('같은 등재 합성어는 본용언 원형이 달라도 하나로 합친다', () => {
    const set = setGroup('verb-delda', '(아/어) + 들다', [
      {
        ...confirmed('달려들기', '달리다', '들다', { pageNum: 1, index: 1 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「달려들다」 등재',
      },
      {
        ...confirmed('달려들어', '달려다', '들다', { pageNum: 2, index: 1 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「달려들다」 등재',
      },
      {
        ...confirmed('달려든다', '달다', '들다', { pageNum: 3, index: 1 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「달려들다」 등재',
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems).toHaveLength(1);
    expect(tree.stems[0].label).toBe('달려들다');
    expect(tree.stems[0].rows.map((r) => [r.mark, r.instances.length])).toEqual([
      ['합성', 3],
    ]);
  });

  it('등재 합성어 활용형은 표제어로 합친다', () => {
    const set = setGroup('verb-nada', '(아/어) + 나다', [
      {
        matchedText: '빠져나오는',
        pageNum: 1,
        index: 1,
        auxDictSolid: true,
        tip: '『표준국어대사전』 「빠져나오다」 등재',
      },
      {
        matchedText: '빠져나오려고',
        pageNum: 1,
        index: 10,
        auxDictSolid: true,
        tip: '『표준국어대사전』 「빠져나오다」 등재',
      },
      {
        matchedText: '빠져나오면',
        pageNum: 2,
        index: 1,
        auxDictSolid: true,
        tip: '『표준국어대사전』 「빠져나오다」 등재',
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems.map((s) => s.label)).toEqual(['빠져나오다']);
    expect(tree.stems[0].rows[0].instances).toHaveLength(3);
  });

  it('3음절 복합어 칸도 원형+원형 트리이고 붙임 칩이 노랗다', () => {
    const set = {
      ...setGroup(BON_BOJO_LONG_COMPOUND_SPLIT_ID, '본용언이 3음절 이상 복합어', [
        confirmed('생각해본', '생각하다', '보다'),
        confirmed('생각해 본', '생각하다', '보다'),
      ]),
      auxSplitLongCompound: true,
    };
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems.map((s) => s.label)).toEqual(['생각하다 + 보다']);
    expect(
      tree.stems[0].rows.map((r) => [r.mark, r.fix, r.instances.length]),
    ).toEqual([
      ['띄움', false, 1],
      ['붙임', true, 1],
    ]);
  });

  it('3음절 복합어 칸은 뒤 보조용언 가나다 순이다', () => {
    const set = {
      ...setGroup(BON_BOJO_LONG_COMPOUND_SPLIT_ID, '본용언이 3음절 이상 복합어', [
        confirmed('가보다', '가다', '보다', { pageNum: 1, index: 1 }),
        confirmed('일깨워준다', '일깨우다', '주다', { pageNum: 2, index: 1 }),
        confirmed('생각해간다', '생각하다', '가다', { pageNum: 3, index: 1 }),
        confirmed('사라져간다', '사라지다', '가다', { pageNum: 4, index: 1 }),
      ]),
      auxSplitLongCompound: true,
    };
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems.map((s) => s.label)).toEqual([
      '사라지다 + 가다',
      '생각하다 + 가다',
      '가다 + 보다',
      '일깨우다 + 주다',
    ]);
  });

  it('어간은 가나다 순이고 합성이 있는 어간은 맨 뒤에 둔다', () => {
    const set = setGroup('verb-naeda', '(아/어) + 내다', [
      confirmed('그려 낸', '그리다', '내다', { pageNum: 1, index: 1 }),
      {
        ...confirmed('끌어낸', '끌다', '내다', { pageNum: 2, index: 1 }),
        auxDictSolid: true,
      },
      confirmed('덜어 낸', '덜다', '내다', { pageNum: 3, index: 1 }),
      {
        ...confirmed('담아낸', '담다', '내다', { pageNum: 4, index: 1 }),
        auxDictSolid: true,
      },
      confirmed('만들어 낸', '만들다', '내다', { pageNum: 5, index: 1 }),
      confirmed('만들어낸', '만들다', '내다', { pageNum: 6, index: 1 }),
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems.map((s) => s.label)).toEqual([
      '그리다 + 내다',
      '덜다 + 내다',
      '만들다 + 내다',
      '끌다 + 내다',
      '담다 + 내다',
    ]);
    expect(tree.stems.map((s) => s.hasSolid)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
  });

  it('합성어만 있으면 사전등재형을 표시용으로 둔다', () => {
    const set = setGroup('verb-gada', '(아/어) + 가다', [
      {
        ...confirmed('굴러가', '굴러다', '가다', { pageNum: 1, index: 1 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「굴러가다」 등재',
      },
      {
        ...confirmed('굴러가는', '굴러다', '가다', { pageNum: 1, index: 2 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「굴러가다」 등재',
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems).toHaveLength(1);
    expect(tree.stems[0].label).toBe('굴러가다');
    expect(tree.stems[0].dictLemma).toBe('굴러가다');
    expect(auxVerbPairStemDictDisplayLemma(tree.stems[0])).toBe('굴러가다');
    expect(auxVerbPairStemLabelLinkParts(tree.stems[0])).toEqual({
      word: '굴러가다',
      rest: '',
    });
  });

  it('3음절 복합어 합성어는 쌍과 따로 두고 표제어 전체를 링크로 쓴다', () => {
    const set = {
      ...setGroup(BON_BOJO_LONG_COMPOUND_SPLIT_ID, '본용언이 3음절 이상 복합어', [
        confirmed('생각해본', '생각하다', '보다'),
        {
          ...confirmed('정리해줘', '정리하다', '주다'),
          auxDictSolid: true,
          tip: '『표준국어대사전』 「정리해주다」 등재',
        },
      ]),
      auxSplitLongCompound: true,
    };
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    const solid = tree.stems.find((stem) => stem.label === '정리해주다');
    expect(solid).toBeTruthy();
    expect(solid.rows.map((row) => row.mark)).toEqual(['합성']);
    expect(auxVerbPairStemDictDisplayLemma(solid)).toBe('정리해주다');
    expect(
      auxVerbPairStemLabelLinkParts(solid, { longCompound: true }),
    ).toEqual({ word: '정리해주다', rest: '' });
    expect(tree.stems.some((stem) => stem.label === '생각하다 + 보다')).toBe(
      true,
    );
  });

  it('3음절 복합어 본용언은 사전 링크 칸이다', () => {
    const set = {
      ...setGroup(BON_BOJO_LONG_COMPOUND_SPLIT_ID, '본용언이 3음절 이상 복합어', [
        confirmed('무너져갔다', '무너지다', '가다'),
      ]),
      auxSplitLongCompound: true,
    };
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems[0].label).toBe('무너지다 + 가다');
    expect(
      auxVerbPairStemLabelLinkParts(tree.stems[0], { longCompound: true }),
    ).toEqual({
      word: '무너지다',
      rest: ' + 가다',
    });
  });

  it('일반 세트는 쌍 이름만 둔다', () => {
    expect(
      auxVerbPairStemLabelLinkParts({ label: '그리다 + 내다' }),
    ).toEqual({ plain: '그리다 + 내다' });
  });

  it('띄움·합성이 섞이면 사전등재형은 두되 표시는 쌍 이름이다', () => {
    const set = setGroup('verb-itta', '(아/어) + 있다', [
      confirmed('살아 있을까', '살다', '있다', { pageNum: 1, index: 1 }),
      {
        ...confirmed('살아있는', '살다', '있다', { pageNum: 1, index: 2 }),
        auxDictSolid: true,
        tip: '『표준국어대사전』 「살아있다」 등재',
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems[0].label).toBe('살다 + 있다');
    expect(tree.stems[0].dictLemma).toBe('살아있다');
    expect(auxVerbPairStemDictDisplayLemma(tree.stems[0])).toBe('');
  });

  it('합성어 인스턴스는 합성 줄로 따로 둔다', () => {
    const set = setGroup('verb-juda1', '(아/어) + 주다', [
      confirmed('보여 준다', '보이다', '주다', { pageNum: 1, index: 1 }),
      confirmed('보여준다', '보이다', '주다', { pageNum: 2, index: 1 }),
      {
        ...confirmed('보여준바', '보이다', '주다', { pageNum: 3, index: 1 }),
        auxDictSolid: true,
      },
    ]);
    const tree = buildAuxVerbPairUnifyStemRows({
      setGroup: set,
      unifyGroups: [],
    });
    expect(tree.stems[0].rows.map((r) => [r.mark, r.instances.length])).toEqual([
      ['띄움', 1],
      ['붙임', 1],
      ['합성', 1],
    ]);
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
