import { describe, expect, it } from 'vitest';
import {
  isUnifyPredicateCluster,
  looksLikePredicateKey,
  looksLikeInflectedPredicateKey,
  attachPredicateReviewHints,
  isUnifyJosaPlusPredicateKey,
  isUnifyJosaPlusNounKey,
  isUnifyNounPlusJosaKey,
  isUnifyJosaGluedNoiseKey,
  isUnifyHadaConjugationKey,
  isUnifyIdaConjugationKey,
  dropJosaPlusPredicateFromGroups,
} from './unifyPredicateBucket.js';

describe('looksLikePredicateKey', () => {
  it('용언 활용형 끝 음절을 잡는다', () => {
    expect(looksLikePredicateKey('돌아가')).toBe(true);
    expect(looksLikePredicateKey('만들어')).toBe(true);
    expect(looksLikePredicateKey('보여')).toBe(true);
    expect(looksLikePredicateKey('생각해')).toBe(true);
    expect(looksLikePredicateKey('싶어')).toBe(true);
    expect(looksLikePredicateKey('알려')).toBe(true);
    expect(looksLikePredicateKey('올려')).toBe(true);
    expect(looksLikePredicateKey('빠져')).toBe(true);
    expect(looksLikePredicateKey('깨져')).toBe(true);
  });

  it('연결어미 활용(알아내고·알아듣지)은 looksLikePredicateKey만으로는 약하다', () => {
    expect(looksLikePredicateKey('알아내고')).toBe(false);
    expect(looksLikePredicateKey('알아듣지')).toBe(false);
    expect(looksLikePredicateKey('알아차리지')).toBe(false);
  });

  it('기본형·보조용언 꼬리(@보다·@내다)를 잡는다', () => {
    expect(looksLikePredicateKey('보다')).toBe(true);
    expect(looksLikePredicateKey('내다')).toBe(true);
    expect(looksLikePredicateKey('가다')).toBe(true);
    expect(looksLikePredicateKey('살펴보다')).toBe(true);
    expect(looksLikePredicateKey('만들어내다')).toBe(true);
  });

  it('알려진 용언 어간(보자·나가)을 잡고, 오래(부사)·오래다(형용사)는 용언 시드가 아니다', () => {
    expect(looksLikePredicateKey('보자')).toBe(true);
    expect(looksLikePredicateKey('나가')).toBe(true);
    expect(looksLikePredicateKey('오래')).toBe(false);
  });

  it('명령형 보조용언(버려라)과 그 합성(잊어버려라)을 잡고, 나라 같은 명사는 빼 둔다', () => {
    expect(looksLikePredicateKey('버려라')).toBe(true);
    expect(looksLikePredicateKey('잊어버려라')).toBe(true);
    expect(looksLikePredicateKey('흘려버려라')).toBe(true);
    expect(looksLikePredicateKey('나라')).toBe(false);
    expect(looksLikePredicateKey('신라')).toBe(false);
  });

  it('개의(의존명사+의)는 휴리스틱 용언이 아니다', () => {
    expect(looksLikePredicateKey('개의')).toBe(false);
  });

  it('명사 위주 표기는 제외한다', () => {
    expect(looksLikePredicateKey('물가')).toBe(false);
    expect(looksLikePredicateKey('생활')).toBe(false);
    expect(looksLikePredicateKey('세계')).toBe(false);
    expect(looksLikePredicateKey('신용')).toBe(false);
    expect(looksLikePredicateKey('이전')).toBe(false);
    expect(looksLikePredicateKey('언어')).toBe(false);
    expect(looksLikePredicateKey('바다')).toBe(false);
    expect(looksLikePredicateKey('고려')).toBe(false);
    expect(looksLikePredicateKey('노래')).toBe(false);
    expect(looksLikePredicateKey('미래')).toBe(false);
  });

  it('외래 지명 -ia(~니아·~시아)는 용언으로 보지 않는다', () => {
    expect(looksLikePredicateKey('캘리포니아')).toBe(false);
    expect(looksLikePredicateKey('미국캘리포니아')).toBe(false);
    expect(looksLikePredicateKey('펜실베니아')).toBe(false);
    expect(looksLikePredicateKey('미국펜실베니아')).toBe(false);
    expect(looksLikePredicateKey('아시아')).toBe(false);
    expect(looksLikePredicateKey('러시아')).toBe(false);
    expect(looksLikePredicateKey('좋아')).toBe(true);
    expect(looksLikePredicateKey('살아')).toBe(true);
  });
});

