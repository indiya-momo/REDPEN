import { describe, expect, it } from 'vitest';
import {
  instancesHighlightTogether,
  mergeAuxiliaryResultsByBonBojoItem,
  mergeAuxiliaryZeroFindByItem,
  mergeConsistencyZeroFindGroups,
  pruneAuxiliaryOverlappingNonAeoSpacing,
  pruneAuxiliarySpaceRequiredCorrectInstances,
  sortConsistencyGroupedResults,
} from './checkResultUtils.js';
import { ruleDisplayLabel } from './regexFromFind.js';
import {
  BON_BOJO_DIRECTION_TIP,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
} from './bonBojoRules.js';

describe('instancesHighlightTogether', () => {
  it('찾기와 수정 리스트가 같은 자리를 가리키면 같다', () => {
    const search = {
      pageNum: 213,
      index: 10,
      find: '미국 경제',
      replace: '',
      matchedText: '미국 경제',
    };
    const manual = {
      pageNum: 213,
      index: 10,
      find: '미국 경제',
      replace: '미국경제',
      matchedText: '미국 경제',
    };
    expect(instancesHighlightTogether(search, manual)).toBe(true);
  });

  it('다른 쪽이면 아니다', () => {
    expect(
      instancesHighlightTogether(
        { pageNum: 1, index: 0, find: '가', replace: '', matchedText: '가' },
        { pageNum: 2, index: 0, find: '가', replace: '', matchedText: '가' },
      ),
    ).toBe(false);
  });
});

