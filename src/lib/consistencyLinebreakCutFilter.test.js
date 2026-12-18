import { describe, expect, it } from 'vitest';
import { buildAuxiliaryVerbFindRules } from './auxiliaryVerbPattern.js';
import { recheckAuxiliaryLinebreakJoins } from './consistencyLinebreakCutFilter.js';

function rulesFor(...tails) {
  return tails.flatMap((tail) =>
    buildAuxiliaryVerbFindRules(tail).map((rule) => ({ ...rule, enabled: true })),
  );
}

function token(str, tag, position) {
  return { str, tag, position, length: str.length };
}

const ANALYZE = {
  변화가일어나고: {
    surface1to1: true,
    tokens: [
      token('변화', 'NNG', 0),
      token('가', 'JKS', 2),
      token('일어나', 'VV', 3),
      token('고', 'EC', 6),
    ],
  },
  변화가일어나고있다: {
    surface1to1: true,
    tokens: [
      token('변화', 'NNG', 0),
      token('가', 'JKS', 2),
      token('일어나', 'VV', 3),
      token('고', 'EC', 6),
      token('있', 'VV', 7),
      token('다', 'EF', 8),
    ],
  },
  뛰어나다는: {
    surface1to1: true,
    tokens: [token('뛰어나', 'VA', 0), token('다는', 'ETM', 3)],
  },
  받아들이지: {
    surface1to1: true,
    tokens: [token('받아들이', 'VV', 0), token('지', 'EC', 4)],
  },
  보건복지부에서: {
    surface1to1: true,
    tokens: [
      token('보건', 'NNG', 0),
      token('복지부', 'NNG', 2),
      token('에서', 'JKB', 5),
    ],
  },
  가르쳐주는: {
    surface1to1: true,
    tokens: [
      token('가르치', 'VV', 0),
      token('어', 'EC', 2),
      token('주', 'VX', 3),
      token('는', 'ETM', 4),
    ],
  },
  '나누어 나타낸다': {
    surface1to1: true,
    tokens: [
      token('나누', 'VV', 0),
      token('어', 'EC', 2),
      token('나타내', 'VV', 4),
      token('ㄴ다', 'EF', 6),
    ],
  },
  받아들인다: {
    surface1to1: true,
    tokens: [token('받아들이', 'VV', 0), token('ㄴ다', 'EF', 3)],
  },
  받아들여지지: {
    surface1to1: true,
    tokens: [
      { str: '받아들이', tag: 'VV', position: 0, length: 4 },
      { str: '어', tag: 'EC', position: 3, length: 1 },
      { str: '지', tag: 'VX', position: 4, length: 1 },
      { str: '지', tag: 'EF', position: 5, length: 1 },
    ],
  },
  '나아 보인다': {
    surface1to1: true,
    tokens: [
      { str: '낫', tag: 'VV-I', position: 0, length: 2 },
      { str: '어', tag: 'EC', position: 1, length: 1 },
      { str: '보이', tag: 'VV', position: 3, length: 2 },
      { str: 'ㄴ다', tag: 'EF', position: 4, length: 2 },
    ],
  },
};

function analyze(surface) {
  return ANALYZE[surface] ?? { surface1to1: true, tokens: [] };
}

function confirmLemma(_surface, predicateLemma) {
  return predicateLemma === '받아들이다' ? '받아들이다' : '';
}