describe('looksLikeInflectedPredicateKey', () => {
  it('알아내고·알아듣지·알아차리지를 용언 활용으로 본다', () => {
    expect(looksLikeInflectedPredicateKey('알아내고')).toBe(true);
    expect(looksLikeInflectedPredicateKey('알아듣지')).toBe(true);
    expect(looksLikeInflectedPredicateKey('알아차리지')).toBe(true);
  });

  it('일반 명사는 그대로 둔다', () => {
    expect(looksLikeInflectedPredicateKey('생활')).toBe(false);
    expect(looksLikeInflectedPredicateKey('경제')).toBe(false);
    expect(looksLikeInflectedPredicateKey('편지')).toBe(false);
  });
});

describe('attachPredicateReviewHints', () => {
  it('용언 활용에 predicateReview를 붙이고 본+보조는 건너뛴다', () => {
    const out = attachPredicateReviewHints([
      {
        key: '알아내고',
        variants: ['알아내고', '알아 내고'],
        counts: { 알아내고: 5, '알아 내고': 1 },
        recommendedUnify: '알아내고',
        totalCount: 6,
      },
      {
        key: '해보',
        variants: ['해보', '해 보'],
        counts: { 해보: 1, '해 보': 1 },
        recommendedUnify: '해보',
        totalCount: 2,
        auxReview: {
          status: 'review',
          stemKey: '해보',
          stemSpaced: '해 보',
          itemId: 'x',
        },
      },
    ]);
    expect(out[0].predicateReview?.status).toBe('needs_review');
    expect(out[1].predicateReview).toBeUndefined();
    expect(out[1].auxReview?.status).toBe('review');
  });
});

describe('isUnifyHadaConjugationKey', () => {
  it('명사+하다 활용·명령을 잡는다', () => {
    expect(isUnifyHadaConjugationKey('기록하라')).toBe(true);
    expect(isUnifyHadaConjugationKey('기록하여')).toBe(true);
    expect(isUnifyHadaConjugationKey('기록하였던')).toBe(true);
    expect(isUnifyHadaConjugationKey('기록해라')).toBe(true);
    expect(isUnifyHadaConjugationKey('기록하다')).toBe(true);
    expect(isUnifyHadaConjugationKey('기록하고')).toBe(true);
  });

  it('단음절 어간·명사 자체는 제외한다', () => {
    expect(isUnifyHadaConjugationKey('하라')).toBe(false);
    expect(isUnifyHadaConjugationKey('북한')).toBe(false);
    expect(isUnifyHadaConjugationKey('기록')).toBe(false);
    expect(isUnifyHadaConjugationKey('경리업무')).toBe(false);
  });

  it('단합하여도 잡는다', () => {
    expect(isUnifyHadaConjugationKey('단합하여')).toBe(true);
  });
});

describe('isUnifyIdaConjugationKey', () => {
  it('명사+이다 활용을 잡는다', () => {
    expect(isUnifyIdaConjugationKey('과학자였던')).toBe(true);
    expect(isUnifyIdaConjugationKey('교사였다')).toBe(true);
    expect(isUnifyIdaConjugationKey('학생이다')).toBe(true);
    expect(isUnifyIdaConjugationKey('학생이며')).toBe(true);
  });

  it('의존명사 1음절+이다 활용을 잡는다', () => {
    expect(isUnifyIdaConjugationKey('것이고')).toBe(true);
    expect(isUnifyIdaConjugationKey('것인데')).toBe(true);
  });

  it('단음절 어간·일반 명사는 제외한다', () => {
    expect(isUnifyIdaConjugationKey('였던')).toBe(false);
    expect(isUnifyIdaConjugationKey('과학자')).toBe(false);
    expect(isUnifyIdaConjugationKey('한국인')).toBe(false);
    expect(isUnifyIdaConjugationKey('경리업무')).toBe(false);
  });
});

describe('isUnifyJosaGluedNoiseKey', () => {
  it('명사+하다·이다 활용도 목록 잡음으로 본다', () => {
    expect(isUnifyJosaGluedNoiseKey('기록하라')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('기록하였던')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('단합하여')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('과학자였던')).toBe(true);
  });

  it('의존명사+조사+명사·활용+명사 글루도 1차 리스트로 잡는다', () => {
    expect(isUnifyJosaGluedNoiseKey('것을공무원')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('것도공무원')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('곳에서공무원')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('글은공무원')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('것이고공무원')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('가정하고공무원')).toBe(true);
  });
});

