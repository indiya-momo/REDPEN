import { describe, expect, it } from 'vitest';
import {
  findPunctSpacingHits,
  findPunctSpacingHitsWith,
} from './punctSpacing.js';

describe('findPunctSpacingHits — 종결·쉼표 뒤 공백', () => {
  it('않네요.반가운 → 않네요. 반가운', () => {
    expect(findPunctSpacingHits('낯설지가 않네요.반가운 얼굴')).toEqual([
      expect.objectContaining({
        matchedText: '.반',
        suggestedText: '. 반',
        kind: 'stop-space',
      }),
    ]);
  });

  it('있었습니다.우리가 · 새겼지요.이', () => {
    expect(findPunctSpacingHits('있었습니다.우리가 깊어지던')).toEqual([
      expect.objectContaining({
        matchedText: '.우',
        suggestedText: '. 우',
      }),
    ]);
    expect(findPunctSpacingHits('새겼지요.이 냉수리')).toEqual([
      expect.objectContaining({
        matchedText: '.이',
        suggestedText: '. 이',
      }),
    ]);
  });

  it('줄바꿈 뒤 한글·이미 띈 종결은 KEEP', () => {
    expect(findPunctSpacingHits('끝입니다.\n다음')).toEqual([]);
    expect(findPunctSpacingHits('끝입니다. 다음')).toEqual([]);
  });

  it('마음,오래 → 마음, 오래', () => {
    expect(findPunctSpacingHits('마음,오래 바라본')).toEqual([
      expect.objectContaining({
        matchedText: ',오',
        suggestedText: ', 오',
        kind: 'comma-space',
      }),
    ]);
  });

  it('1,500은 KEEP', () => {
    expect(findPunctSpacingHits('1,500원')).toEqual([]);
  });
});

describe('findPunctSpacingHits — 따옴표 라고·하고', () => {
  it('"가자." 라고 → "가자."라고', () => {
    expect(findPunctSpacingHits('"가자." 라고 했다')).toEqual([
      expect.objectContaining({
        matchedText: '" 라고',
        suggestedText: '"라고',
        kind: 'quote-rago',
      }),
    ]);
  });

  it('“안녕.” 이라고 → “안녕.”이라고 · 이미 붙인 것은 KEEP', () => {
    expect(findPunctSpacingHits('“안녕.” 이라고 했다')).toEqual([
      expect.objectContaining({
        matchedText: '” 이라고',
        suggestedText: '”이라고',
        kind: 'quote-rago',
      }),
    ]);
    expect(findPunctSpacingHits('“가자.”라고 했다')).toEqual([]);
  });

  it('"가자."하고 → "가자." 하고 · 이미 띈 것은 KEEP', () => {
    expect(findPunctSpacingHits('"가자."하고 나섰다')).toEqual([
      expect.objectContaining({
        matchedText: '"하고',
        suggestedText: '" 하고',
        kind: 'quote-hago',
      }),
    ]);
    expect(findPunctSpacingHits('"가자." 하고 나섰다')).toEqual([]);
  });

  it('하며·하는도 띄움', () => {
    expect(findPunctSpacingHits('‘가자.’하며')).toEqual([
      expect.objectContaining({
        matchedText: '’하며',
        suggestedText: '’ 하며',
        kind: 'quote-hago',
      }),
    ]);
    expect(findPunctSpacingHits('"끝."하는 순간')).toEqual([
      expect.objectContaining({
        matchedText: '"하는',
        suggestedText: '" 하는',
        kind: 'quote-hago',
      }),
    ]);
  });
});

