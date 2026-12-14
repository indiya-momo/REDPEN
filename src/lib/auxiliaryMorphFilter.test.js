import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './kiwiMorph/morphConnectionGate.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { loadKiwiNode, resolveKiwiNodePaths } from './kiwiMorph/loadNode.js';
import { clearKiwiInstance, setKiwiInstance } from './kiwiMorph/runtime.js';
import {
  clearRemoteAnalyzeCache,
  getRemoteAnalyze,
  putRemoteAnalyze,
} from './kiwiMorph/remoteCache.js';
import {
  isConfirmedAuxiliaryMorph,
  isDeuldaAuxiliaryGroup,
  isFalseDeuldaAuxiliaryMorph,
  auxiliaryAnalysisSurface,
  collectAuxiliaryMorphSurfaces,
  attachAuxiliaryVerbPairFields,
  formatAuxVerbPairCell,
  isNounJosaRiskAuxLemma,
  pruneAuxiliaryFalseMorph,
  splitBonBojoMorph,
  warmAuxiliaryMorphCache,
} from './auxiliaryMorphFilter.js';

const { ready: HAS_KIWI_MODEL } = resolveKiwiNodePaths();

describe('splitBonBojoMorph', () => {
  it('살아가다 → 살다 + 가다', () => {
    const analyze = (text) => {
      if (text === '살아') {
        return {
          tokens: [
            { str: '살', tag: 'VV' },
            { str: '어', tag: 'EF' },
          ],
        };
      }
      return { tokens: [] };
    };
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '살아가', tag: 'VV', position: 0, length: 3 },
            { str: '다', tag: 'EC', position: 3, length: 1 },
          ],
        },
        '가',
        '살아가다',
        { analyze },
      ),
    ).toEqual({ main: '살다', pair: '가다', status: '확인' });
    expect(
      formatAuxVerbPairCell({
        auxPairStatus: '확인',
        auxMainLemma: '살다',
        auxPairLemma: '가다',
      }),
    ).toBe('살다 + 가다');
  });

  it('살펴보 융합 → 살피다 + 보다', () => {
    const analyze = (text) => {
      if (text === '살펴') {
        return {
          tokens: [
            { str: '살피', tag: 'VV' },
            { str: '어', tag: 'EC' },
          ],
        };
      }
      return { tokens: [] };
    };
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '살펴보', tag: 'VV', position: 0, length: 3 },
            { str: '자', tag: 'EF', position: 3, length: 1 },
          ],
        },
        '보',
        '살펴보자',
        { analyze },
      ),
    ).toEqual({ main: '살피다', pair: '보다', status: '확인' });
  });

  it('동음 닫힌 목록 — 들어오다·자아내다·불어나다', () => {
    expect(
      splitBonBojoMorph(
        { tokens: [{ str: '들어오', tag: 'VV' }, { str: 'ᆫ다', tag: 'EF' }] },
        '오',
        '들어온다',
      ),
    ).toEqual({ main: '들다', pair: '오다', status: '확인' });
    expect(
      splitBonBojoMorph(
        { tokens: [{ str: '자아내', tag: 'VV' }, { str: 'ᆫ다', tag: 'EF' }] },
        '내',
        '자아낸다',
      ),
    ).toEqual({ main: '잣다', pair: '내다', status: '확인' });
    expect(
      splitBonBojoMorph(
        { tokens: [{ str: '자아', tag: 'NNG' }, { str: '내', tag: 'VV' }] },
        '내',
        '자아내었다',
      ),
    ).toEqual({ main: '잣다', pair: '내다', status: '확인' });
    expect(
      splitBonBojoMorph(
        { tokens: [{ str: '불어나', tag: 'VV' }] },
        '나',
        '불어나도록',
      ),
    ).toEqual({ main: '붇다', pair: '나다', status: '확인' });
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '듣', tag: 'VV-I' },
            { str: '어', tag: 'EC' },
            { str: '보', tag: 'VX' },
            { str: '자', tag: 'EF' },
          ],
        },
        '보',
        '들어보자',
      ),
    ).toEqual({ main: '듣다', pair: '보다', status: '확인' });
  });

  it('생각하다·져 있다·토큰화되다', () => {
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '생각', tag: 'NNG' },
            { str: '하', tag: 'XSV' },
            { str: '어', tag: 'EC' },
            { str: '보', tag: 'VX' },
            { str: '면', tag: 'EC' },
          ],
        },
        '보',
        '생각해 보면',
      ),
    ).toEqual({ main: '생각하다', pair: '보다', status: '확인' });
    expect(
      splitBonBojoMorph(
        {
          tokens: [{ str: '생각해보면', tag: 'NNP' }],
        },
        '보',
        '생각해보면',
        {
          analyze: (text) => {
            if (text === '생각해 보면') {
              return {
                tokens: [
                  { str: '생각', tag: 'NNG' },
                  { str: '하', tag: 'XSV' },
                  { str: '어', tag: 'EC' },
                  { str: '보', tag: 'VX' },
                  { str: '면', tag: 'EC' },
                ],
              };
            }
            return { tokens: [] };
          },
        },
      ),
    ).toEqual({ main: '생각하다', pair: '보다', status: '확인' });
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '능숙', tag: 'XR' },
            { str: '하', tag: 'XSA' },
            { str: '어', tag: 'EC' },
            { str: '지', tag: 'VX' },
            { str: '어', tag: 'EC' },
            { str: '있', tag: 'VX' },
            { str: '다', tag: 'EF' },
          ],
        },
        '있',
        '능숙해져 있다',
      ),
    ).toEqual({ main: '능숙해지다', pair: '있다', status: '확인' });
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '토큰', tag: 'NNG' },
            { str: '화', tag: 'XSN' },
            { str: '되', tag: 'XSV' },
            { str: '어', tag: 'EC' },
            { str: '있', tag: 'VX' },
            { str: '다', tag: 'EF' },
          ],
        },
        '있',
        '토큰화되어 있다',
      ),
    ).toEqual({ main: '토큰화되다', pair: '있다', status: '확인' });
  });

  it('원형 빈 행은 빼고 자아내었다는 남긴다', () => {
    const analyze = (text) => {
      if (text === '노스탤지어가') {
        return {
          tokens: [
            { str: '노스탤지어', tag: 'NNP' },
            { str: '가', tag: 'VV' },
            { str: '어', tag: 'EF' },
          ],
        };
      }
      if (text === '자아내었다') {
        return {
          tokens: [
            { str: '자아', tag: 'NNG' },
            { str: '내', tag: 'VV' },
            { str: '었', tag: 'EP' },
            { str: '다', tag: 'EF' },
          ],
        };
      }
      return { tokens: [] };
    };
    const next = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [
            { matchedText: '노스탤지어가', suggestedText: '노스탤지어 가' },
          ],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-naeda',
          instances: [
            { matchedText: '자아내었다', suggestedText: '자아 내었다' },
          ],
        },
      ],
      { analyze },
    );
    expect(next[0].instances).toEqual([]);
    expect(next[1].instances.map((i) => i.matchedText)).toEqual([
      '자아내었다',
    ]);
    expect(next[1].instances[0].auxMainLemma).toBe('잣다');
    expect(next[1].instances[0].auxPairLemma).toBe('내다');
  });

  it('나오다 활용은 나다 세트가 아니고, 등재 합성어만 남긴다', () => {
    const analyze = (text) => {
      if (text === '빠져나오는') {
        return {
          tokens: [
            { str: '빠져나오', tag: 'VV', position: 0, length: 4 },
            { str: '는', tag: 'ETM', position: 4, length: 1 },
          ],
        };
      }
      if (text === '미숙아나') {
        return {
          tokens: [
            { str: '미숙아', tag: 'NNG', position: 0, length: 3 },
            { str: '나', tag: 'JC', position: 3, length: 1 },
          ],
        };
      }
      return {
        tokens: [
          { str: '기어', tag: 'NNG', position: 0, length: 2 },
          { str: '나오', tag: 'VV', position: 3, length: 2 },
        ],
      };
    };
    const next = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-nada',
          instances: [
            { matchedText: '빠져나오는', suggestedText: '빠져나오는' },
            {
              matchedText: '빠져나오려고',
              suggestedText: '빠져나오려고',
              auxDictSolid: true,
              tip: '『표준국어대사전』 「빠져나오다」 등재',
            },
            { matchedText: '미숙아나', suggestedText: '미숙아 나' },
            { matchedText: '기어 나와', suggestedText: '기어 나와' },
          ],
        },
      ],
      { analyze },
    );
    expect(next[0].instances.map((i) => i.matchedText)).toEqual([
      '빠져나오려고',
    ]);
  });

  it('체언+조사 태그(나/JX)는 원형이 비면 뺀다', () => {
    const next = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-nada',
          instances: [{ matchedText: '누구나', suggestedText: '누구 나' }],
        },
      ],
      {
        analyze: () => ({
          tokens: [
            { str: '누구', tag: 'NP' },
            { str: '나', tag: 'JX' },
          ],
        }),
      },
    );
    expect(next[0].instances).toEqual([]);
  });

  it('분석 없는 가 히트는 원형 칸에서도 뺀다', () => {
    const next = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [{ matchedText: '신라가', suggestedText: '신라 가' }],
        },
      ],
      { analyze: () => null },
    );
    expect(next[0].instances).toEqual([]);
  });

  it('3음절 복합어는 본·준다 활용에서도 원형을 채우고 빈칸이어도 남긴다', () => {
    const analyze = (text) => {
      if (text === '생각해본' || text === '생각해 본') {
        return {
          tokens: [
            { str: '생각', tag: 'NNG' },
            { str: '하', tag: 'XSV' },
            { str: '어', tag: 'EC' },
            { str: '보', tag: 'VX' },
            { str: 'ᆫ', tag: 'ETM' },
          ],
        };
      }
      if (text === '일깨워준다' || text === '일깨워 준다') {
        return {
          tokens: [
            { str: '일깨우', tag: 'VV' },
            { str: '어', tag: 'EC' },
            { str: '주', tag: 'VX' },
            { str: 'ᆫ다', tag: 'EF' },
          ],
        };
      }
      if (text === '사라져간다') {
        return {
          tokens: [
            { str: '사라지', tag: 'VV' },
            { str: '어', tag: 'EC' },
            { str: '가', tag: 'VX' },
            { str: 'ᆫ다', tag: 'EF' },
          ],
        };
      }
      return { tokens: [{ str: '?', tag: 'NNP' }] };
    };
    const next = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          auxSplitLongCompound: true,
          instances: [
            { matchedText: '생각해본', suggestedText: '생각해 본' },
            { matchedText: '일깨워준다', suggestedText: '일깨워 준다' },
            { matchedText: '사라져간다', suggestedText: '사라져 간다' },
            {
              matchedText: '미해석복합어줌',
              suggestedText: '미해석복합어 줌',
            },
          ],
        },
      ],
      { analyze },
    );
    const rows = next[0].instances;
    expect(rows.map((i) => i.matchedText)).toEqual([
      '생각해본',
      '일깨워준다',
      '사라져간다',
      '미해석복합어줌',
    ]);
    expect(rows[0]).toMatchObject({
      auxMainLemma: '생각하다',
      auxPairLemma: '보다',
    });
    expect(rows[1]).toMatchObject({
      auxMainLemma: '일깨우다',
      auxPairLemma: '주다',
    });
    expect(rows[2]).toMatchObject({
      auxMainLemma: '사라지다',
      auxPairLemma: '가다',
    });
  });

  it('쌓아 → 쌓다 (싸다 아님)', () => {
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '쌓', tag: 'VV' },
            { str: '어', tag: 'EC' },
            { str: '놓', tag: 'VX' },
            { str: '는', tag: 'ETM' },
          ],
        },
        '놓',
        '쌓아 놓는',
      ),
    ).toEqual({ main: '쌓다', pair: '놓다', status: '확인' });
  });

  it('아·어 연결 살펴 줄 → 살피다 + 주다', () => {
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '살피', tag: 'VV', position: 0, length: 2 },
            { str: '어', tag: 'EC', position: 1, length: 1 },
            { str: '주', tag: 'VX', position: 3, length: 1 },
            { str: 'ᆯ', tag: 'ETM', position: 3, length: 1 },
          ],
        },
        '주',
        '살펴 줄',
      ),
    ).toEqual({ main: '살피다', pair: '주다', status: '확인' });
  });

  it('분석 없음·본용언 없음은 빈칸용 status', () => {
    clearMorphConnectionFailure();
    expect(splitBonBojoMorph(null, '가', '가다')).toEqual({
      main: '',
      pair: '',
      status: '분석 없음',
    });
    expect(isMorphConnectionFailed()).toBe(true);
    clearMorphConnectionFailure();
    expect(splitBonBojoMorph({ tokens: [] }, '가', '가다')).toEqual({
      main: '',
      pair: '',
      status: '분석 없음',
    });
    expect(isMorphConnectionFailed()).toBe(false);
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '가', tag: 'VX', position: 0, length: 1 },
            { str: '다', tag: 'EF', position: 1, length: 1 },
          ],
        },
        '가',
        '가다',
      ).status,
    ).toBe('본용언 없음');
  });
});

