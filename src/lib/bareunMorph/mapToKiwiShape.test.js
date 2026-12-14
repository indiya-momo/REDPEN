import { describe, expect, it } from 'vitest';
import {
  bareunListResponseToKiwiItems,
  bareunSentenceToKiwiShape,
} from './mapToKiwiShape.js';
import { normalizeBareunTag } from './tags.js';
import { isConfirmedAuxiliaryMorph } from '../auxiliaryMorphFilter.js';

describe('bareunMorph tags', () => {
  it('숫자·문자열 태그를 세종 품사로 정규화한다', () => {
    expect(normalizeBareunTag(41)).toBe('VV');
    expect(normalizeBareunTag(42)).toBe('VX');
    expect(normalizeBareunTag('VV')).toBe('VV');
    expect(normalizeBareunTag('NNG')).toBe('NNG');
  });
});

describe('bareunSentenceToKiwiShape', () => {
  it('용언 문장은 isConfirmedAuxiliaryMorph true', () => {
    const shape = bareunSentenceToKiwiShape('살아가는', {
      tokens: [
        {
          morphemes: [
            { text: { content: '살아가', begin_offset: 0, length: 3 }, tag: 41 },
            { text: { content: '는', begin_offset: 3, length: 1 }, tag: 4 },
          ],
        },
      ],
    });
    expect(shape.tokens.map((t) => t.tag)).toEqual(['VV', 'ETM']);
    expect(isConfirmedAuxiliaryMorph(shape)).toBe(true);
  });

  it('명사+조사는 용언 미확인', () => {
    const shape = bareunSentenceToKiwiShape('신라가', {
      tokens: [
        {
          morphemes: [
            { text: { content: '신라', begin_offset: 0, length: 2 }, tag: 'NNP' },
            { text: { content: '가', begin_offset: 2, length: 1 }, tag: 'JKS' },
          ],
        },
      ],
    });
    expect(isConfirmedAuxiliaryMorph(shape)).toBe(false);
  });

  it('List 응답은 입력 순서대로 매핑한다', () => {
    const items = bareunListResponseToKiwiItems(
      ['신라가', '살아가는'],
      {
        sentences: [
          {
            text: { content: '신라가' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '신라' }, tag: 'NNP' },
                  { text: { content: '가' }, tag: 'JKS' },
                ],
              },
            ],
          },
          {
            text: { content: '살아가는' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '살아가' }, tag: 'VV' },
                  { text: { content: '는' }, tag: 'ETM' },
                ],
              },
            ],
          },
        ],
      },
    );
    expect(items).toHaveLength(2);
    expect(isConfirmedAuxiliaryMorph(items[0])).toBe(false);
    expect(isConfirmedAuxiliaryMorph(items[1])).toBe(true);
  });

  it('한 줄 입력은 한 결과로 오고 둘째 문장 위치는 원문 기준이다', () => {
    const text = '그는 웃었다. 나는 울었다.';
    const items = bareunListResponseToKiwiItems([text], {
      sentences: [
        {
          text: { content: text },
          tokens: [
            {
              morphemes: [
                { text: { content: '그', begin_offset: 0, length: 1 }, tag: 'NP' },
                { text: { content: '는', begin_offset: 1, length: 1 }, tag: 'JX' },
                { text: { content: '웃', begin_offset: 3, length: 1 }, tag: 'VV' },
                { text: { content: '었', begin_offset: 4, length: 1 }, tag: 'EP' },
                { text: { content: '다', begin_offset: 5, length: 1 }, tag: 'EF' },
                { text: { content: '.', begin_offset: 6, length: 1 }, tag: 'SF' },
                { text: { content: '나', begin_offset: 8, length: 1 }, tag: 'NP' },
                { text: { content: '는', begin_offset: 9, length: 1 }, tag: 'JX' },
                { text: { content: '울', begin_offset: 11, length: 1 }, tag: 'VV' },
                { text: { content: '었', begin_offset: 12, length: 1 }, tag: 'EP' },
                { text: { content: '다', begin_offset: 13, length: 1 }, tag: 'EF' },
                { text: { content: '.', begin_offset: 14, length: 1 }, tag: 'SF' },
              ],
            },
          ],
        },
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0].text).toBe(text);
    expect(items[0].tokens.find((t) => t.str === '나')?.position).toBe(8);
  });

  it('한 입력이 두 문장으로 쪼개져도 뒤 입력에 토큰이 밀리지 않는다', () => {
    const items = bareunListResponseToKiwiItems(
      ['첫다. 둘다.', '살아가는'],
      {
        sentences: [
          {
            text: { content: '첫다.' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '첫', begin_offset: 0, length: 1 }, tag: 'MM' },
                  { text: { content: '다', begin_offset: 1, length: 1 }, tag: 'EF' },
                  { text: { content: '.', begin_offset: 2, length: 1 }, tag: 'SF' },
                ],
              },
            ],
          },
          {
            text: { content: ' 둘다.' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '둘', begin_offset: 1, length: 1 }, tag: 'NR' },
                  { text: { content: '다', begin_offset: 2, length: 1 }, tag: 'EF' },
                  { text: { content: '.', begin_offset: 3, length: 1 }, tag: 'SF' },
                ],
              },
            ],
          },
          {
            text: { content: '살아가는' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '살아가', begin_offset: 0, length: 3 }, tag: 'VV' },
                  { text: { content: '는', begin_offset: 3, length: 1 }, tag: 'ETM' },
                ],
              },
            ],
          },
        ],
      },
    );
    expect(items).toHaveLength(2);
    expect(items[0].text).toBe('첫다. 둘다.');
    expect(items[0].tokens.map((t) => t.str).join('')).toBe('첫다.둘다.');
    expect(items[1].text).toBe('살아가는');
    expect(items[1].tokens.map((t) => t.tag)).toEqual(['VV', 'ETM']);
    expect(isConfirmedAuxiliaryMorph(items[1])).toBe(true);
    expect(items[0].tokens.find((t) => t.str === '둘')?.position).toBe(4);
  });

  it('문장 begin_offset이 원문 기준이어도 둘째 문장 위치는 원문이다', () => {
    const items = bareunListResponseToKiwiItems(['첫다. 둘다.'], {
      sentences: [
        {
          text: { content: '첫다.', begin_offset: 0 },
          tokens: [
            {
              morphemes: [
                { text: { content: '첫', begin_offset: 0, length: 1 }, tag: 'MM' },
                { text: { content: '다', begin_offset: 1, length: 1 }, tag: 'EF' },
                { text: { content: '.', begin_offset: 2, length: 1 }, tag: 'SF' },
              ],
            },
          ],
        },
        {
          text: { content: ' 둘다.', begin_offset: 3 },
          tokens: [
            {
              morphemes: [
                { text: { content: '둘', begin_offset: 4, length: 1 }, tag: 'NR' },
                { text: { content: '다', begin_offset: 5, length: 1 }, tag: 'EF' },
                { text: { content: '.', begin_offset: 6, length: 1 }, tag: 'SF' },
              ],
            },
          ],
        },
      ],
    });
    expect(items[0].tokens.find((t) => t.str === '둘')?.position).toBe(4);
  });

  it('맞추지 못하면 다른 문장 토큰을 붙이지 않는다', () => {
    const items = bareunListResponseToKiwiItems(
      ['전혀다른입력', '살아가는'],
      {
        sentences: [
          {
            text: { content: '첫다.' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '첫', begin_offset: 0, length: 1 }, tag: 'MM' },
                ],
              },
            ],
          },
          {
            text: { content: '살아가는' },
            tokens: [
              {
                morphemes: [
                  { text: { content: '살아가', begin_offset: 0, length: 3 }, tag: 'VV' },
                  { text: { content: '는', begin_offset: 3, length: 1 }, tag: 'ETM' },
                ],
              },
            ],
          },
        ],
      },
    );
    expect(items[0].tokens).toEqual([]);
    expect(items[1].tokens.map((t) => t.tag)).toEqual(['VV', 'ETM']);
  });
});
