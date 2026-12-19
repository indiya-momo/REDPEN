import { describe, expect, it } from 'vitest';
import { tocLineShape, tocSeriesLevels } from './tocHierarchy.js';
import { buildChapterRanges } from './chapterRanges.js';
import { editorialSheetItemPages } from './editorialSheet.js';

const e = (title, tocPage = null) => ({ title, tocPage });

/** 이름이 무엇이든(「마당」「걸음」) 되풀이되는 모양과 순서로 층을 나눈다 */
const TOC = [
  e('지은이 말 바다에게', null),
  e('들어서며', 10),
  e('첫마당 바다의 정체'),
  e('산책은 무엇일까?', 23),
  e('산책 기록의 한계', 30),
  e('둘마당 바다의 쓰임'),
  e('1걸음 바다 만들기'),
  e('새로운 바다를 열어라'),
  e('기록만으로는 부족하다', 70),
  e('2걸음 바다 바꾸기'),
  e('산책을 넓혀라', 111),
  e('끝마당 바다의 힘'),
  e('바다를 보는 관점', 238),
  e('나가며', 265),
];

describe('목차 위계 — 이름이 아니라 모양', () => {
  it('번호를 뺀 첫 낱말 모양으로 줄기를 묶는다', () => {
    expect(tocLineShape('1걸음 바다 만들기', false)).toEqual({ key: '#걸음', label: '1걸음' });
    expect(tocLineShape('Chapter 3 바다', true)).toEqual({ key: 'chapter #', label: 'Chapter 3' });
    expect(tocLineShape('첫마당 바다의 정체', false)).toEqual({ key: '…당', label: '첫마당' });
    // 조사로 끝나는 첫 낱말, 쪽수 있는 줄은 번호 없는 줄기가 아니다
    expect(tocLineShape('산책을 넓혀라', false)).toBeNull();
    expect(tocLineShape('첫마당 바다', true)).toBeNull();
  });

  it('번호 모양마다 다른 줄기: Ⅰ·I, 1., (1), 1), ①', () => {
    expect(tocLineShape('Ⅱ 바다 이야기', false)?.key).toBe('#R');
    expect(tocLineShape('II. 바다 이야기', false)?.key).toBe('#R');
    expect(tocLineShape('3.바다 이야기', false)?.key).toBe('#');
    expect(tocLineShape('(2) 산책 기록', false)?.key).toBe('(#)');
    expect(tocLineShape('4) 산책 기록', false)?.key).toBe('#)');
    expect(tocLineShape('② 산책 기록', false)?.key).toBe('○#');
    const draft = [
      e('I. 바다'), e('1. 산책'), e('(1) 기록'), e('1) 낱말'), e('2) 낱말'),
      e('(2) 기록'), e('2. 산책'), e('II. 바다'), e('1. 산책'),
    ];
    const { hits, levels } = tocSeriesLevels(draft);
    // 맨 안쪽 「1)」은 아래에 아무것도 없는 번호 꼭지라 층에 들지 않는다
    expect(levels).toBe(3);
    expect([0, 1, 2, 3].map((i) => hits.get(i)?.level)).toEqual([1, 2, 3, undefined]);
  });

  it('자간을 벌린 「제 1 장」「제 1 0 장」도 한 모양으로 읽는다', () => {
    expect(tocLineShape('제 1 장 바다', false)).toEqual({ key: '제#장', label: '제1장' });
    expect(tocLineShape('제 1 0 장 산책', false)).toEqual({ key: '제#장', label: '제10장' });
    expect(tocLineShape('제2부 바다', false)?.key).toBe('제#부');
    const { hits } = tocSeriesLevels([e('머리말', 14), e('제 1 장 바다'), e('산책', 40), e('제 2 장 바다'), e('기록', 68)]);
    expect([1, 3].map((i) => hits.get(i)?.level)).toEqual([1, 1]);
  });

  it('번호만 있고 아래에 꼭지가 없는 안쪽 줄은 장이 아니라 꼭지다', () => {
    const toc = [
      e('PART Ⅰ 바다 이야기'), e('1. 바다 규모', 1), e('2. 바다 손님', 4),
      e('PART Ⅱ 산책 이야기'), e('1. 산책 통계', 48), e('2. 산책 추이', 52),
    ];
    const { hits, levels } = tocSeriesLevels(toc);
    expect(levels).toBe(1);
    expect([0, 1, 3, 4].map((i) => hits.get(i)?.level)).toEqual([1, undefined, 1, undefined]);
    expect(buildChapterRanges(toc).map((r) => [r.kind, r.label])).toEqual([
      ['bu', 'PART Ⅰ'],
      ['bu', 'PART Ⅱ'],
    ]);
  });

  it('번호 줄이 아래에 꼭지를 거느리면 그대로 장이다', () => {
    const toc = [
      e('PART Ⅰ 바다 이야기'), e('1. 바다 규모'), e('산책', 1), e('2. 바다 손님'), e('기록', 4),
      e('PART Ⅱ 산책 이야기'), e('1. 산책 통계'), e('낱말', 48),
    ];
    expect(tocSeriesLevels(toc).levels).toBe(2);
  });

  it('맨 바깥 번호 줄기는 꼭지가 없어도 머리로 둔다', () => {
    const toc = [e('1. 바다', 10), e('2. 산책', 20), e('3. 기록', 30)];
    expect(tocSeriesLevels(toc).levels).toBe(1);
  });

  it('줄기 머리에 붙은 쪽수 없는 장식 글은 앞 차례가 아니다', () => {
    const toc = [
      e('여는 글 바다 이야기', 4),
      e('Appetizer'),
      e('Ⅰ 바다의 시대'),
      e('1장 첫 산책'),
      e('산책의 시작', 14),
      e('Soup'),
      e('Ⅱ 산책의 시대'),
      e('1장 둘째 산책'),
      e('기록의 시작', 65),
    ];
    const ranges = buildChapterRanges(toc, [], null);
    expect(ranges.filter((r) => r.kind === 'named').map((r) => r.label)).toEqual(['여는 글 바다 이야기']);
  });

  it('먼저 나오는 줄기가 위층이다', () => {
    const { hits, levels } = tocSeriesLevels(TOC);
    expect(levels).toBe(2);
    expect(hits.get(2)).toMatchObject({ label: '첫마당', level: 1 });
    expect(hits.get(6)).toMatchObject({ label: '1걸음', level: 2 });
  });

  it('첫 줄기 앞 줄은 앞 차례, 바깥 줄기는 부, 안쪽 줄기는 장', () => {
    const pages = [
      { pageNum: 5, text: '지은이 말\n바다에게\n본문' },
      { pageNum: 18, text: '바다의 정체\n첫마당' },
      { pageNum: 23, text: '산책은 무엇일까? 첫마당 이야기가 길게 이어지는 본문입니다. '.repeat(5) },
      { pageNum: 48, text: '바다의 쓰임\n둘마당' },
      { pageNum: 66, text: '1걸음\n바다 만들기' },
      { pageNum: 108, text: '2걸음\n바다 바꾸기' },
      { pageNum: 236, text: '바다의 힘\n끝마당' },
    ];
    const index = new Map(pages.map((p) => [p.pageNum, { pageNum: p.pageNum, printStart: p.pageNum, printEnd: p.pageNum }]));
    const ranges = buildChapterRanges(TOC, pages, index);
    expect(ranges.map((r) => [r.kind, r.label, r.start])).toEqual([
      ['named', '지은이 말 바다에게', 5],
      ['named', '들어서며', 10],
      ['bu', '첫마당', 18],
      ['bu', '둘마당', 48],
      ['jang', '1걸음', 66],
      ['jang', '2걸음', 108],
      ['bu', '끝마당', 236],
      ['named', '나가며', 265],
    ]);
    expect([...editorialSheetItemPages(TOC, ranges)]).toEqual([23, 30, 70, 111, 238]);
  });
});