describe('recheckAuxiliaryLinebreakJoins', () => {
  it('변화가⏎일어나고 — 낱말 사이라 그대로 둔다', async () => {
    const text = '급격한 변화가\n일어나고 있다';
    const inst = {
      pageNum: 1,
      index: text.indexOf('일어나고'),
      matchedText: '일어나고',
    };
    const next = await recheckAuxiliaryLinebreakJoins(
      [{ patternKind: 'auxiliary-verb', instances: [inst] }],
      [{ pageNum: 1, text }],
      { analyze, confirmLemma },
    );
    expect(next[0].instances).toEqual([inst]);
  });

  it('받아들⏎이지 — 이어 붙이고 표제어면 붙여 씀', async () => {
    const text = '결과를 받아들\n이지 못한';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-delda',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('받아들'),
              matchedText: '받아들',
              suggestedText: '받아들',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('어 하'),
        posIndex: {
          index: {
            받아들이다: [{ word: '받아-들이다', pos: '동사' }],
          },
        },
      },
    );
    expect(next[0].instances[0].linebreakPath).toBe('사전');
    expect(next[0].instances[0].matchedText).toBe('받아들이지');
    expect(next[0].instances[0].auxDictSolid).toBe(true);
    expect(next[0].instances[0].tip).toBe(
      '『표준국어대사전』 「받아들이다」 등재',
    );
  });

  it('받아들⏎인다 — 어미가 겹쳐도 통째 표제어면 붙여 씀', async () => {
    const text = '뜻으로 받아들\n인다. 영어';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-delda',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('받아들'),
              matchedText: '받아들',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('어 하'),
        posIndex: {
          index: {
            받아들이다: [{ word: '받아-들이다', pos: '동사' }],
          },
        },
      },
    );
    expect(next[0].instances[0].matchedText).toBe('받아들인다');
    expect(next[0].instances[0].auxDictSolid).toBe(true);
  });

  it('보건복⏎지부 — 용언이 아니면 뺀다', async () => {
    const text = '상담사와 보건복\n지부에서 발급';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('보건복'),
              matchedText: '보건복',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      { analyze, confirmLemma },
    );
    expect(next).toEqual([]);
  });

  it('뛰어나⏎다는 — 어미만 다음 줄이면 어미까지 붙인다', async () => {
    const text = '무언가 뛰어나\n다는 것은';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('뛰어나'),
              matchedText: '뛰어나',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('어 하'),
        posIndex: {
          index: {
            뛰어나다: [{ word: '뛰어-나다', pos: '형용사' }],
          },
        },
      },
    );
    expect(next[0].instances[0].linebreakPath).toBe('사전');
    expect(next[0].instances[0].matchedText).toBe('뛰어나다는');
    expect(next[0].instances[0].auxDictSolid).toBe(true);
  });

  it('일어나고⏎있다 — 다음 낱말이라 그대로 둔다', async () => {
    const text = '변화가\n일어나고\n있다';
    const inst = {
      pageNum: 1,
      index: text.indexOf('일어나고'),
      matchedText: '일어나고',
    };
    const next = await recheckAuxiliaryLinebreakJoins(
      [{ patternKind: 'auxiliary-verb', instances: [inst] }],
      [{ pageNum: 1, text }],
      { analyze, confirmLemma },
    );
    expect(next[0].instances[0].matchedText).toBe('일어나고');
  });

  it('가⏎르쳐주는 — 통째가 표제어가 아니면 띄어 ④로 남긴다', async () => {
    const text = '도 없고, 가\n르쳐주는 사람';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-juda1',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('르쳐주는'),
              matchedText: '르쳐주는',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('어 하'),
        posIndex: {
          index: {
            가르치다: [{ word: '가르치다', pos: '동사' }],
          },
        },
      },
    );
    expect(next[0].instances[0].linebreakPath).toBe('형태소');
    expect(next[0].instances[0].matchedText).toBe('가르쳐 주는');
    expect(next[0].instances[0].auxDictSolid).toBeUndefined();
  });

  it('나누어 나타⏎낸다 — 켠 ④에 안 맞으면 뺀다', async () => {
    const text = '를 인위적으로 나누어 나타\n낸다. 이를';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-nada',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('나누어 나타'),
              matchedText: '나누어 나타',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('어 보'),
        posIndex: {
          index: {
            나타내다: [{ word: '나타-내다', pos: '동사' }],
            나누다: [{ word: '나누다', pos: '동사' }],
          },
        },
      },
    );
    expect(next).toEqual([]);
  });

  it('받아들여지⏎지 — 이미 붙은 지다는 시트에 남지 않는다', async () => {
    const text = '이슈는 큰일로 받아들여지\n지 않을 것이';
    const rules = buildAuxiliaryVerbFindRules('어 지').map((rule) => ({
      ...rule,
      enabled: true,
      bonBojoItemId: 'verb-jida',
    }));
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-delda',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('받아들여지'),
              matchedText: '받아들여지',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules,
        posIndex: { index: {} },
      },
    );
    expect(next).toEqual([]);
  });

  it('나아 보⏎인다 — 보이다 규칙이 꺼져 있으면 뺀다', async () => {
    const text = '점검하는 게 나아 보\n인다. 예를';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-boda1',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('나아 보'),
              matchedText: '나아 보',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('아 하'),
      },
    );
    expect(next).toEqual([]);
  });

  it('나아 보⏎인다 — 보이다 규칙이 켜져 있으면 남긴다', async () => {
    const text = '점검하는 게 나아 보\n인다. 예를';
    const next = await recheckAuxiliaryLinebreakJoins(
      [
        {
          patternKind: 'auxiliary-verb',
          instances: [
            {
              pageNum: 1,
              index: text.indexOf('나아 보'),
              matchedText: '나아 보',
            },
          ],
        },
      ],
      [{ pageNum: 1, text }],
      {
        analyze,
        rules: rulesFor('아 보인'),
      },
    );
    expect(next[0].instances[0].matchedText).toBe('나아 보인다');
    expect(next[0].instances[0].auxDictSolid).toBeUndefined();
  });
});