describe('findPunctSpacingHits — 닫는 부호·가운뎃점·단위 점', () => {
  it('《경주멍》 은 → 《경주멍》은', () => {
    expect(findPunctSpacingHits('《경주멍》 은 마음 가는')).toEqual([
      expect.objectContaining({
        matchedText: '》 은',
        suggestedText: '》은',
        kind: 'close-josa',
      }),
    ]);
  });

  it('》 은은히는 조사 뒤 한글이라 KEEP', () => {
    expect(findPunctSpacingHits('《경주멍》 은은히')).toEqual([]);
  });

  it('줄 끝 공백 없이 다음 줄로 이어진 낱말(’ 만⏎일 = 만일)은 KEEP (베이비 위스퍼 9516줄)', () => {
    expect(findPunctSpacingHits('‘어떻게 될까?’ 만\n일 40분 동안 하다가')).toEqual([]);
  });

  it('줄 끝 공백 뒤 줄바꿈이면 낱말이 끝난 것이라 조사로 잡는다', () => {
    expect(findPunctSpacingHits('‘이것’ 만 \n보면 된다').map((h) => h.suggestedText)).toEqual([
      '’만',
    ]);
  });

  it('내함· 사리병 → 내함·사리병 · 양쪽 띄운 가운뎃점은 KEEP', () => {
    expect(findPunctSpacingHits('사리 내함· 사리병')).toEqual([
      expect.objectContaining({
        matchedText: '함· 사',
        suggestedText: '함·사',
        kind: 'middot-space',
      }),
    ]);
    expect(findPunctSpacingHits('금 · 은')).toEqual([]);
  });

  it('16.5.cm → 16.5cm · 16.5cm는 KEEP', () => {
    expect(findPunctSpacingHits('높이 16.5.cm')).toEqual([
      expect.objectContaining({
        matchedText: '16.5.cm',
        suggestedText: '16.5cm',
        kind: 'unit-dot',
      }),
    ]);
    expect(findPunctSpacingHits('높이 16.5cm')).toEqual([]);
  });
});

describe('findPunctSpacingHits — 닫는 괄호·이다 · 여는 따옴표', () => {
  it('(상황) 입니다 → (상황)입니다 · 이미 붙인 것은 KEEP', () => {
    expect(findPunctSpacingHits('(상황) 입니다.')).toEqual([
      expect.objectContaining({
        matchedText: ') 입니다',
        suggestedText: ')입니다',
        kind: 'close-josa',
      }),
    ]);
    expect(findPunctSpacingHits('(상황)입니다.')).toEqual([]);
  });

  it(') 다음은 KEEP(이다·조사가 아님)', () => {
    expect(findPunctSpacingHits('(상황) 다음')).toEqual([]);
  });

  it('워진다는‘덕 → 워진다는 ‘덕 · 이미 띄 것은 KEEP', () => {
    expect(findPunctSpacingHits('워진다는‘덕업일신\'')).toEqual([
      expect.objectContaining({
        matchedText: '는‘덕',
        suggestedText: '는 ‘덕',
        kind: 'open-quote-space',
      }),
    ]);
    expect(findPunctSpacingHits('워진다는 ‘덕업일신\'')).toEqual([]);
  });
});

describe('공백만 바뀌는 행은 앞뒤 글자를 넣는다', () => {
  it('「황남동· 출토지」는 「동· 출」→「동·출」로 보인다', () => {
    const hits = findPunctSpacingHitsWith('경주 황남동· 출토지', () => null);
    for (const hit of hits) {
      expect(hit.matchedText.trim()).not.toBe(hit.suggestedText.trim());
    }
  });
});

describe('findPunctSpacingHits — 쌍점 앞 공백', () => {
  it('미숙아 : 자고 → 미숙아: 자고 · 앞뒤 붙임 없는 쌍점은 KEEP', () => {
    const hits = findPunctSpacingHits('미숙아 : 자고, 자고');
    expect(hits).toHaveLength(1);
    expect(hits[0].kind).toBe('colon-space');
    expect(hits[0].suggestedText).toBe('아: 자');
    expect(findPunctSpacingHits('미숙아: 자고')).toEqual([]);
  });
  it('붙여 쓴 뒷말은 한 칸 띄움 · 시간·대비(7 : 00, 1:3)는 건너뜀', () => {
    expect(findPunctSpacingHits('첫날 :5분씩')[0].suggestedText).toBe('날: 5');
    expect(findPunctSpacingHits('E 7 : 00 수유')).toEqual([]);
    expect(findPunctSpacingHits('(프룬:물=1:3)')).toEqual([]);
  });
});
