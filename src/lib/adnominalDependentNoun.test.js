import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ADNOMINAL_TTAE_LABEL,
  ADNOMINAL_TTAE_TIP,
  decideAdnominalDependentSplit,
  findAdnominalDependentNounHits,
  looksLikeGluedAdnominalNnb,
} from './adnominalDependentNoun.js';
import {
  clearStdictPosIndexCache,
  lookupStdictPosHits,
  setStdictPosIndexForTests,
} from './stdictPosIndex.js';
import {
  clearDeHeadwordGate,
  getDeHeadwordGateStatus,
  matchDeHeadwordGate,
  setDeHeadwordGateError,
  setDeHeadwordsForTests,
} from './stdictDeHeadwords.js';
import { resolveKiwiNodePaths, loadKiwiNode } from './kiwiMorph/loadNode.js';
import { clearKiwiInstance } from './kiwiMorph/runtime.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './kiwiMorph/morphConnectionGate.js';

describe('decideAdnominalDependentSplit (목 토큰)', () => {
  it('ETM+NNB 수 → 띄어', () => {
    expect(
      decideAdnominalDependentSplit('있을수', {
        tokens: [
          { str: '있', tag: 'VA', position: 0, length: 1 },
          { str: '을', tag: 'ETM', position: 1, length: 1 },
          { str: '수', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '있을수',
        suggestedText: '있을 수',
        kind: '수',
      }),
    );
  });

  it('거+JKO(걸) KEEP', () => {
    expect(
      decideAdnominalDependentSplit('끝난걸', {
        tokens: [
          { str: '끝나', tag: 'VV', position: 0, length: 2 },
          { str: 'ᆫ', tag: 'ETM', position: 1, length: 1 },
          { str: '거', tag: 'NNB', position: 2, length: 1 },
          { str: 'ᆯ', tag: 'JKO', position: 2, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('거+걸까 → 띄어', () => {
    expect(
      decideAdnominalDependentSplit('생각한걸까', {
        tokens: [
          { str: '생각', tag: 'NNG', position: 0, length: 2 },
          { str: '하', tag: 'XSV', position: 2, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 2, length: 1 },
          { str: '거', tag: 'NNB', position: 3, length: 1 },
          { str: '이', tag: 'VCP', position: 3, length: 1 },
          { str: 'ᆯ까', tag: 'EF', position: 3, length: 2 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '생각한걸까',
        suggestedText: '생각한 걸까',
      }),
    );
  });

  it('말한바 NNB KEEP', () => {
    expect(
      decideAdnominalDependentSplit('말한바', {
        tokens: [
          { str: '말', tag: 'NNG', position: 0, length: 1 },
          { str: '하', tag: 'XSV', position: 1, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 1, length: 1 },
          { str: '바', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('ETM+NNB 뿐 → 띄어', () => {
    expect(looksLikeGluedAdnominalNnb('갈뿐')).toBe(true);
    expect(
      decideAdnominalDependentSplit('갈뿐', {
        tokens: [
          { str: '가', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '뿐', tag: 'NNB', position: 1, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '갈뿐',
        suggestedText: '갈 뿐',
        kind: '뿐',
      }),
    );
  });

  it('ETM+NNB 대로 → 띄어', () => {
    expect(looksLikeGluedAdnominalNnb('생각한대로')).toBe(true);
    expect(
      decideAdnominalDependentSplit('생각한대로', {
        tokens: [
          { str: '생각', tag: 'NNG', position: 0, length: 2 },
          { str: '하', tag: 'XSV', position: 2, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 2, length: 1 },
          { str: '대로', tag: 'NNB', position: 3, length: 2 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '생각한대로',
        suggestedText: '생각한 대로',
        kind: '대로',
      }),
    );
  });

  it('뿐더러는 연결어미 → 없음', () => {
    expect(
      decideAdnominalDependentSplit('할뿐더러', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '뿐', tag: 'NNB', position: 1, length: 1 },
          { str: '더러', tag: 'JKB', position: 2, length: 2 },
        ],
      }),
    ).toBeNull();
  });

  it('ETM+NNB 바 → 띄어', () => {
    expect(
      decideAdnominalDependentSplit('어찌할바', {
        tokens: [
          { str: '어찌', tag: 'MAG', position: 0, length: 2 },
          { str: '하', tag: 'XSV', position: 2, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 2, length: 1 },
          { str: '바', tag: 'NNB', position: 3, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '어찌할바',
        suggestedText: '어찌할 바',
        kind: '바',
      }),
    );
  });

  it('kiwi 없으면 findHits 빈 배열', () => {
    expect(findAdnominalDependentNounHits('있을수', { kiwi: null })).toEqual(
      [],
    );
  });

  it('looksLikeGluedAdnominalNnb', () => {
    expect(looksLikeGluedAdnominalNnb('있을수')).toBe(true);
    expect(looksLikeGluedAdnominalNnb('학교')).toBe(false);
  });
});

const kiwiReady = resolveKiwiNodePaths().ready;

describe.skipIf(!kiwiReady)('golden FIX · 실제 Kiwi', () => {
  /** @type {import('kiwi-nlp').Kiwi | null} */
  let kiwi = null;

  beforeAll(async () => {
    kiwi = await loadKiwiNode({ register: false });
    expect(kiwi?.ready?.()).toBe(true);
  }, 60_000);

  it('줄바꿈으로 갈린 클수⏎록·할수⏎록은 내지 않는다', () => {
    expect(findAdnominalDependentNounHits('아기가 클수\n록 좋다. 할수\n록 쉽다.', { kiwi })).toEqual([]);
  });

  it('F01 될수 있 → 될 수', () => {
    expect(findAdnominalDependentNounHits('될수 있', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '될수',
        suggestedText: '될 수',
        kind: '수',
      }),
    ]);
  });

  it('F02 봤을거 → 봤을 거', () => {
    expect(findAdnominalDependentNounHits('봤을거', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '봤을거',
        suggestedText: '봤을 거',
        kind: '거',
      }),
    ]);
  });

  it('F03 생각한걸까 → 생각한 걸까', () => {
    expect(findAdnominalDependentNounHits('생각한걸까', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '생각한걸까',
        suggestedText: '생각한 걸까',
        kind: '거',
      }),
    ]);
  });

  it('있는것 · 잊을만큼 · 할만큼', () => {
    expect(findAdnominalDependentNounHits('있는것이다', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '있는것',
        suggestedText: '있는 것',
      }),
    ]);
    expect(
      findAdnominalDependentNounHits('고통을 잊을만큼의 고민', { kiwi }),
    ).toEqual([
      expect.objectContaining({
        matchedText: '잊을만큼',
        suggestedText: '잊을 만큼',
        kind: '만큼',
      }),
    ]);
    expect(findAdnominalDependentNounHits('할만큼', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할만큼',
        suggestedText: '할 만큼',
      }),
    ]);
  });

  it('할줄 안다 · 먹을줄도 → 줄 띄어', () => {
    expect(findAdnominalDependentNounHits('할줄 안다', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할줄',
        suggestedText: '할 줄',
        kind: '줄',
      }),
    ]);
    expect(findAdnominalDependentNounHits('먹을줄도 몰라', { kiwi })).toEqual([
      expect.objectContaining({ matchedText: '먹을줄', suggestedText: '먹을 줄' }),
    ]);
  });

  it('어찌할바 · 아는바가 · 할바를 → 바 띄어', () => {
    expect(findAdnominalDependentNounHits('어찌할바를 모르겠다', { kiwi })).toEqual(
      [
        expect.objectContaining({
          matchedText: '어찌할바',
          suggestedText: '어찌할 바',
          kind: '바',
        }),
      ],
    );
    expect(findAdnominalDependentNounHits('아는바가 있다', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '아는바',
        suggestedText: '아는 바',
        kind: '바',
      }),
    ]);
    expect(findAdnominalDependentNounHits('할바를 모르겠다', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할바',
        suggestedText: '할 바',
        kind: '바',
      }),
    ]);
  });

  it('한듯 · 할듯 · 한듯이 → 듯 띄어', () => {
    expect(findAdnominalDependentNounHits('한듯', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '한듯',
        suggestedText: '한 듯',
        kind: '듯',
      }),
    ]);
    expect(findAdnominalDependentNounHits('할듯', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할듯',
        suggestedText: '할 듯',
        kind: '듯',
      }),
    ]);
    expect(findAdnominalDependentNounHits('한듯이', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '한듯이',
        suggestedText: '한 듯이',
        kind: '듯이',
      }),
    ]);
  });

  it('갈뿐 · 할뿐 · 할뿐만 → 뿐 띄어', () => {
    expect(findAdnominalDependentNounHits('갈뿐', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '갈뿐',
        suggestedText: '갈 뿐',
        kind: '뿐',
      }),
    ]);
    expect(findAdnominalDependentNounHits('할뿐', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할뿐',
        suggestedText: '할 뿐',
        kind: '뿐',
      }),
    ]);
    expect(findAdnominalDependentNounHits('할뿐만 아니라', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '할뿐',
        suggestedText: '할 뿐',
        kind: '뿐',
      }),
    ]);
  });
});

