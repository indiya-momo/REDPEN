import { describe, expect, it } from 'vitest';
import {
  findManEokJoSpacingHits,
  findManEokJoSpacingInPages,
} from './manEokJoSpacing.js';

describe('findManEokJoSpacingHits — S3-3 split', () => {
  it('3만4천 → 3만 4천', () => {
    const hits = findManEokJoSpacingHits('인구는 3만4천 명이다.');
    expect(hits).toEqual([
      expect.objectContaining({
        matchedText: '3만4천',
        suggestedText: '3만 4천',
        kind: 'split',
      }),
    ]);
  });

  it('47억5천만 → 47억 5천만', () => {
    const hits = findManEokJoSpacingHits('규모 47억5천만 원');
    expect(hits[0]).toMatchObject({
      matchedText: '47억5천만',
      suggestedText: '47억 5천만',
      kind: 'split',
    });
  });

  it('이미 띄어 쓴 3만 4천·47억 5천만은 KEEP', () => {
    expect(findManEokJoSpacingHits('3만 4천')).toEqual([]);
    expect(findManEokJoSpacingHits('47억 5천만')).toEqual([]);
    expect(findManEokJoSpacingHits('3만 4,500')).toEqual([]);
  });
});

describe('findManEokJoSpacingHits — S3-3 attach', () => {
  it('3 만 → 3만', () => {
    const hits = findManEokJoSpacingHits('약 3 만 이 모였다.');
    expect(hits).toEqual([
      expect.objectContaining({
        matchedText: '3 만',
        suggestedText: '3만',
        kind: 'attach',
      }),
    ]);
  });

  it('병용 예시는 KEEP', () => {
    expect(findManEokJoSpacingHits('3천')).toEqual([]);
    expect(findManEokJoSpacingHits('4만')).toEqual([]);
    expect(findManEokJoSpacingHits('90만')).toEqual([]);
  });

  it('연도+만 해도는 보조사 「만」이라 붙이지 않는다', () => {
    expect(findManEokJoSpacingHits('작년 2022만 해도 비쌌다')).toEqual([]);
    expect(findManEokJoSpacingHits('작년\n2022\n만 해도 비쌌다')).toEqual([]);
  });

  it('연도+만은 보조사로 보고 붙이지 않는다', () => {
    expect(findManEokJoSpacingHits('작년 2022 만 수준이었다')).toEqual([]);
  });

  it('줄바꿈으로 갈라진 숫자·억·조는 띄어쓰기로 보지 않는다 (PDF 글꼴 갈림 KEEP)', () => {
    expect(findManEokJoSpacingHits('약1\n조\n3,000억')).toEqual([]);
    expect(findManEokJoSpacingHits('2008\n11\n억%가 된')).toEqual([]);
    expect(findManEokJoSpacingHits('100\n42\n억 달러')).toEqual([]);
    expect(findManEokJoSpacingHits('그중600\n억 달러는')).toEqual([]);
  });

  it('같은 줄의 띄움은 여전히 잡는다', () => {
    expect(findManEokJoSpacingHits('약 1 조 원')).toEqual([
      expect.objectContaining({
        matchedText: '1 조',
        suggestedText: '1조',
        kind: 'attach',
      }),
    ]);
  });
});

describe('findManEokJoSpacingInPages', () => {
  it('쪽 번호를 붙인다', () => {
    const hits = findManEokJoSpacingInPages([
      { pageNum: 2, text: '3만4천' },
    ]);
    expect(hits[0].pageNum).toBe(2);
    expect(hits[0].suggestedText).toBe('3만 4천');
  });
});