describe('isUnifyJosaPlusPredicateKey', () => {
  it('조사+용언·어간+조사+용언을 잡는다', () => {
    expect(isUnifyJosaPlusPredicateKey('을하다')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('이되다')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('역할을하다')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('회사에서하다')).toBe(true);
  });

  it('활용형 꼬리(보자)도 조사+용언으로 잡는다', () => {
    expect(isUnifyJosaPlusPredicateKey('금리인상을보자')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('담론을보자')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('답변을보자')).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('을보자')).toBe(true);
  });

  it('사전 API 용언 키면 활용 휴리스틱 밖 꼬리도 조사 구조로 잡는다', () => {
    expect(
      isUnifyJosaPlusPredicateKey('정책을펼치자', {
        stdictPredicateKeys: new Set(['정책을펼치자']),
      }),
    ).toBe(true);
    expect(isUnifyJosaPlusPredicateKey('정책을펼치자')).toBe(false);
  });

  it('일반 용언·보조 꼬리는 제외하지 않는다', () => {
    expect(isUnifyJosaPlusPredicateKey('살펴보다')).toBe(false);
    expect(isUnifyJosaPlusPredicateKey('하다')).toBe(false);
    expect(isUnifyJosaPlusPredicateKey('보다')).toBe(false);
    expect(isUnifyJosaPlusPredicateKey('만들어')).toBe(false);
  });
});

describe('isUnifyJosaPlusNounKey / isUnifyNounPlusJosaKey', () => {
  it('@+조사+명사·어간+조사+명사를 잡는다', () => {
    expect(isUnifyJosaPlusNounKey('을시장')).toBe(true);
    expect(isUnifyJosaPlusNounKey('가치를평가')).toBe(true);
    expect(isUnifyJosaPlusNounKey('시장을개방')).toBe(true);
  });

  it('명사+조사(시장을@)를 잡는다', () => {
    expect(isUnifyNounPlusJosaKey('시장을')).toBe(true);
    expect(isUnifyNounPlusJosaKey('정부에서')).toBe(true);
    expect(isUnifyNounPlusJosaKey('경제가', { asSeriesAffix: true })).toBe(
      true,
    );
    // 가치평가 끝 '가' — 키 전체 STRICT에서는 제외
    expect(isUnifyNounPlusJosaKey('가치평가')).toBe(false);
  });

  it('일반 명사·용언은 제외하지 않는다', () => {
    expect(isUnifyJosaPlusNounKey('금융시장')).toBe(false);
    expect(isUnifyJosaPlusNounKey('살펴보다')).toBe(false);
    expect(isUnifyNounPlusJosaKey('살펴보다')).toBe(false);
    expect(isUnifyNounPlusJosaKey('금융시장')).toBe(false);
    expect(isUnifyJosaGluedNoiseKey('역할을하다')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('가치를평가')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('시장을')).toBe(true);
    expect(isUnifyJosaGluedNoiseKey('금융시장')).toBe(false);
  });
});

describe('dropJosaPlusPredicateFromGroups', () => {
  it('용언 단일 묶음은 목록에서 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'predicate',
        clusters: [
          { key: '역할을하다', variants: ['역할을하다', '역할을 하다'] },
          { key: '살펴보다', variants: ['살펴보다', '살펴 보다'] },
        ],
      },
    ]);
    expect(groups).toEqual([]);
  });

  it('@버려라 계열은 통째로 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'series',
        affix: '버려라',
        affixType: 'suffix',
        label: '@버려라',
        clusters: [
          { key: '잊어버려라', variants: ['잊어버려라', '잊어 버려라'] },
          { key: '흘려버려라', variants: ['흘려버려라', '흘려 버려라'] },
        ],
      },
      {
        type: 'single',
        clusters: [
          { key: '금융시장', variants: ['금융 시장', '금융시장'] },
        ],
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].clusters.map((c) => c.key)).toEqual(['금융시장']);
  });

  it('단일에서 가치를평가·시장을 도 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'single',
        clusters: [
          { key: '가치를평가', variants: ['가치를 평가', '가치를평가'] },
          { key: '시장을', variants: ['시장을', '시장 을'] },
          { key: '금융시장', variants: ['금융 시장', '금융시장'] },
        ],
      },
    ]);
    expect(groups[0].clusters.map((c) => c.key)).toEqual(['금융시장']);
  });

  it('단일 구간에서도 금리인상을보자를 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'single',
        clusters: [
          { key: '금리인상을보자', variants: ['금리인상을 보자', '금리인상을보자'] },
          { key: '금융시장', variants: ['금융 시장', '금융시장'] },
        ],
      },
    ]);
    expect(groups[0].clusters.map((c) => c.key)).toEqual(['금융시장']);
  });

  it('@을하다 계열은 통째로 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'series',
        affix: '을하다',
        affixType: 'suffix',
        label: '@을하다',
        clusters: [
          { key: '역할을하다', variants: ['역할을하다', '역할을 하다'] },
        ],
      },
    ]);
    expect(groups).toEqual([]);
  });

  it('시장을@ 계열도 통째로 뺀다', () => {
    const groups = dropJosaPlusPredicateFromGroups([
      {
        type: 'series',
        affix: '시장을',
        affixType: 'prefix',
        label: '시장을@',
        clusters: [
          { key: '시장을개방', variants: ['시장을 개방', '시장을개방'] },
        ],
      },
    ]);
    expect(groups).toEqual([]);
  });
});