describe('isConfirmedAuxiliaryMorph', () => {
  it('분석 없거나 토큰 없으면 판단 불가(null)', () => {
    expect(isConfirmedAuxiliaryMorph(null)).toBeNull();
    expect(isConfirmedAuxiliaryMorph({ tokens: [] })).toBeNull();
  });

  it('VV·VX가 있으면 인정 (1:1 아니어도)', () => {
    expect(
      isConfirmedAuxiliaryMorph({
        surface1to1: false,
        tokens: [
          { str: '하', tag: 'VV' },
          { str: '어', tag: 'EC' },
          { str: '보이', tag: 'VV' },
          { str: '는', tag: 'ETM' },
        ],
      }),
    ).toBe(true);
    expect(
      isConfirmedAuxiliaryMorph({
        tokens: [
          { str: '쉬', tag: 'VV' },
          { str: '어', tag: 'EC' },
          { str: '가', tag: 'VX' },
          { str: '라고', tag: 'EC' },
        ],
      }),
    ).toBe(true);
  });

  it('명사+조사만이면 인정하지 않는다', () => {
    expect(
      isConfirmedAuxiliaryMorph({
        surface1to1: true,
        tokens: [
          { str: '신라', tag: 'NNP' },
          { str: '가', tag: 'JKS' },
        ],
      }),
    ).toBe(false);
  });

  it('VA만(어두운)은 인정하지 않고, VA+VX(예뻐 둬)는 인정한다', () => {
    expect(
      isConfirmedAuxiliaryMorph({
        tokens: [
          { str: '어둡', tag: 'VA' },
          { str: 'ㄴ', tag: 'ETM' },
        ],
      }),
    ).toBe(false);
    expect(
      isConfirmedAuxiliaryMorph({
        tokens: [
          { str: '예쁘', tag: 'VA' },
          { str: '어', tag: 'EC' },
          { str: '두', tag: 'VX' },
          { str: '어', tag: 'EF' },
        ],
      }),
    ).toBe(true);
  });

  it('VCP만(아들인)은 인정하지 않고, VV+보이(이어보이다)는 인정한다', () => {
    expect(
      isConfirmedAuxiliaryMorph({
        tokens: [
          { str: '아들', tag: 'NNG' },
          { str: '이', tag: 'VCP' },
          { str: 'ᆫ', tag: 'ETM' },
        ],
      }),
    ).toBe(false);
    expect(
      isConfirmedAuxiliaryMorph({
        tokens: [
          { str: '잇', tag: 'VV' },
          { str: '어', tag: 'EC' },
          { str: '보이', tag: 'VV' },
          { str: '다', tag: 'EF' },
        ],
      }),
    ).toBe(true);
  });
});