describe('mergeConsistencyZeroFindGroups', () => {
  it('adds empty groups for enabled compound-find and phrase-slot rules', () => {
    const rules = [
      {
        enabled: true,
        find: '(?<=^|[^\\p{L}\\p{N}])경제',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'compound-find',
        tailWord: '경제',
        label: '경제',
      },
      {
        enabled: true,
        find: '(?<=^|[^\\p{L}\\p{N}])@시대',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'phrase-slot-find',
        tailWord: '@시대',
        label: '@시대',
      },
      {
        enabled: true,
        find: 'verb',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'auxiliary-verb',
        tailWord: '하다',
      },
    ];

    const merged = mergeConsistencyZeroFindGroups([], rules);
    expect(merged).toHaveLength(2);
    expect(merged.every((g) => g.instances.length === 0)).toBe(true);
    expect(merged.map((g) => g.label)).toEqual(['경제', '@시대']);
  });

  it('본용언+보조용언은 사용자 등록 일관성 찾기 뒤에 정렬', () => {
    const auxRule = {
      enabled: true,
      find: 'F-aux',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      tailWord: '켜 본',
      label: '본(-아/어) + 보다',
    };
    const literalRule = {
      enabled: true,
      find: 'F-lit',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'compound-find',
      tailWord: '붉은 표시',
      label: '붉은 표시',
    };
    const merged = mergeConsistencyZeroFindGroups([], [auxRule, literalRule]);
    expect(merged.map((g) => g.label)).toEqual([ruleDisplayLabel(literalRule)]);
  });

  it('페이지 번호와 무관하게 일관성 찾기가 본조보다 앞에 온다', () => {
    const literalRule = {
      enabled: true,
      find: 'F-lit',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'compound-find',
      tailWord: '붉은 표시',
      label: '붉은 표시',
    };
    const auxRule = {
      enabled: true,
      find: 'F-aux',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      tailWord: '켜 본',
      label: '본(-아/어) + 보다',
    };
    const existing = [
      {
        find: 'F-aux',
        replace: '$0',
        label: ruleDisplayLabel(auxRule),
        category: 'consistency',
        patternKind: 'auxiliary-verb',
        instances: [
          {
            find: 'F-aux',
            replace: '$0',
            matchedText: '켜 본',
            suggestedText: '켜 본',
            pageNum: 1,
            index: 0,
          },
        ],
      },
      {
        find: 'F-lit',
        replace: '$0',
        label: ruleDisplayLabel(literalRule),
        category: 'consistency',
        patternKind: 'compound-find',
        instances: [
          {
            find: 'F-lit',
            replace: '$0',
            matchedText: '붉은 표시',
            suggestedText: '붉은 표시',
            pageNum: 99,
            index: 0,
          },
        ],
      },
    ];
    const merged = mergeConsistencyZeroFindGroups(existing, [literalRule, auxRule]);
    expect(merged.map((g) => g.patternKind)).toEqual([
      'compound-find',
      'auxiliary-verb',
    ]);
  });

  it('mergeAuxiliaryResultsByBonBojoItem — stem별 줄을 11항목으로 묶는다', () => {
    const groups = [
      {
        find: 'a1',
        replace: '$0',
        label: '고˅있 본(-아/어) + 있다',
        patternKind: 'auxiliary-verb',
        tailWord: '고 있',
        groupDisplayLabel: '본(-아/어) + 있다',
        instances: [{ pageNum: 1, index: 1, matchedText: 'x', suggestedText: 'x', find: 'a1', replace: '$0' }],
      },
      {
        find: 'a2',
        replace: '$0',
        label: '아˅있 본(-아/어) + 있다',
        patternKind: 'auxiliary-verb',
        tailWord: '아 있',
        groupDisplayLabel: '본(-아/어) + 있다',
        instances: [{ pageNum: 2, index: 2, matchedText: 'y', suggestedText: 'y', find: 'a2', replace: '$0' }],
      },
    ];
    const merged = mergeAuxiliaryResultsByBonBojoItem(groups);
    expect(merged).toHaveLength(1);
    expect(merged[0].groupDisplayLabel).toBe('본(-아/어) + 있다');
    expect(merged[0].instances).toHaveLength(2);
    expect(merged[0].tailWord).toBeUndefined();
  });

  it('mergeAuxiliaryResultsByBonBojoItem — 방향 tip을 채운다', () => {
    const merged = mergeAuxiliaryResultsByBonBojoItem([
      {
        find: '되어 지다',
        replace: '$0',
        label: '(아/어) + 지다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-jida',
        groupDisplayLabel: '(아/어) + 지다',
        instances: [
          {
            pageNum: 1,
            index: 1,
            matchedText: '되어 지다',
            suggestedText: '되어지다',
            find: '되어 지다',
            replace: '$0',
          },
        ],
      },
    ]);
    expect(merged[0].tip).toBe(BON_BOJO_DIRECTION_TIP.glue);
  });

  it('pruneAuxiliaryOverlappingNonAeoSpacing — pageTexts 없으면 그대로', () => {
    const groups = [
      {
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-oda',
        instances: [
          { pageNum: 57, index: 0, matchedText: '치고들어와' },
        ],
      },
    ];
    expect(pruneAuxiliaryOverlappingNonAeoSpacing(groups)).toEqual(groups);
    expect(pruneAuxiliaryOverlappingNonAeoSpacing(groups, [])).toEqual(groups);
  });

  it('pruneAuxiliarySpaceRequiredCorrectInstances — 이미 띄운 말다 건은 제거', () => {
    const pruned = pruneAuxiliarySpaceRequiredCorrectInstances([
      {
        find: '지 말',
        replace: '$0',
        label: '(-지/게/고) + 말다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-malda',
        groupDisplayLabel: '(-지/게/고) + 말다',
        instances: [
          {
            pageNum: 1,
            index: 10,
            matchedText: '뛰지 말고',
            suggestedText: '뛰지 말고',
            find: '지 말',
            replace: '$0',
          },
          {
            pageNum: 32,
            index: 5,
            matchedText: '뛰지말라',
            suggestedText: '뛰지 말라',
            find: '지 말',
            replace: '$0',
          },
        ],
      },
    ]);
    expect(pruned).toHaveLength(1);
    expect(pruned[0].instances).toHaveLength(1);
    expect(pruned[0].instances[0].matchedText).toBe('뛰지말라');
  });

  it('pruneAuxiliarySpaceRequiredCorrectInstances — 붙임 필수는 띄운 것만', () => {
    const pruned = pruneAuxiliarySpaceRequiredCorrectInstances([
      {
        find: '어 지',
        replace: '$0',
        label: '(아/어) + 지다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-jida',
        groupDisplayLabel: '(아/어) + 지다',
        instances: [
          {
            pageNum: 1,
            index: 10,
            matchedText: '만들어 지',
            suggestedText: '만들어 지',
            find: '어 지',
            replace: '$0',
          },
          {
            pageNum: 2,
            index: 5,
            matchedText: '만들어지',
            suggestedText: '만들어 지',
            find: '어 지',
            replace: '$0',
          },
        ],
      },
    ]);
    expect(pruned).toHaveLength(1);
    expect(pruned[0].instances).toHaveLength(1);
    expect(pruned[0].instances[0].matchedText).toBe('만들어 지');
  });

  it('pruneAuxiliarySpaceRequiredCorrectInstances — 띄움 등재 합성어는 뺀다', () => {
    const pruned = pruneAuxiliarySpaceRequiredCorrectInstances([
      {
        find: '어 보이',
        replace: '$0',
        label: '(아/어) + 보이다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-boida',
        groupDisplayLabel: '(아/어) + 보이다',
        instances: [
          {
            pageNum: 1,
            index: 10,
            matchedText: '굽어보이다',
            suggestedText: '굽어 보이다',
            auxDictSolid: true,
            find: '어 보이',
            replace: '$0',
          },
          {
            pageNum: 2,
            index: 5,
            matchedText: '해보이는',
            suggestedText: '해 보이는',
            find: '해 보이',
            replace: '$0',
          },
        ],
      },
    ]);
    expect(pruned).toHaveLength(1);
    expect(pruned[0].instances).toHaveLength(1);
    expect(pruned[0].instances[0].matchedText).toBe('해보이는');
  });

  it('mergeAuxiliaryResultsByBonBojoItem — 말다 1차·비아어 줄을 itemId로 한 줄·중복 건 제거', () => {
    const groups = [
      {
        find: '지 말',
        replace: '$0',
        label: '(-지/게/고) + 말다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-malda',
        groupDisplayLabel: '(-지/게/고) + 말다',
        instances: [
          {
            pageNum: 1,
            index: 10,
            matchedText: '뛰지 말고',
            suggestedText: '뛰지 말고',
            find: '지 말',
            replace: '$0',
          },
          {
            pageNum: 32,
            index: 5,
            matchedText: '뛰지말라',
            suggestedText: '뛰지 말라',
            find: '지 말',
            replace: '$0',
          },
        ],
      },
      {
        find: 'auxiliary:non-aeo:verb-malda',
        replace: '$0',
        label: '(-지/게/고) + 말다',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-malda',
        groupDisplayLabel: '(-지/게/고) + 말다',
        auxNonAeoSpace: true,
        instances: [
          {
            pageNum: 32,
            index: 5,
            matchedText: '뛰지말라',
            suggestedText: '뛰지 말라',
            find: 'auxiliary:non-aeo:verb-malda',
            replace: '뛰지 말라',
            auxNonAeoSpace: true,
          },
        ],
      },
    ];
    const merged = mergeAuxiliaryResultsByBonBojoItem(groups);
    expect(merged).toHaveLength(1);
    expect(merged[0].instances).toHaveLength(2);
  });

  it('mergeAuxiliaryZeroFindByItem — 본+보 0건 줄은 목록에서 제외', () => {
    const oda = {
      enabled: true,
      find: 'F-oda',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      tailWord: '해 왔',
      label: '(아/어) + 오다',
      bonBojoItemId: 'verb-oda',
    };
    const naeda = {
      enabled: true,
      find: 'F-nae',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      tailWord: '어 내',
      label: '(아/어) + 내다',
      bonBojoItemId: 'verb-naeda',
    };
    const withHits = mergeAuxiliaryResultsByBonBojoItem([
      {
        find: 'F-nae',
        replace: '$0',
        label: '(아/어) + 내다',
        patternKind: 'auxiliary-verb',
        groupDisplayLabel: '(아/어) + 내다',
        instances: [
          {
            find: 'F-nae',
            replace: '$0',
            matchedText: '어 내',
            suggestedText: '어 내',
            pageNum: 50,
            index: 0,
          },
        ],
      },
      {
        find: 'F-oda',
        replace: '$0',
        label: '(아/어) + 오다',
        patternKind: 'auxiliary-verb',
        groupDisplayLabel: '(아/어) + 오다',
        instances: [],
      },
    ]);
    const merged = mergeAuxiliaryZeroFindByItem(withHits, [oda, naeda]);
    expect(merged.map((g) => g.groupDisplayLabel || g.label)).toEqual([
      '(아/어) + 내다',
    ]);
  });

  it('본용언+보조용언은 발견이 있을 때만 결과에 포함', () => {
    const auxRule = {
      enabled: true,
      find: 'F-aux',
      replace: '$0',
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      tailWord: '켜 본',
      label: '본(-아/어) + 보다',
    };
    const existing = [
      {
        find: 'F-aux',
        replace: '$0',
        label: ruleDisplayLabel(auxRule),
        category: 'consistency',
        patternKind: 'auxiliary-verb',
        instances: [
          {
            find: 'F-aux',
            replace: '$0',
            matchedText: '켜 본',
            suggestedText: '켜 본',
            pageNum: 3,
            index: 0,
          },
        ],
      },
    ];
    const merged = mergeConsistencyZeroFindGroups(existing, [auxRule]);
    expect(merged).toHaveLength(1);
    expect(merged[0].instances).toHaveLength(1);
  });

  it('등록(활성 규칙) 순서를 유지한다 — 0건·발견 혼합', () => {
    const rules = [
      {
        enabled: true,
        find: 'F-a',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'compound-find',
        tailWord: '붉은 표시',
        label: '붉은 표시',
      },
      {
        enabled: true,
        find: 'F-b',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'compound-find',
        tailWord: '붉은표시',
        label: '붉은표시',
      },
    ];
    const existing = [
      {
        find: 'F-b',
        replace: '$0',
        label: '붉은표시',
        category: 'consistency',
        instances: [
          {
            find: 'F-b',
            replace: '$0',
            matchedText: '붉은표시',
            suggestedText: '붉은표시',
            pageNum: 9,
            index: 1,
          },
        ],
      },
    ];
    const merged = mergeConsistencyZeroFindGroups(existing, rules);
    expect(merged.map((g) => g.label)).toEqual([
      ruleDisplayLabel(rules[0]),
      ruleDisplayLabel(rules[1]),
    ]);
    expect(merged[0].instances).toHaveLength(0);
    expect(merged[1].instances).toHaveLength(1);
  });

  it('does not duplicate groups that already have matches', () => {
    const rules = [
      {
        enabled: true,
        find: 'F1',
        replace: '$0',
        pattern: 'regex',
        patternKind: 'compound-find',
        tailWord: '경제',
        label: '경제',
      },
    ];
    const existing = [
      {
        find: 'F1',
        replace: '$0',
        label: '경제',
        category: 'consistency',
        instances: [
          {
            find: 'F1',
            replace: '$0',
            matchedText: '경제',
            suggestedText: '경제',
            pageNum: 2,
            index: 10,
          },
        ],
      },
    ];

    const merged = mergeConsistencyZeroFindGroups(existing, rules);
    expect(merged).toHaveLength(1);
    expect(merged[0].instances).toHaveLength(1);
  });
});