describe('때 · 목 토큰', () => {
  it('갈때: ㄹ/ETM + 때/NNG → 갈 때', () => {
    expect(looksLikeGluedAdnominalNnb('갈때')).toBe(true);
    expect(
      decideAdnominalDependentSplit('갈때', {
        tokens: [
          { str: '가', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '때', tag: 'NNG', position: 1, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '갈때',
        suggestedText: '갈 때',
        kind: '때',
      }),
    );
  });

  it('그때: 한 명사 → 없음', () => {
    expect(
      decideAdnominalDependentSplit('그때', {
        tokens: [{ str: '그때', tag: 'NNG', position: 0, length: 2 }],
      }),
    ).toBeNull();
  });

  it('분석 없음만 실패로 세고, 토큰 1개는 세지 않는다', () => {
    clearMorphConnectionFailure();
    expect(decideAdnominalDependentSplit('그때', null)).toBeNull();
    expect(isMorphConnectionFailed()).toBe(true);
    clearMorphConnectionFailure();
    expect(
      decideAdnominalDependentSplit('그때', {
        tokens: [{ str: '그때', tag: 'NNG', position: 0, length: 2 }],
      }),
    ).toBeNull();
    expect(isMorphConnectionFailed()).toBe(false);
  });
});

describe.skipIf(!kiwiReady)('golden KEEP · 실제 Kiwi', () => {
  /** @type {import('kiwi-nlp').Kiwi | null} */
  let kiwi = null;

  beforeAll(async () => {
    clearKiwiInstance();
    kiwi = await loadKiwiNode({ register: false });
  }, 60_000);

  afterAll(() => {
    clearKiwiInstance();
  });

  it.each([
    ['K01', '할수록'],
    ['K02', '끝난걸'],
    ['K03', '할걸'],
    ['K04', '어떤지 몰라'],
    ['K05', '말한바와 같이'],
    ['K-ba-in', '일인바 책임진다'],
    ['K-ba-alba', '알바를 구한다'],
    ['K-ba-spaced', '할 바 없다'],
    ['K-ba-geomto', '검토한바'],
    ['K-ba-josa', '조사한바'],
    ['K-ba-claim', '주장하는바'],
    ['K06', '한 걸 알았다'],
    ['K-mag', '그만큼 깊다'],
    ['K-mag2', '이만큼'],
    ['K-noun', '키만큼'],
    ['K-su', '선수'],
    ['K-byeol', '별수 없이'],
    ['K-mal', '말수가 적다'],
    ['K-sal', '살수차'],
    ['K-geot', '그것은 없다'],
    ['K-ttae-geu', '그때'],
    ['K-ttae-eottae', '어때'],
    ['K-ttae-spaced', '갈 때'],
    ['K-ppun-jx', '이것뿐'],
    ['K-ppun-mag', '사뿐'],
    ['K-ppun-spaced', '갈 뿐'],
    ['K-ppun-deoreo', '할뿐더러'],
    ['K-ppun-deoreo2', '먹었을뿐더러'],
    ['K-daero-mag', '그대로'],
    ['K-daero-jx', '법대로'],
    ['K-daero-spaced', '생각한 대로'],
    ['K-deut-aux', '한듯하다'],
    ['K-deut-geureol', '그럴듯한데'],
    ['K-deut-spaced', '한 듯'],
    ['K-deut-haess', '올듯했다'],
    ['K-deut-haeseo', '올듯해서'],
    ['K-deut-hamnida', '올듯합니다'],
    ['K-deut-hal', '올듯할'],
    ['K-deut-ham', '올듯함'],
    ['K-deut-handeuthaess', '한듯했다'],
    ['K-deut-eomi', '쓰듯'],
    ['K-deut-eomi2', '먹듯이'],
    ['K-deut-eomi3', '쉬듯'],
    ['K-deut-eomi4', '물 쓰듯'],
    ['K-jul-mm', '한줄 요약'],
    ['K-jul-nng', '날줄과 씨줄'],
    ['K-jul-blood', '핏줄'],
    ['K-jul-gi', '한줄기 빛'],
    ['K-jul-spaced', '할 줄 안다'],
  ])('%s %s', (_id, input) => {
    expect(findAdnominalDependentNounHits(input, { kiwi })).toEqual([]);
  });

  it('위엄있·재미있다 — 관형사형+의존명사 아님', () => {
    expect(findAdnominalDependentNounHits('단단하게 위엄있다', { kiwi })).toEqual(
      [],
    );
    expect(findAdnominalDependentNounHits('재미있다', { kiwi })).toEqual([]);
  });

  it('분석 표본: 할수록은 EC', () => {
    const a = analyzeLine('할수록', { kiwi });
    expect(a?.tokens?.some((t) => t.tag === 'EC')).toBe(true);
  });
});


describe('데 · 목 토큰 (kiwi-nlp@0.23.0 기록용 목)', () => {
  it('looksLikeGluedAdnominalNnb: 갈데', () => {
    expect(looksLikeGluedAdnominalNnb('갈데')).toBe(true);
  });

  it('갈데: 가/VV + ㄹ/ETM + 데/NNB → 갈 데', () => {
    expect(
      decideAdnominalDependentSplit('갈데', {
        tokens: [
          { str: '가', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '데', tag: 'NNB', position: 1, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '갈데',
        suggestedText: '갈 데',
        kind: '데',
      }),
    );
  });

  it('하는데: 하/VV + 는데/EC → 없음', () => {
    expect(
      decideAdnominalDependentSplit('하는데', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: '는데', tag: 'EC', position: 1, length: 2 },
        ],
      }),
    ).toBeNull();
  });

  it('하는데다: 는/ETM + 데/NNB + 다/JX → 하는 데', () => {
    expect(
      decideAdnominalDependentSplit('하는데다', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: '는', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
          { str: '다', tag: 'JX', position: 3, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '하는데',
        suggestedText: '하는 데',
        kind: '데',
      }),
    );
  });

  it('하는데에도: 데/NNB + 에/JKB + 도/JX → 하는 데', () => {
    expect(
      decideAdnominalDependentSplit('하는데에도', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: '는', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
          { str: '에', tag: 'JKB', position: 3, length: 1 },
          { str: '도', tag: 'JX', position: 4, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '하는데',
        suggestedText: '하는 데',
        kind: '데',
      }),
    );
  });

  it('좋은데가: 은/ETM + 데/NNB + 가/JKS → 좋은 데', () => {
    expect(
      decideAdnominalDependentSplit('좋은데가', {
        tokens: [
          { str: '좋', tag: 'VA', position: 0, length: 1 },
          { str: '은', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
          { str: '가', tag: 'JKS', position: 3, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '좋은데',
        suggestedText: '좋은 데',
        kind: '데',
      }),
    );
  });

  it('앉은데를: 은/ETM + 데/NNB + 를/JKO → 앉은 데', () => {
    expect(
      decideAdnominalDependentSplit('앉은데를', {
        tokens: [
          { str: '앉', tag: 'VV', position: 0, length: 1 },
          { str: '은', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
          { str: '를', tag: 'JKO', position: 3, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '앉은데',
        suggestedText: '앉은 데',
        kind: '데',
      }),
    );
  });

  it('간데: ㄴ/ETM + 데/NNB, 조사 없음 → 없음(가드 4)', () => {
    expect(
      decideAdnominalDependentSplit('간데', {
        tokens: [
          { str: '가', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '데', tag: 'NNB', position: 1, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('없는데·없는데도 → 없음(가드)', () => {
    expect(
      decideAdnominalDependentSplit('없는데', {
        tokens: [
          { str: '없', tag: 'VA', position: 0, length: 1 },
          { str: '는', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBeNull();
    expect(
      decideAdnominalDependentSplit('없는데도', {
        tokens: [
          { str: '없', tag: 'VA', position: 0, length: 1 },
          { str: '는', tag: 'ETM', position: 1, length: 1 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
          { str: '도', tag: 'JX', position: 3, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('ETM+NNB 듯 → 띄어', () => {
    expect(looksLikeGluedAdnominalNnb('한듯')).toBe(true);
    expect(
      decideAdnominalDependentSplit('한듯', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '듯', tag: 'NNB', position: 1, length: 1 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '한듯',
        suggestedText: '한 듯',
        kind: '듯',
      }),
    );
  });

  it('한듯이: 듯이/NNB → 한 듯이', () => {
    expect(
      decideAdnominalDependentSplit('한듯이', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '듯이', tag: 'NNB', position: 1, length: 2 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '한듯이',
        suggestedText: '한 듯이',
        kind: '듯이',
      }),
    );
  });

  it('한듯하다: 듯+하는 제47항 → 없음', () => {
    expect(
      decideAdnominalDependentSplit('한듯하다', {
        tokens: [
          { str: '하', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 0, length: 1 },
          { str: '듯', tag: 'NNB', position: 1, length: 1 },
          { str: '하', tag: 'XSA', position: 2, length: 1 },
          { str: '다', tag: 'EF', position: 3, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('올듯했다: 듯+하/XSA → 없음', () => {
    expect(
      decideAdnominalDependentSplit('올듯했다', {
        tokens: [
          { str: '오', tag: 'VV', position: 0, length: 1 },
          { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
          { str: '듯', tag: 'NNB', position: 1, length: 1 },
          { str: '하', tag: 'XSA', position: 2, length: 1 },
          { str: '었', tag: 'EP', position: 2, length: 1 },
          { str: '다', tag: 'EF', position: 3, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('그럴듯한데도: 듯+하는 제47항, 데는 EC → 없음', () => {
    expect(
      decideAdnominalDependentSplit('그럴듯한데도', {
        tokens: [
          { str: '그렇', tag: 'VA-I', position: 0, length: 2 },
          { str: 'ᆯ', tag: 'ETM', position: 1, length: 1 },
          { str: '듯', tag: 'NNB', position: 2, length: 1 },
          { str: '하', tag: 'XSA', position: 3, length: 1 },
          { str: 'ᆫ데', tag: 'EC', position: 4, length: 1 },
          { str: '도', tag: 'JX', position: 5, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('듯/NNB 다음의 조사 없는 한/ETM + 데/NNB → 없음(건너뛴 뒤에도 가드 4)', () => {
    expect(
      decideAdnominalDependentSplit('예쁜듯한데', {
        tokens: [
          { str: '예쁘', tag: 'VA', position: 0, length: 2 },
          { str: 'ᆫ', tag: 'ETM', position: 1, length: 1 },
          { str: '듯', tag: 'NNB', position: 2, length: 1 },
          { str: '하', tag: 'XSA', position: 3, length: 1 },
          { str: 'ᆫ', tag: 'ETM', position: 3, length: 1 },
          { str: '데', tag: 'NNB', position: 4, length: 1 },
        ],
      }),
    ).toBeNull();
  });

  it('아무데: 아무/MM + 데/NNB → 없음', () => {
    expect(
      decideAdnominalDependentSplit('아무데', {
        tokens: [
          { str: '아무', tag: 'MM', position: 0, length: 2 },
          { str: '데', tag: 'NNB', position: 2, length: 1 },
        ],
      }),
    ).toBeNull();
  });
});

describe('데 표제어 게이트', () => {
  afterAll(() => {
    clearDeHeadwordGate();
  });

  it('주입: 쓸데없는은 어간 쓸데없으로 맞음', () => {
    setDeHeadwordsForTests({
      meta: { sourceDate: '20261106' },
      entries: [
        { raw: '쓸데-없다', surface: '쓸데없다', stem: '쓸데없', poses: '형용사' },
      ],
    });
    expect(matchDeHeadwordGate('쓸데없는')?.how).toBe('접두');
    expect(matchDeHeadwordGate('갈데')).toBeNull();
    expect(getDeHeadwordGateStatus().ok).toBe(true);
    expect(getDeHeadwordGateStatus().count).toBe(1);
  });

  it('로드 실패 시 조용히 끄지 않고 표시', () => {
    setDeHeadwordGateError('데 표제어 게이트를 읽지 못했다 (404).');
    const st = getDeHeadwordGateStatus();
    expect(st.ok).toBe(false);
    expect(st.state).toBe('error');
    expect(st.message).toMatch(/읽지 못했다/);
  });
});


describe.skipIf(!kiwiReady)('데 · 실제 Kiwi (kiwi-nlp@0.23.0)', () => {
  /** @type {import('kiwi-nlp').Kiwi | null} */
  let kiwi = null;

  beforeAll(async () => {
    setDeHeadwordsForTests({
      meta: { sourceDate: '20261106' },
      entries: [
        { raw: '쓸데-없다', surface: '쓸데없다', stem: '쓸데없', poses: '형용사' },
        { raw: '쓸데없-이', surface: '쓸데없이', stem: '쓸데없이', poses: '부사' },
        { raw: '난데-없다', surface: '난데없다', stem: '난데없', poses: '형용사' },
        { raw: '난데없-이', surface: '난데없이', stem: '난데없이', poses: '부사' },
        { raw: '간데-없다', surface: '간데없다', stem: '간데없', poses: '형용사' },
        { raw: '간데없-이', surface: '간데없이', stem: '간데없이', poses: '부사' },
        { raw: '온데간데-없다', surface: '온데간데없다', stem: '온데간데없', poses: '형용사' },
        { raw: '온데간데없-이', surface: '온데간데없이', stem: '온데간데없이', poses: '부사' },
      ],
    });
    kiwi = await loadKiwiNode({ register: false });
    expect(kiwi?.ready?.()).toBe(true);
  }, 60_000);

  afterAll(() => {
    clearDeHeadwordGate();
  });

  it.each([
    ['갈데', '갈 데'],
    ['있을데', '있을 데'],
    ['먹을데', '먹을 데'],
    ['할데', '할 데'],
    ['갈데가', '갈 데'],
    ['거부한데다', '거부한 데'],
    ['늘어난데다', '늘어난 데'],
    ['산적한데다', '산적한 데'],
    ['하는데다', '하는 데'],
    ['좋은데가', '좋은 데'],
    ['앉은데를', '앉은 데'],
    ['하는데에도', '하는 데'],
  ])('잡을 것 %s → %s', (input, suggested) => {
    const hits = findAdnominalDependentNounHits(input, { kiwi });
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]).toEqual(
      expect.objectContaining({
        suggestedText: suggested,
        kind: '데',
      }),
    );
  });

  it.each([
    '하는데',
    '있는데',
    '좋은데',
    '그런데',
    '근데',
    '한데',
    '있던데',
    '갈텐데',
    '예쁜데',
    '갔는데',
    '간데',
  ])('안 잡을 것 %s', (input) => {
    expect(findAdnominalDependentNounHits(input, { kiwi })).toEqual([]);
  });

  it.each([
    '없는데',
    '없는데도',
    '형편없는데',
    '심화되는데도',
    '그럴듯한데도',
  ])('회귀 오탐 표면 %s → 없음', (input) => {
    expect(findAdnominalDependentNounHits(input, { kiwi })).toEqual([]);
  });

  it.each([
    '쓸데없는',
    '쓸데없이',
    '난데없이',
    '간데없이',
    '온데간데없이',
  ])('게이트 %s → 없음', (input) => {
    expect(findAdnominalDependentNounHits(input, { kiwi })).toEqual([]);
  });
});

function kiwiWith(tokenMap) {
  return {
    ready: () => true,
    analyze(text) {
      return { tokens: tokenMap[String(text)] ?? [] };
    },
  };
}

describe('무렵·녘·때문·동안', () => {
  it('힌트에 들고, 관형사형 뒤에서만 띄운다', () => {
    expect(looksLikeGluedAdnominalNnb('해질무렵')).toBe(true);
    expect(looksLikeGluedAdnominalNnb('눈앞')).toBe(false);
    expect(
      decideAdnominalDependentSplit('해질무렵', {
        tokens: [
          { str: '해', tag: 'NNG', position: 0, length: 1 },
          { str: '질', tag: 'ETM', position: 1, length: 1 },
          { str: '무렵', tag: 'NNB', position: 2, length: 2 },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        matchedText: '해질무렵',
        suggestedText: '해질 무렵',
        kind: '무렵',
      }),
    );
    expect(
      decideAdnominalDependentSplit('된때문', {
        tokens: [
          { str: '된', tag: 'ETM', position: 0, length: 1 },
          { str: '때문', tag: 'NNB', position: 1, length: 2 },
        ],
      })?.suggestedText,
    ).toBe('된 때문');
    expect(
      decideAdnominalDependentSplit('사는동안', {
        tokens: [
          { str: '사', tag: 'VV', position: 0, length: 1 },
          { str: '는', tag: 'ETM', position: 1, length: 1 },
          { str: '동안', tag: 'NNB', position: 2, length: 2 },
        ],
      })?.suggestedText,
    ).toBe('사는 동안');
    expect(
      decideAdnominalDependentSplit('그때문', {
        tokens: [
          { str: '그', tag: 'MM', position: 0, length: 1 },
          { str: '때문', tag: 'NNB', position: 1, length: 2 },
        ],
      }),
    ).toBeNull();
    expect(
      decideAdnominalDependentSplit('이것때문', {
        tokens: [
          { str: '이것', tag: 'NP', position: 0, length: 2 },
          { str: '때문', tag: 'NNB', position: 2, length: 2 },
        ],
      }),
    ).toBeNull();
    expect(
      decideAdnominalDependentSplit('일주일동안', {
        tokens: [
          { str: '일주일', tag: 'NNG', position: 0, length: 3 },
          { str: '동안', tag: 'NNB', position: 3, length: 2 },
        ],
      }),
    ).toBeNull();
  });

  it('색인이 없으면 무렵·녘은 내지 않는다', () => {
    clearStdictPosIndexCache();
    const kiwi = kiwiWith({
      해질무렵: [
        { str: '해', tag: 'NNG', position: 0, length: 1 },
        { str: '질', tag: 'ETM', position: 1, length: 1 },
        { str: '무렵', tag: 'NNB', position: 2, length: 2 },
      ],
    });
    expect(findAdnominalDependentNounHits('해질무렵', { kiwi })).toEqual([]);
  });

  it('표제어로 넣으면 해질녘은 침묵하고 해질무렵은 띄운다', () => {
    setStdictPosIndexForTests({
      index: {
        해질녘: [{ word: '해질녘', pos: '명사' }],
        저물녘: [{ word: '저물-녘', pos: '명사' }],
      },
    });
    const kiwi = kiwiWith({
      해질녘: [
        { str: '해', tag: 'NNG', position: 0, length: 1 },
        { str: '질', tag: 'ETM', position: 1, length: 1 },
        { str: '녘', tag: 'NNB', position: 2, length: 1 },
      ],
      해질무렵: [
        { str: '해', tag: 'NNG', position: 0, length: 1 },
        { str: '질', tag: 'ETM', position: 1, length: 1 },
        { str: '무렵', tag: 'NNB', position: 2, length: 2 },
      ],
      저물녘에: [
        { str: '저물', tag: 'VV', position: 0, length: 2 },
        { str: '녘', tag: 'NNB', position: 2, length: 1 },
        { str: '에', tag: 'JKB', position: 3, length: 1 },
      ],
    });
    const hits = findAdnominalDependentNounHits('해질녘과 해질무렵, 저물녘에', {
      kiwi,
    });
    expect(hits.map((hit) => [hit.matchedText, hit.suggestedText])).toEqual([
      ['해질무렵', '해질 무렵'],
    ]);
    clearStdictPosIndexCache();
  });
});

describe('무렵·녘·때문·동안 실색인', () => {
  beforeAll(() => {
    const data = JSON.parse(
      readFileSync(
        new URL('../../public/data/stdict-pos-index.json', import.meta.url),
        'utf8',
      ),
    );
    setStdictPosIndexForTests(data);
  });

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('등재 명사는 침묵하고, 없는 해질무렵은 띄운다', () => {
    expect(lookupStdictPosHits('저물녘').some((hit) => hit.pos === '명사')).toBe(
      true,
    );
    expect(lookupStdictPosHits('새벽녘').some((hit) => hit.pos === '명사')).toBe(
      true,
    );
    expect(lookupStdictPosHits('그동안').length).toBeGreaterThan(0);
    expect(lookupStdictPosHits('한동안').length).toBeGreaterThan(0);
    expect(lookupStdictPosHits('해질무렵')).toEqual([]);
    // 색인(2026-11-06)에는 해질녘 표제어가 없다. 있으면 위 주입 테스트처럼 침묵한다.
    expect(lookupStdictPosHits('해질녘')).toEqual([]);
    expect(lookupStdictPosHits('줄때').some((hit) => hit.pos === '명사')).toBe(
      true,
    );
    expect(lookupStdictPosHits('갈때')).toEqual([]);
    expect(lookupStdictPosHits('되는대로').length).toBeGreaterThan(0);
    expect(lookupStdictPosHits('생각한대로')).toEqual([]);

    const daeroKiwi = kiwiWith({
      생각한대로: [
        { str: '생각', tag: 'NNG', position: 0, length: 2 },
        { str: '하', tag: 'XSV', position: 2, length: 1 },
        { str: 'ᆫ', tag: 'ETM', position: 2, length: 1 },
        { str: '대로', tag: 'NNB', position: 3, length: 2 },
      ],
      되는대로: [
        { str: '되', tag: 'VV', position: 0, length: 1 },
        { str: '는', tag: 'ETM', position: 1, length: 1 },
        { str: '대로', tag: 'NNB', position: 2, length: 2 },
      ],
    });
    expect(findAdnominalDependentNounHits('생각한대로', { kiwi: daeroKiwi })).toEqual([
      expect.objectContaining({
        matchedText: '생각한대로',
        suggestedText: '생각한 대로',
        kind: '대로',
      }),
    ]);
    expect(findAdnominalDependentNounHits('되는대로', { kiwi: daeroKiwi })).toEqual(
      [],
    );

    const ttaeKiwi = kiwiWith({
      갈때: [
        { str: '가', tag: 'VV', position: 0, length: 1 },
        { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
        { str: '때', tag: 'NNG', position: 1, length: 1 },
      ],
      줄때: [
        { str: '주', tag: 'VV', position: 0, length: 1 },
        { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
        { str: '때', tag: 'NNG', position: 1, length: 1 },
      ],
    });
    expect(findAdnominalDependentNounHits('갈때', { kiwi: ttaeKiwi })).toEqual([
      expect.objectContaining({
        matchedText: '갈때',
        suggestedText: '갈 때',
        kind: '때',
        label: ADNOMINAL_TTAE_LABEL,
        tip: ADNOMINAL_TTAE_TIP,
      }),
    ]);
    expect(ADNOMINAL_TTAE_TIP).toContain('제2항');
    expect(findAdnominalDependentNounHits('줄때', { kiwi: ttaeKiwi })).toEqual(
      [],
    );

    const nnb = (surface, noun, nounLen, insertAt) => [
      { str: surface.slice(0, insertAt), tag: 'ETM', position: 0, length: insertAt },
      { str: noun, tag: 'NNB', position: insertAt, length: nounLen },
    ];
    const kiwi = kiwiWith({
      저물녘: nnb('저물녘', '녘', 1, 2),
      새벽녘: nnb('새벽녘', '녘', 1, 2),
      그동안: nnb('그동안', '동안', 2, 1),
      한동안: nnb('한동안', '동안', 2, 1),
      해질무렵: nnb('해질무렵', '무렵', 2, 2),
      해질녘: nnb('해질녘', '녘', 1, 2),
      그때문: [
        { str: '그', tag: 'MM', position: 0, length: 1 },
        { str: '때문', tag: 'NNB', position: 1, length: 2 },
      ],
      사는동안: nnb('사는동안', '동안', 2, 2),
    });
    const text = '저물녘 새벽녘 그동안 한동안 해질무렵 해질녘 그때문 사는동안';
    const by = Object.fromEntries(
      findAdnominalDependentNounHits(text, { kiwi }).map((hit) => [
        hit.matchedText,
        hit.suggestedText,
      ]),
    );
    expect(by['저물녘']).toBeUndefined();
    expect(by['새벽녘']).toBeUndefined();
    expect(by['그동안']).toBeUndefined();
    expect(by['한동안']).toBeUndefined();
    expect(by['그때문']).toBeUndefined();
    expect(by['해질무렵']).toBe('해질 무렵');
    expect(by['사는동안']).toBe('사는 동안');
    expect(by['해질녘']).toBe('해질 녘');
  });

  it('등재 명사 탈수는 띄우지 않고, 있을수는 띄운다', () => {
    expect(lookupStdictPosHits('탈수').some((hit) => hit.pos === '명사')).toBe(
      true,
    );
    const kiwi = kiwiWith({
      탈수: [
        { str: '타', tag: 'VV', position: 0, length: 1 },
        { str: 'ᆯ', tag: 'ETM', position: 0, length: 1 },
        { str: '수', tag: 'NNB', position: 1, length: 1 },
      ],
      있을수: [
        { str: '있', tag: 'VA', position: 0, length: 1 },
        { str: '을', tag: 'ETM', position: 1, length: 1 },
        { str: '수', tag: 'NNB', position: 2, length: 1 },
      ],
    });
    expect(findAdnominalDependentNounHits('탈수 증세가', { kiwi })).toEqual([]);
    expect(findAdnominalDependentNounHits('있을수', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '있을수',
        suggestedText: '있을 수',
      }),
    ]);
  });
});

describe.skipIf(!kiwiReady)('때 실색인 · 실제 Kiwi', () => {
  /** @type {import('kiwi-nlp').Kiwi | null} */
  let kiwi = null;

  beforeAll(async () => {
    const data = JSON.parse(
      readFileSync(
        new URL('../../public/data/stdict-pos-index.json', import.meta.url),
        'utf8',
      ),
    );
    setStdictPosIndexForTests(data);
    kiwi = await loadKiwiNode({ register: false });
  }, 60_000);

  afterAll(() => {
    clearStdictPosIndexCache();
    clearKiwiInstance();
  });

  it('갈때·끝날때는 띄고, 줄때·저녁때는 침묵', () => {
    expect(findAdnominalDependentNounHits('갈때', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '갈때',
        suggestedText: '갈 때',
        kind: '때',
        label: ADNOMINAL_TTAE_LABEL,
        tip: ADNOMINAL_TTAE_TIP,
      }),
    ]);
    expect(ADNOMINAL_TTAE_TIP).toContain('제2항');
    expect(findAdnominalDependentNounHits('끝날때', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '끝날때',
        suggestedText: '끝날 때',
        kind: '때',
      }),
    ]);
    expect(findAdnominalDependentNounHits('줄때', { kiwi })).toEqual([]);
    expect(findAdnominalDependentNounHits('저녁때', { kiwi })).toEqual([]);
  });

  it('생각한대로는 띄고, 되는대로는 침묵', () => {
    expect(findAdnominalDependentNounHits('생각한대로', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '생각한대로',
        suggestedText: '생각한 대로',
        kind: '대로',
      }),
    ]);
    expect(findAdnominalDependentNounHits('되는대로', { kiwi })).toEqual([]);
  });

  it('탈수는 등재 명사라 띄우지 않고, 있을수는 띄운다', () => {
    expect(findAdnominalDependentNounHits('탈수 증세가', { kiwi })).toEqual([]);
    expect(findAdnominalDependentNounHits('있을수', { kiwi })).toEqual([
      expect.objectContaining({
        matchedText: '있을수',
        suggestedText: '있을 수',
      }),
    ]);
  });
});