describe('isFalseDeuldaAuxiliaryMorph (legacy)', () => {
  it('아들/NNG + 아/JKV 는 들다가 아니다', () => {
    expect(
      isFalseDeuldaAuxiliaryMorph('아들아', {
        surface1to1: true,
        tokens: [
          { str: '아들', tag: 'NNG', position: 0, length: 2 },
          { str: '아', tag: 'JKV', position: 2, length: 1 },
        ],
      }),
    ).toBe(true);
  });

  it('녹아 + 아/EC + 들/VX 는 들다로 남긴다', () => {
    expect(
      isFalseDeuldaAuxiliaryMorph('녹아들어', {
        surface1to1: true,
        tokens: [
          { str: '녹', tag: 'VV', position: 0, length: 1 },
          { str: '아', tag: 'EC', position: 1, length: 1 },
          { str: '들', tag: 'VX', position: 2, length: 1 },
          { str: '어', tag: 'EC', position: 3, length: 1 },
        ],
      }),
    ).toBe(false);
  });
});

describe('pruneAuxiliaryFalseMorph', () => {
  it('용언이 확인된 히트만 남긴다 (가다·들다 공통)', () => {
    const analyze = (text) => {
      if (text === '신라가') {
        return {
          tokens: [
            { str: '신라', tag: 'NNP' },
            { str: '가', tag: 'JKS' },
          ],
        };
      }
      if (text === '아들아') {
        return {
          tokens: [
            { str: '아들', tag: 'NNG' },
            { str: '아', tag: 'JKV' },
          ],
        };
      }
      if (text === '살아가는') {
        return {
          tokens: [
            { str: '살아가', tag: 'VV' },
            { str: '는', tag: 'ETM' },
          ],
        };
      }
      if (text === '녹아들어') {
        return {
          tokens: [
            { str: '녹아들', tag: 'VV' },
            { str: '어', tag: 'EC' },
          ],
        };
      }
      if (text === '해보이는') {
        return {
          surface1to1: false,
          tokens: [
            { str: '하', tag: 'VV' },
            { str: '어', tag: 'EC' },
            { str: '보이', tag: 'VV' },
            { str: '는', tag: 'ETM' },
          ],
        };
      }
      return { tokens: [] };
    };
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          label: '(아/어) + 가다',
          instances: [
            { matchedText: '신라가', pageNum: 1, index: 0 },
            { matchedText: '살아가는', pageNum: 1, index: 10 },
          ],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-delda',
          label: '(아/어) + 들다',
          instances: [
            { matchedText: '아들아', pageNum: 1, index: 0 },
            { matchedText: '녹아들어', pageNum: 1, index: 10 },
          ],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-boida',
          label: '(아/어) + 보이다',
          instances: [{ matchedText: '해보이는', pageNum: 1, index: 0 }],
        },
      ],
      { analyze },
    );
    expect(next[0].instances.map((i) => i.matchedText)).toEqual(['살아가는']);
    expect(next[1].instances.map((i) => i.matchedText)).toEqual(['녹아들어']);
    expect(next[2].instances.map((i) => i.matchedText)).toEqual(['해보이는']);
  });

  it('가·이는 명사+조사 위험이므로 분석 불가여도 1차를 버린다', () => {
    expect(isNounJosaRiskAuxLemma('가')).toBe(true);
    expect(isNounJosaRiskAuxLemma('이')).toBe(true);
    expect(isNounJosaRiskAuxLemma('보')).toBe(false);
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [{ matchedText: '모호한가', pageNum: 1, index: 0 }],
        },
      ],
      { analyze: () => null },
    );
    expect(next[0].instances).toHaveLength(0);
  });

  it('토큰이 없어도 가·이 1차는 버린다', () => {
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [{ matchedText: '살아가는', pageNum: 1, index: 0 }],
        },
      ],
      { analyze: () => ({ tokens: [] }) },
    );
    expect(next[0].instances).toHaveLength(0);
  });

  it('분석 불가여도 보다·주다 1차는 유지한다', () => {
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-boda1',
          instances: [{ matchedText: '살펴보면', pageNum: 1, index: 0 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-juda1',
          instances: [{ matchedText: '도와준다', pageNum: 1, index: 0 }],
        },
      ],
      { analyze: () => null },
    );
    expect(next[0].instances.map((i) => i.matchedText)).toEqual(['살펴보면']);
    expect(next[1].instances.map((i) => i.matchedText)).toEqual(['도와준다']);
  });

  it('가+지가 같은 위치 EC로 쪼개지면 지다로 옮기지 않고 뺀다', () => {
    const analyze = (text) => {
      if (text === '나누어 가진') {
        return {
          surface1to1: false,
          tokens: [
            { str: '나누', tag: 'VV', position: 0, length: 2 },
            { str: '어', tag: 'EC', position: 2, length: 1 },
            { str: '가', tag: 'VX', position: 4, length: 1 },
            { str: '어', tag: 'EC', position: 4, length: 1 },
            { str: '지', tag: 'VX', position: 5, length: 1 },
            { str: 'ᆫ', tag: 'ETM', position: 5, length: 1 },
          ],
        };
      }
      if (text === '만들어진') {
        return {
          tokens: [
            { str: '만들', tag: 'VV', position: 0, length: 2 },
            { str: '어', tag: 'EC', position: 2, length: 1 },
            { str: '지', tag: 'VX', position: 3, length: 1 },
            { str: 'ᆫ', tag: 'ETM', position: 3, length: 1 },
          ],
        };
      }
      return { tokens: [] };
    };
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [{ matchedText: '나누어 가진', pageNum: 1, index: 0 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-jida',
          instances: [{ matchedText: '만들어진', pageNum: 1, index: 20 }],
        },
      ],
      { analyze },
    );
    const texts = (id) =>
      (next.find((group) => group.bonBojoItemId === id)?.instances ?? [])
        .map((inst) => inst.matchedText)
        .sort();
    expect(texts('verb-gada')).toEqual([]);
    expect(texts('verb-jida')).toEqual(['만들어진']);
  });

  it('줄바꿈으로 끊긴 어절은 앞 줄 조각까지 붙여 분석한다', () => {
    const seen = [];
    const analyze = (text) => {
      seen.push(text);
      if (text === '참여하는') {
        return {
          tokens: [
            { str: '참여', tag: 'NNG', position: 0, length: 2 },
            { str: '하', tag: 'XSV', position: 2, length: 1 },
            { str: '는', tag: 'ETM', position: 3, length: 1 },
          ],
        };
      }
      return {
        tokens: [{ str: '하', tag: 'VV', position: 0, length: 1 }],
      };
    };
    const page = '참여\n하는 일';
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-hada',
          instances: [
            { matchedText: '하는', pageNum: 1, index: page.indexOf('하는') },
          ],
        },
      ],
      { analyze, pageTexts: [{ pageNum: 1, text: page }] },
    );
    expect(seen).toEqual(['참여하는']);
    expect(next[0].instances).toEqual([]);
  });

  it('도움을/해준은 2차를 통과하고 붕/돌아온은 앞줄을 잇지 않고 분석한다', () => {
    const seen = [];
    const analyze = (text) => {
      seen.push(text);
      if (text === '도움을해준') {
        return {
          tokens: [
            { str: '도움', tag: 'NNG', position: 0, length: 2 },
            { str: '을', tag: 'JKO', position: 2, length: 1 },
            { str: '하', tag: 'XSV', position: 3, length: 1 },
            { str: '어', tag: 'EC', position: 3, length: 1 },
            { str: '주', tag: 'VX', position: 4, length: 1 },
            { str: 'ㄴ', tag: 'ETM', position: 4, length: 1 },
          ],
        };
      }
      if (text === '돌아온') {
        return {
          tokens: [
            { str: '돌', tag: 'VV', position: 0, length: 1 },
            { str: '아', tag: 'EC', position: 1, length: 1 },
            { str: '오', tag: 'VX', position: 2, length: 1 },
            { str: 'ㄴ', tag: 'ETM', position: 2, length: 1 },
          ],
        };
      }
      return { tokens: [] };
    };
    const p1 = '도움을\n해준';
    const p2 = '붕\n돌아온';
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-juda',
          instances: [
            { matchedText: '해준', pageNum: 1, index: p1.indexOf('해준') },
          ],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-oda',
          instances: [
            { matchedText: '돌아온', pageNum: 2, index: p2.indexOf('돌아온') },
          ],
        },
      ],
      {
        analyze,
        pageTexts: [
          { pageNum: 1, text: p1 },
          { pageNum: 2, text: p2 },
        ],
      },
    );
    expect(seen).toEqual(['도움을해준', '해준', '붕돌아온']);
    expect(next[0].instances.map((i) => i.matchedText)).toEqual(['해준']);
    expect(next[1].instances.map((i) => i.matchedText)).toEqual(['돌아온']);
  });

  it('줄바꿈 경계 앞말이 등재 용언이면 잇고(가르/쳐준·얼/어붙어버렸다·일/어났기·살/펴본), 아니면 줄 다음 부분만 남긴다(붕/돌아온)', () => {
    const analyze = (text) => {
      if (text === '가르쳐준') {
        return {
          tokens: [
            { str: '가르치', tag: 'VV', position: 0, length: 3 },
            { str: '어', tag: 'EC', position: 2, length: 1 },
            { str: '주', tag: 'VX', position: 3, length: 1 },
            { str: 'ㄴ', tag: 'ETM', position: 3, length: 1 },
          ],
        };
      }
      if (text === '얼어붙어버렸다') {
        return {
          tokens: [
            { str: '얼어붙', tag: 'VV', position: 0, length: 3 },
            { str: '어', tag: 'EC', position: 3, length: 1 },
            { str: '버리', tag: 'VX', position: 4, length: 2 },
            { str: '었', tag: 'EP', position: 5, length: 1 },
            { str: '다', tag: 'EF', position: 6, length: 1 },
          ],
        };
      }
      if (text === '일어났기') {
        return {
          tokens: [
            { str: '일어나', tag: 'VV', position: 0, length: 3 },
            { str: '었', tag: 'EP', position: 2, length: 1 },
            { str: '기', tag: 'ETN', position: 3, length: 1 },
          ],
        };
      }
      if (text === '살펴본') {
        return {
          tokens: [
            { str: '살펴보', tag: 'VV', position: 0, length: 3 },
            { str: 'ㄴ', tag: 'ETM', position: 2, length: 1 },
          ],
        };
      }
      if (text === '붕돌아온') {
        return {
          tokens: [
            { str: '붕', tag: 'MAG', position: 0, length: 1 },
            { str: '돌아오', tag: 'VV', position: 1, length: 3 },
            { str: 'ㄴ', tag: 'ETM', position: 3, length: 1 },
          ],
        };
      }
      if (text === '돌아온') {
        return {
          tokens: [
            { str: '돌아오', tag: 'VV', position: 0, length: 3 },
            { str: 'ㄴ', tag: 'ETM', position: 2, length: 1 },
          ],
        };
      }
      return { tokens: [] };
    };
    const pages = [
      { pageNum: 1, text: '붕\n돌아온' },
      { pageNum: 2, text: '가르\n쳐준' },
      { pageNum: 3, text: '얼\n어붙어버렸다' },
      { pageNum: 4, text: '일\n어났기' },
      { pageNum: 5, text: '살\n펴본' },
    ];
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-oda',
          instances: [{ matchedText: '돌아온', suggestedText: '돌아 온', pageNum: 1, index: 2 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-juda1',
          instances: [{ matchedText: '쳐준', suggestedText: '쳐 준', pageNum: 2, index: 3 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-long-compound-split',
          auxSplitLongCompound: true,
          instances: [{ matchedText: '어붙어버렸다', suggestedText: '어붙어 버렸다', pageNum: 3, index: 2 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-nada',
          instances: [{ matchedText: '어났기', suggestedText: '어 났기', pageNum: 4, index: 2 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-boda1',
          instances: [{ matchedText: '펴본', suggestedText: '펴 본', pageNum: 5, index: 2 }],
        },
      ],
      { analyze, pageTexts: pages },
    );
    expect(next.map((g) => g.instances.map((i) => i.matchedText))).toEqual([
      ['돌아온'],
      ['가르쳐준'],
      ['얼어붙어버렸다'],
      ['일어났기'],
      ['살펴본'],
    ]);
  });

  it('들다 그룹 판별은 유지', () => {
    expect(isDeuldaAuxiliaryGroup({ bonBojoItemId: 'verb-delda' })).toBe(true);
    expect(isDeuldaAuxiliaryGroup({ bonBojoItemId: 'verb-boda1' })).toBe(false);
  });
});

describe('collectAuxiliaryMorphSurfaces', () => {
  it('2차가 보는 줄바꿈 이은 어절을 모은다', () => {
    const texts = collectAuxiliaryMorphSurfaces(
      [
        {
          patternKind: 'auxiliary-verb',
          instances: [
            { matchedText: '하는', pageNum: 1, index: '참여\n하는 일'.indexOf('하는') },
          ],
        },
      ],
      [{ pageNum: 1, text: '참여\n하는 일' }],
    );
    expect(texts).toEqual(['참여하는', '하는']);
  });
});

describe('줄바꿈 뒤 어미 이음 범위', () => {
  it('끌어내⏎는 · 일어나⏎고 는 잇고, 마침표 너머·온전 다음 어절은 잇지 않는다', () => {
    expect(
      auxiliaryAnalysisSurface('끌어내\n는 것', {
        matchedText: '끌어내',
        index: 0,
      }),
    ).toBe('끌어내는');
    expect(
      auxiliaryAnalysisSurface('일어나\n고 있다', {
        matchedText: '일어나',
        index: 0,
      }),
    ).toBe('일어나고');
    expect(
      auxiliaryAnalysisSurface('만들어낸다.\n이 책은', {
        matchedText: '만들어낸다',
        index: 0,
      }),
    ).toBe('만들어낸다.');
    expect(
      auxiliaryAnalysisSurface('줄어든다.\n만 남겨', {
        matchedText: '줄어든다',
        index: 0,
      }),
    ).toBe('줄어든다.');
    expect(
      auxiliaryAnalysisSurface('해보자.\n이 부분', {
        matchedText: '해보자',
        index: 0,
      }),
    ).toBe('해보자.');
    expect(
      auxiliaryAnalysisSurface('알아볼\n다양한 방법', {
        matchedText: '알아볼',
        index: 0,
      }),
    ).toBe('알아볼');
  });
});

describe('warmAuxiliaryMorphCache — 키위 비면 바른', () => {
  it('로컬 kiwi가 ready여도 토큰이 비면 prefetchBareun을 호출한다', async () => {
    clearRemoteAnalyzeCache();
    setKiwiInstance({
      ready: () => true,
      analyze: () => ({ tokens: [] }),
    });
    const prefetchBareun = vi.fn(async (texts) => {
      for (const t of texts) {
        putRemoteAnalyze(t, {
          tokens: [
            { str: '살피', tag: 'VV' },
            { str: '어', tag: 'EC' },
            { str: '주', tag: 'VX' },
            { str: 'ᆯ', tag: 'ETM' },
          ],
          surface1to1: true,
        });
      }
      return texts.length;
    });
    const groups = [
      {
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-juda',
        label: '(아/어) + 주다',
        instances: [{ matchedText: '살펴 줄', pageNum: 1, index: 0 }],
      },
    ];
    const stored = await warmAuxiliaryMorphCache(groups, {
      prefetchKiwi: vi.fn(async () => 0),
      prefetchBareun,
    });
    expect(prefetchBareun).toHaveBeenCalledWith(['살펴 줄'], expect.any(Object));
    expect(stored).toBe(1);
    expect(getRemoteAnalyze('살펴 줄')?.tokens?.some((t) => t.tag === 'VX')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('살펴 줄'))).toBe(true);
    clearKiwiInstance();
    clearRemoteAnalyzeCache();
  });

  it('바른에 보내는 말은 2차가 보는 어절이다', async () => {
    clearRemoteAnalyzeCache();
    setKiwiInstance({
      ready: () => true,
      analyze: () => ({ tokens: [] }),
    });
    const prefetchBareun = vi.fn(async (texts) => texts.length);
    const page = '참여\n하는 일';
    await warmAuxiliaryMorphCache(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-hada',
          instances: [
            { matchedText: '하는', pageNum: 1, index: page.indexOf('하는') },
          ],
        },
      ],
      {
        prefetchKiwi: vi.fn(async () => 0),
        prefetchBareun,
        pageTexts: [{ pageNum: 1, text: page }],
      },
    );
    expect(prefetchBareun).toHaveBeenCalledWith(
      ['참여하는', '하는'],
      expect.any(Object),
    );
    clearKiwiInstance();
    clearRemoteAnalyzeCache();
  });
});