describe('sortConsistencyGroupedResults', () => {
  it('④ 본보조는 검수창과 같게 붙임 가능 → 붙임 필수 → 띄움 필수 순', () => {
    const auxCard = (id, label) => ({
      find: `auxiliary-item:${label}`,
      replace: '$0',
      label,
      patternKind: 'auxiliary-verb',
      bonBojoItemId: id,
      instances: [],
    });
    const shuffled = [
      {
        ...auxCard(BON_BOJO_LONG_COMPOUND_SPLIT_ID, '3음절 복합어'),
        auxSplitLongCompound: true,
      },
      auxCard('verb-boida', '(아/어) + 보이다'),
      auxCard('verb-oreuda', '(아/어) + 오르다'),
      auxCard('verb-hada', '(아/어) + 하다'),
      auxCard('verb-beorida', '(아/어) + 버리다'),
      auxCard('verb-gada', '(아/어) + 가다'),
      auxCard('verb-jida', '(아/어) + 지다'),
    ];
    const sorted = sortConsistencyGroupedResults(shuffled, []);
    expect(sorted.map((g) => g.bonBojoItemId)).toEqual([
      'verb-gada',
      'verb-beorida',
      'verb-jida',
      'verb-hada',
      'verb-oreuda',
      'verb-boida',
      BON_BOJO_LONG_COMPOUND_SPLIT_ID,
    ]);
  });
});
