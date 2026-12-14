import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  clearStdictPosIndexCache,
  setStdictPosIndexForTests,
} from './stdictPosIndex.js';
import {
  attachAuxiliaryVerbPairFields,
  splitBonBojoMorph,
} from './auxiliaryMorphFilter.js';

/** 분석기가 본용언을 잘못 낸 경우를 흉내 낸다. */
function wrongSplit(mainStr, ecStr, auxStr, surface, auxStem) {
  const auxAt = surface.indexOf(auxStr);
  const tokens = [
    { str: mainStr, tag: 'VV', position: 0, length: auxAt - 1 },
    { str: ecStr, tag: 'EC', position: auxAt - 1, length: 1 },
    { str: auxStem, tag: 'VX', position: auxAt, length: auxStr.length },
  ];
  return splitBonBojoMorph({ tokens }, auxStem, surface, {
    analyze: () => ({ tokens: [] }),
  });
}

describe('④ 본용언 기본형을 표면으로 바로잡는다', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(
      JSON.parse(
        readFileSync(
          new URL('../../public/data/stdict-pos-index.json', import.meta.url),
          'utf8',
        ),
      ),
    );
  }, 30_000);

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('날려버리길·달아둔·숨겨둔·담겨있다', () => {
    expect(wrongSplit('나', '어', '버리', '날려버리길', '버리').main).toBe('날리다');
    expect(wrongSplit('닫', '아', '둔', '달아둔', '두').main).toBe('달다');
    expect(wrongSplit('숨', '어', '둔', '숨겨둔', '두').main).toBe('숨기다');
    expect(wrongSplit('담', '어', '있', '담겨있다', '있').main).toBe('담기다');
  });

  it('다잡아 본다 → 다잡다', () => {
    const tokens = [
      { str: '다', tag: 'MAG', position: 0, length: 1 },
      { str: '잡', tag: 'VV', position: 1, length: 1 },
      { str: '아', tag: 'EC', position: 2, length: 1 },
      { str: '보', tag: 'VX', position: 4, length: 1 },
      { str: 'ᆫ다', tag: 'EF', position: 4, length: 2 },
    ];
    expect(
      splitBonBojoMorph({ tokens }, '보', '다잡아 본다', {
        analyze: () => ({ tokens: [] }),
      }).main,
    ).toBe('다잡다');
  });

  it('맞는 기본형·불규칙·르 불규칙은 그대로 둔다', () => {
    expect(wrongSplit('듣', '어', '보', '들어보', '보').main).toBe('듣다');
    expect(wrongSplit('따르', '아', '주', '따라주', '주').main).toBe('따르다');
    expect(wrongSplit('살피', '어', '보', '살펴보', '보').main).toBe('살피다');
  });

  it('올라다·굴러다·따라다·내다다·들다(들어보)를 사전 원형으로 바로잡는다', () => {
    expect(wrongSplit('올라', '아', '가', '올라가면', '가').main).toBe('오르다');
    expect(wrongSplit('굴러', '어', '가', '굴러가면', '가').main).toBe('구르다');
    expect(wrongSplit('흘러', '어', '가', '흘러가면', '가').main).toBe('흐르다');
    expect(wrongSplit('따라', '아', '오', '따라온', '오').main).toBe('따르다');
    expect(wrongSplit('들', '어', '가', '들어가면', '가').main).toBe('들다');
    expect(wrongSplit('들', '어', '보', '들어보았는가', '보').main).toBe('듣다');
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '내다', tag: 'VV', position: 0, length: 2 },
            { str: '아', tag: 'EC', position: 2, length: 1 },
            { str: '보', tag: 'VX', position: 2, length: 1 },
          ],
        },
        '보',
        '내다봤다',
        { analyze: () => ({ tokens: [] }) },
      ).main,
    ).toBe('내다');
    expect(
      splitBonBojoMorph(
        {
          tokens: [
            { str: '다르', tag: 'VV', position: 0, length: 2 },
            { str: '아', tag: 'EC', position: 2, length: 1 },
            { str: '있', tag: 'VX', position: 4, length: 1 },
          ],
        },
        '있',
        '다다라 있었',
        { analyze: () => ({ tokens: [] }) },
      ).main,
    ).toBe('다다르다');
  });

  it('동사 + 하다(따라 해)는 ④에서 뺀다', () => {
    const analyze = () => ({
      tokens: [
        { str: '따르', tag: 'VV', position: 0, length: 1 },
        { str: '아', tag: 'EC', position: 1, length: 1 },
        { str: '하', tag: 'VX', position: 3, length: 1 },
        { str: '어', tag: 'EF', position: 3, length: 1 },
      ],
    });
    const groups = attachAuxiliaryVerbPairFields(
      [
        {
          patternKind: 'auxiliary-verb',
          bonBojoItemId: 'verb-hada',
          instances: [{ matchedText: '따라 해', pageNum: 1, index: 0 }],
        },
      ],
      { analyze },
    );
    expect(groups[0].instances).toEqual([]);
  });
});