describe.skipIf(!HAS_KIWI_MODEL)('보조 용언 확인 (Node Kiwi)', () => {
  beforeAll(async () => {
    await loadKiwiNode({ register: true });
  }, 30_000);

  afterAll(() => {
    clearKiwiInstance();
  });

  it('신라가·아들아·나라들과는 버리고 살아가는·녹아들어·쉬어가라고는 남긴다', () => {
    expect(isConfirmedAuxiliaryMorph(analyzeLine('신라가'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('아들아'), '들')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('나라들과'), '들')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('살아가는'), '가')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('녹아들어'), '들')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('쉬어가라고'), '가')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('해보이는'), '보이')).toBe(true);
  });

  it('본용언 활용과 조사는 빠지고, 보조 붙임·아어여 다음은 남는다', () => {
    expect(isConfirmedAuxiliaryMorph(analyzeLine('참여하는'), '하')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('방어할'), '하')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('내가 보기엔'), '보')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('투자자라 하더라도'), '하')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('의하여 한국'), '하')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('나누어 가진'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('돌아가는'), '가')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('살펴보면'), '보')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('좋아하는'), '하')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('남아 있다'), '있')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('잃어갔'), '가')).toBe(true);
  });

  it('이어진 보조용언은 앞쪽 행이 아니고 뒤쪽 기본형이다', () => {
    expect(isConfirmedAuxiliaryMorph(analyzeLine('돌아가보자'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('돌아가보자'), '보')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('들어가보자'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('들어가보자'), '보')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('따라가보자'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('따라가보자'), '보')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('늘어나버린'), '나')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('늘어나버린'), '버리')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('굴러들어올'), '들')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('굴러들어올'), '오')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('지켜봐온'), '보')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('지켜봐온'), '오')).toBe(true);
  });

  it('이어진 보조용언 발견은 뒤쪽 행으로 옮긴다', () => {
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [
            { matchedText: '돌아가보자', pageNum: 1, index: 0 },
            { matchedText: '들어가보자', pageNum: 1, index: 20 },
            { matchedText: '따라가보자', pageNum: 1, index: 40 },
          ],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-nada',
          instances: [{ matchedText: '늘어나버린', pageNum: 1, index: 60 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-delda',
          instances: [{ matchedText: '굴러들어올', pageNum: 1, index: 80 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-boda1',
          instances: [{ matchedText: '지켜봐온', pageNum: 1, index: 100 }],
        },
      ],
      { analyze: analyzeLine },
    );
    const texts = (id) =>
      (next.find((group) => group.bonBojoItemId === id)?.instances ?? [])
        .map((inst) => inst.matchedText)
        .sort();
    expect(texts('verb-gada')).toEqual([]);
    expect(texts('verb-nada')).toEqual([]);
    expect(texts('verb-delda')).toEqual([]);
    expect(texts('verb-boda1')).toEqual(
      ['돌아가보자', '들어가보자', '따라가보자'].sort(),
    );
    expect(texts('verb-beorida')).toEqual(['늘어나버린']);
    expect(texts('verb-oda')).toEqual(['굴러들어올', '지켜봐온'].sort());
  });

  it('나누어 가진은 빠지고, 살아 가지 않는다·가 버렸다·봐는 남는다', () => {
    expect(isConfirmedAuxiliaryMorph(analyzeLine('나누어 가진'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('돈을 나누어 가진 사람들'), '가')).toBe(false);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('살아 가지 않는다'), '가')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('가 버렸다'), '버리')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('봐'), '보')).toBe(true);
    expect(isConfirmedAuxiliaryMorph(analyzeLine('해 봐'), '보')).toBe(true);
  });

  it('나누어 가진은 지다로 옮기지 않고 빼고, 만들어진은 지다에 남는다', () => {
    const next = pruneAuxiliaryFalseMorph(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-gada',
          instances: [{ matchedText: '나누어 가진', pageNum: 1, index: 0 }],
        },
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-jida',
          instances: [{ matchedText: '만들어진', pageNum: 1, index: 20 }],
        },
      ],
      { analyze: analyzeLine },
    );
    const texts = (id) =>
      (next.find((group) => group.bonBojoItemId === id)?.instances ?? [])
        .map((inst) => inst.matchedText)
        .sort();
    expect(texts('verb-gada')).toEqual([]);
    expect(texts('verb-jida')).toEqual(['만들어진']);
  });
});
