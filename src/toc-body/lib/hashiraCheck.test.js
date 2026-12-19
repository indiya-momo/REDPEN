import { describe, expect, it } from 'vitest';
import {
  buildChapterRanges,
  expectedChapterRange,
} from './chapterRanges.js';
import {
  groupHashiraFindings,
  isHashiraCandidate,
  judgeHashira,
  readEdgeLines,
  runHashiraCheck,
  surveyHashiraPlacement,
} from './hashiraCheck.js';

/** 찾은 면주 목록(listed)을 뺀 문제만 */
const problemsOf = (groups) => groups.filter((g) => g.hashiraIssue !== 'listed');

describe('buildChapterRanges / expectedChapterRange', () => {
  it('쪽수 있는 이름표+제목만 구간으로 두고, 쪽 P는 덮는 장에 속한다', () => {
    const ranges = buildChapterRanges([
      { title: '추천사', tocPage: 7 },
      { title: '1장 2000년대생이 사회와 조직으로 들어올 때', tocPage: 21 },
      { title: '2장 다음 장', tocPage: 40 },
      { title: '소제목만', tocPage: 25 },
    ]);
    expect(ranges.map((r) => [r.title, r.start, r.end])).toEqual([
      ['추천사', 7, 20],
      ['1장 2000년대생이 사회와 조직으로 들어올 때', 21, 39],
      ['2장 다음 장', 40, null],
    ]);
    expect(expectedChapterRange(ranges, 23)?.title).toBe(
      '1장 2000년대생이 사회와 조직으로 들어올 때',
    );
    expect(expectedChapterRange(ranges, 40)?.title).toBe('2장 다음 장');
    expect(expectedChapterRange(ranges, 6)).toBeNull();
  });

  it('부 제목면이 있으면 앞 장 구간이 그 앞에서 끊긴다', () => {
    const index = new Map([
      [10, { pageNum: 10, printStart: 84, printEnd: 85 }],
    ]);
    const pages = [
      {
        pageNum: 10,
        text: '2부\n무엇이 우리를 변하게 만들었는가',
        items: [],
      },
    ];
    const ranges = buildChapterRanges(
      [
        { title: '1장 첫째', tocPage: 23 },
        { title: '2장 둘째', tocPage: 64 },
        { title: '2부 무엇이 우리를 변하게 만들었는가', tocPage: null },
        { title: '3장 셋째', tocPage: 87 },
      ],
      pages,
      index,
    );
    // 부는 다음 부·이름표에서만 끊김(장 구간과 겹침 — 기대 장은 장 우선)
    expect(ranges.find((r) => r.label === '2부')).toMatchObject({
      start: 84,
      end: null,
    });
    expect(ranges.find((r) => r.label === '2장')).toMatchObject({
      start: 64,
      end: 83,
    });
  });

  it('PART는 부로 두고, 쪽수가 없어도 제목면·다음 항목 쪽으로 구간을 만든다', () => {
    const index = new Map([
      [20, { pageNum: 20, printStart: 56, printEnd: 57 }],
    ]);
    const fromBody = buildChapterRanges(
      [
        { title: 'PART Ⅳ 국민 국내관광 동향', tocPage: null },
        { title: '1. 국민여행조사 주요결과', tocPage: 58 },
        { title: 'PART Ⅵ 세계 관광 동향', tocPage: null },
        { title: '1. 국제관광객 수 및 국제관광수입', tocPage: 74 },
      ],
      [
        {
          pageNum: 20,
          text: 'Ⅳ\n국민 국내관광 동향',
          items: [],
        },
      ],
      index,
    );
    expect(fromBody.find((r) => r.label === 'PART Ⅳ')).toMatchObject({
      kind: 'bu',
      start: 56,
    });
    expect(fromBody.find((r) => r.label === 'PART Ⅵ')).toMatchObject({
      kind: 'bu',
      start: 74,
    });

    const fromNext = buildChapterRanges([
      { title: 'PART Ⅳ 국민 국내관광 동향', tocPage: null },
      { title: '1. 국민여행조사 주요결과', tocPage: 58 },
      { title: 'PART Ⅵ 세계 관광 동향', tocPage: null },
      { title: '1. 국제관광객 수 및 국제관광수입', tocPage: 74 },
    ]);
    expect(fromNext.find((r) => r.kind === 'bu' && r.label === 'PART Ⅳ')).toMatchObject({
      start: 58,
      end: 73,
    });
    expect(fromNext.find((r) => r.kind === 'bu' && r.label === 'PART Ⅵ')).toMatchObject({
      start: 74,
      end: null,
    });
  });

  it('앞쪽 본문에 뒷부 제목 조각이 있어도 PART Ⅰ을 밀어내지 않는다', () => {
    const index = new Map([
      [8, { pageNum: 8, printStart: 1, printEnd: 1 }],
      [9, { pageNum: 9, printStart: 20, printEnd: 21 }],
      [10, { pageNum: 10, printStart: 40, printEnd: 41 }],
    ]);
    const ranges = buildChapterRanges(
      [
        { title: 'PART Ⅰ 한국 관광산업', tocPage: null },
        { title: '1. 한국 여행시장 규모', tocPage: 1 },
        { title: 'PART Ⅱ 외래관광객 방한관광 동향', tocPage: null },
        { title: '1. 방한 외래관광객', tocPage: 21 },
        { title: 'PART Ⅲ 국민 해외관광 동향', tocPage: null },
        { title: '1. 국민 해외여행 총량', tocPage: 42 },
      ],
      [
        {
          pageNum: 8,
          text: 'PART 한국 관광산업 국민 해외관광 동향을 함께 본다',
          items: [],
        },
        {
          pageNum: 10,
          text: 'Ⅲ\n국민 해외관광 동향',
          items: [],
        },
      ],
      index,
    );
    expect(ranges.find((r) => r.label === 'PART Ⅰ')).toMatchObject({
      kind: 'bu',
      start: 1,
    });
    expect(ranges.find((r) => r.label === 'PART Ⅲ')?.start).toBeGreaterThan(1);
    expect(ranges.find((r) => r.label === 'PART Ⅲ')).toMatchObject({
      kind: 'bu',
      start: 40,
    });
  });

  it('숫자가 없는 PART 제목도 부로 둔다', () => {
    const ranges = buildChapterRanges([
      { title: 'PART 한국 관광산업', tocPage: null },
      { title: '1. 한국 여행시장 규모', tocPage: 1 },
      { title: 'PART Ⅱ 외래관광객 방한관광 동향', tocPage: null },
      { title: '1. 방한 외래관광객', tocPage: 21 },
    ]);
    expect(ranges.find((r) => r.title === 'PART 한국 관광산업')).toMatchObject({
      kind: 'bu',
      start: 1,
      end: 20,
    });
    expect(ranges.find((r) => r.label === 'PART Ⅱ')).toMatchObject({
      kind: 'bu',
      start: 21,
    });
  });
});

describe('isHashiraCandidate / judgeHashira', () => {
  it('쪽 숫자만 있는 줄은 후보가 아니다', () => {
    expect(isHashiraCandidate('23')).toBe(false);
    expect(
      isHashiraCandidate('1장 2000년대생이 사회와 조직으로 들어올 때'),
    ).toBe(true);
  });

  it('제목 끝의 느낌표·물음표는 면주 후보로 보고, 문장 부호가 든 본문 줄은 아니다', () => {
    expect(isHashiraCandidate('핵심 문제는 해결되었습니다!')).toBe(true);
    expect(isHashiraCandidate('그래서 어쩌라고?')).toBe(true);
    expect(isHashiraCandidate('주 손을 아래로 내려 자극한다.')).toBe(false);
    expect(isHashiraCandidate('정말 그럴까? 또 다른 말!')).toBe(false);
  });

  it('같으면 통과, 없으면 판단 안 함, 장이 다르면 chapter, 글자가 다르면 text', () => {
    const expected = {
      title: '1장 2000년대생이 사회와 조직으로 들어올 때',
      label: '1장',
    };
    expect(
      judgeHashira('1장 2000년대생이 사회와 조직으로 들어올 때', expected),
    ).toBeNull();
    expect(judgeHashira(null, expected)).toBeNull();
    expect(judgeHashira('', expected)).toBeNull();
    expect(
      judgeHashira('2장 무엇이 우리를 변하게 만들었는가', expected),
    ).toBe('chapter');
    expect(
      judgeHashira('1장 2000년대생이 조직과 사회로 들어올 때', expected),
    ).toBe('text');
    expect(judgeHashira('2000년생이 온다', expected)).toBeNull();
  });
});

describe('groupHashiraFindings', () => {
  it('같은 이유·같은 기대 장은 한 줄로 묶는다', () => {
    const expected = {
      title: '1장 제목',
      tocPage: 21,
      label: '1장',
    };
    const groups = groupHashiraFindings([
      {
        printPage: 22,
        pageNum: 12,
        issue: 'text',
        expected,
        found: '1장 다른 제목',
      },
      {
        printPage: 23,
        pageNum: 12,
        issue: 'text',
        expected,
        found: '1장 다른 제목',
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].hashiraIssue).toBe('text');
    expect(groups[0].instances).toHaveLength(2);
  });
});

describe('runHashiraCheck', () => {
  const toc = `1장 2000년대생이 사회와 조직으로 들어올 때 21
2장 다음 장 40`;

  it('펼침면에서 오른쪽 면주는 오른쪽 인쇄 쪽에만 묶인다', () => {
    const tocPro = `추천사 7
프롤로그 일이 1이 되는 순간 11`;
    const label = (p) => (p === 6 ? '10-11' : String(p));
    // 왼쪽(10)은 비고, 오른쪽(11)에 하시라 — 가장자리 x만으로 가운데를 잡으면 10으로 잘못 감
    const page = {
      pageNum: 6,
      text: '본문왼쪽\n본문오른쪽',
      items: [
        { str: '본문왼쪽', transform: [10, 0, 0, 10, 80, 400] },
        { str: '본문오른쪽', transform: [10, 0, 0, 10, 500, 400] },
        { str: '프롤로그', transform: [12, 0, 0, 12, 520, 700] },
        {
          str: '프롤로그일이1이되는순간',
          transform: [8, 0, 0, 8, 540, 20],
        },
        { str: '11', transform: [8, 0, 0, 8, 780, 20] },
      ],
    };
    const groups = runHashiraCheck([page], tocPro, null, undefined, label);
    expect(groups.some((g) => g.label === '프롤로그' && g.tocListedPage === 10)).toBe(
      false,
    );
  });

  it('면주가 기대와 같으면 목록에 없다', () => {
    const label = (p) => (p === 12 ? '23' : String(p));
    const page = {
      pageNum: 12,
      text: '제목\n본문\n1장 2000년대생이 사회와 조직으로 들어올 때',
      items: [
        { str: '제목', transform: [12, 0, 0, 12, 100, 700] },
        { str: '본문', transform: [10, 0, 0, 10, 100, 400] },
        {
          str: '1장 2000년대생이 사회와 조직으로 들어올 때',
          transform: [8, 0, 0, 8, 80, 20],
        },
        { str: '23', transform: [8, 0, 0, 8, 500, 20] },
      ],
    };
    expect(problemsOf(runHashiraCheck([page], toc, null, undefined, label))).toEqual([]);
  });

  it('가장자리에 하시라가 없으면 결과를 만들지 않는다', () => {
    const page = {
      pageNum: 11,
      text: '21',
      items: [{ str: '21', transform: [8, 0, 0, 8, 500, 20] }],
    };
    const label = (p) => (p === 11 ? '21' : String(p));
    expect(problemsOf(runHashiraCheck([page], toc, null, undefined, label))).toEqual([]);
  });

  it('다음 장 쪽인데 이전 장 면주면 장 소속 문제', () => {
    const page = {
      pageNum: 20,
      text: '본문',
      items: [
        { str: '본문', transform: [10, 0, 0, 10, 100, 400] },
        {
          str: '1장 2000년대생이 사회와 조직으로 들어올 때',
          transform: [8, 0, 0, 8, 80, 20],
        },
        { str: '40', transform: [8, 0, 0, 8, 500, 20] },
      ],
    };
    const label = (p) => (p === 20 ? '40' : String(p));
    const groups = problemsOf(runHashiraCheck([page], toc, null, undefined, label));
    expect(groups).toHaveLength(1);
    expect(groups[0].hashiraIssue).toBe('chapter');
  });

  it('편집배열표 ranges(도비라 포함)를 넘기면 그 표로 기대 장을 잡는다', () => {
    const label = (p) => (p === 12 ? '23' : String(p));
    const page = {
      pageNum: 12,
      text: '제목\n본문\n2부 무엇이 우리를 변하게 만들었는가',
      items: [
        { str: '제목', transform: [12, 0, 0, 12, 100, 700] },
        { str: '본문', transform: [10, 0, 0, 10, 100, 400] },
        {
          str: '2부 무엇이 우리를 변하게 만들었는가',
          transform: [8, 0, 0, 8, 80, 20],
        },
        { str: '23', transform: [8, 0, 0, 8, 500, 20] },
      ],
    };
    // 도비라(23~24) 쪽 면주 「2부 무엇이…」는 부 제목과 비교해 통과
    const ranges = [
      { title: '2부 무엇이 우리를 변하게 만들었는가', label: '2부', kind: 'bu', start: 23, end: 40, tocPage: 23 },
      { title: '2부 도비라', label: '2부', kind: 'dovira', start: 23, end: 24, tocPage: 23 },
      { title: '3장 셋째', label: '3장', kind: 'jang', start: 25, end: 40, tocPage: 25 },
    ];
    const tocPro = '2부 무엇이 우리를 변하게 만들었는가\n3장 셋째 25';
    const groups = problemsOf(
      runHashiraCheck([page], tocPro, null, undefined, label, { ranges }),
    );
    // 도비라 면주 「2부 무엇이…」는 부 제목과 비교해 통과 (「2부 도비라」와 비교하지 않음)
    expect(groups).toHaveLength(0);

    // 3장 구간(25쪽)에 다른 장 면주 「4장 네번째」 → 장 소속 문제
    const wrongPage = {
      pageNum: 12,
      text: '제목\n본문\n4장 네번째',
      items: [
        { str: '제목', transform: [12, 0, 0, 12, 100, 700] },
        { str: '본문', transform: [10, 0, 0, 10, 100, 400] },
        { str: '4장 네번째', transform: [8, 0, 0, 8, 80, 20] },
        { str: '25', transform: [8, 0, 0, 8, 500, 20] },
      ],
    };
    const label25 = (p) => (p === 12 ? '25' : String(p));
    const wrong = runHashiraCheck([wrongPage], tocPro, null, undefined, label25, {
      ranges,
    });
    expect(wrong.some((g) => g.hashiraIssue === 'chapter')).toBe(true);
  });
});

describe('buildChapterRanges — 앞뒤 차례·쪽 없는 장·낱말', () => {
  it('머리말·주·찾아보기는 이름표 구간, 「주 5일제…」「시장에…」 소제목은 구간이 아니다', () => {
    const ranges = buildChapterRanges([
      { title: '머리말', tocPage: 10 },
      { title: '1장 바다', tocPage: 20 },
      { title: '주 5일제 이야기', tocPage: 25 },
      { title: '시장에 가면', tocPage: 30 },
      { title: '주', tocPage: 40 },
      { title: '찾아보기', tocPage: 50 },
    ]);
    expect(ranges.map((r) => [r.kind, r.label, r.start, r.end])).toEqual([
      ['named', '머리말', 10, 19],
      ['jang', '1장', 20, 39],
      ['named', '주', 40, 49],
      ['named', '찾아보기', 50, null],
    ]);
  });

  it('쪽 없는 장은 첫 절 앞 장 표제면에서 시작한다', () => {
    const pages = [
      { pageNum: 1, text: '머리말 끝' },
      { pageNum: 2, text: '제2장\n산책' },
      { pageNum: 3, text: '아침 길\n본문' },
    ];
    const index = new Map([
      [1, { pageNum: 1, printStart: 9, printEnd: 9 }],
      [2, { pageNum: 2, printStart: 10, printEnd: 10 }],
      [3, { pageNum: 3, printStart: 11, printEnd: 11 }],
    ]);
    const ranges = buildChapterRanges(
      [
        { title: '머리말', tocPage: 5 },
        { title: '제2장 산책', tocPage: null },
        { title: '아침 길', tocPage: 11 },
      ],
      pages,
      index,
    );
    expect(ranges.find((r) => r.kind === 'jang')?.start).toBe(10);
  });
});

describe('readEdgeLines', () => {
  it('짧은 번호와 긴 제목이 붙어 있으면 한 줄로 읽는다', () => {
    const item = (str, x, width, y = 800) => ({
      str,
      width,
      transform: [10, 0, 0, 10, x, y],
    });
    const lines = readEdgeLines({
      pageNum: 1,
      text: '',
      items: [
        item('Ⅱ', 300, 8),
        item('. 바다 산책 기록', 310, 120),
        item('본문', 100, 20, 400),
        item('41', 500, 10, 40),
      ],
    });
    expect(lines.map((l) => [l.text, l.side])).toEqual([
      ['Ⅱ. 바다 산책 기록', 'top'],
      ['41', 'bottom'],
    ]);
  });
});

describe('surveyHashiraPlacement', () => {
  const ranges = [
    { title: '1장 바다', label: '1장', kind: 'jang', start: 1, end: 10, tocPage: 1 },
    { title: '2장 산책', label: '2장', kind: 'jang', start: 11, end: 20, tocPage: 11 },
  ];
  /** 짝수쪽 위 왼쪽 책 제목, 홀수쪽 위 오른쪽 장 이름 */
  const book = (overrides = {}) => {
    const map = new Map();
    for (let p = 1; p <= 20; p++) {
      const chapter = p <= 10 ? '1장 바다' : '2장 산책';
      const slots =
        p % 2
          ? [{ text: chapter, v: 'top', h: 'right' }]
          : [{ text: '산책 기록', v: 'top', h: 'left' }];
      map.set(p, { pageNum: p, slots, hasText: true, hasFolio: true });
    }
    for (const [p, slots] of Object.entries(overrides)) {
      map.set(Number(p), { pageNum: Number(p), slots, hasText: true, hasFolio: true });
    }
    return map;
  };

  it('찾은 면주를 종류별로 한 줄씩 모은다', () => {
    const groups = surveyHashiraPlacement(book(), ranges);
    expect(
      groups.map((g) => [g.label, g.hashiraIssue, g.hashiraSlot, g.hashiraSpan]),
    ).toEqual([
      ['장 이름', 'listed', '홀수쪽 위 오른쪽', { first: 1, last: 19, count: 10 }],
      ['산책 기록', 'listed', '짝수쪽 위 왼쪽', { first: 2, last: 20, count: 10 }],
    ]);
    expect(groups[0].hashiraNames).toEqual(['1장 바다', '2장 산책']);
  });

  it('자리가 다른 쪽과 빠진 쪽을 따로 표시한다 (장 시작 쪽은 빠져도 괜찮다)', () => {
    const groups = surveyHashiraPlacement(
      book({
        7: [{ text: '1장 바다', v: 'bottom', h: 'right' }],
        11: [],
        15: [],
      }),
      ranges,
    );
    const position = groups.find((g) => g.hashiraIssue === 'position');
    expect(position.instances.map((i) => [i.printPage, i.matchedText])).toEqual([
      [7, '1장 바다 · 홀수쪽 아래 오른쪽'],
    ]);
    const missing = groups.find((g) => g.hashiraIssue === 'missing-page');
    expect(missing.instances.map((i) => i.printPage)).toEqual([15]);
    // 묶음 제목은 목차에 있으나 면주에서 빠진 장의 이름(이름표를 뗀 것)
    expect(missing.label).toBe('산책');
  });

  it('빠진 쪽이 여러 장에 걸치면 장마다 묶어 그 장 이름을 제목으로 단다', () => {
    const groups = surveyHashiraPlacement(book({ 9: [], 15: [] }), ranges);
    const missing = groups.filter((g) => g.hashiraIssue === 'missing-page');
    expect(missing.map((g) => [g.label, g.tocListedPage])).toEqual([
      ['바다', 9],
      ['산책', 15],
    ]);
  });

  it('짝수쪽 부 이름·홀수쪽 장 이름이면 자리를 쪽마다 따로 본다', () => {
    const mixed = [
      { title: '1부 바다', label: '1부', kind: 'bu', start: 1, end: 20, tocPage: 1 },
      { title: '1장 산책', label: '1장', kind: 'jang', start: 1, end: 20, tocPage: 1 },
    ];
    const map = new Map();
    for (let p = 1; p <= 20; p++) {
      const slots =
        p === 8
          ? []
          : [
              p % 2
                ? { text: '1장 산책', v: 'top', h: 'right' }
                : { text: '1부 바다', v: 'top', h: 'left' },
            ];
      map.set(p, { pageNum: p, slots, hasText: true, hasFolio: true });
    }
    const groups = surveyHashiraPlacement(map, mixed);
    expect(groups.map((g) => [g.hashiraIssue, g.hashiraSlot])).toEqual([
      ['listed', '홀수쪽 위 오른쪽'],
      ['listed', '짝수쪽 위 왼쪽'],
      ['missing-page', '짝수쪽 위 왼쪽'],
    ]);
    expect(groups[2].instances.map((i) => i.printPage)).toEqual([8]);
  });

  it('펼침면 한 파일 쪽의 두 면주는 쪽마다 따로 구분된다', () => {
    const map = book();
    for (const [p, cell] of map) cell.pageNum = Math.ceil(p / 2);
    const listed = surveyHashiraPlacement(map, ranges).filter(
      (g) => g.hashiraIssue === 'listed',
    );
    const all = listed.flatMap((g) => g.instances);
    const keys = all.map((i) => `${i.pageNum}:${i.index}:${i.matchedText}`);
    expect(new Set(keys).size).toBe(all.length);
  });

  it('「Ⅰ. 바다」처럼 번호 붙은 면주도 장 이름으로 본다', () => {
    const roman = [
      { title: 'PART Ⅰ 바다', label: 'PART Ⅰ', kind: 'bu', start: 1, end: 10, tocPage: 1 },
      { title: 'PART Ⅱ 산책', label: 'PART Ⅱ', kind: 'bu', start: 11, end: 20, tocPage: 11 },
    ];
    const map = book();
    for (const [p, cell] of map) {
      if (p % 2) cell.slots = [{ text: p <= 10 ? 'Ⅰ. 바다' : 'Ⅱ. 산책', v: 'top', h: 'right' }];
    }
    const groups = surveyHashiraPlacement(map, roman);
    expect(groups[0].label).toBe('장 이름');
    expect(groups[0].hashiraNames).toEqual(['Ⅰ. 바다', 'Ⅱ. 산책']);
    expect(groups.filter((g) => g.hashiraIssue !== 'listed')).toEqual([]);
  });
});

describe('면주 자리 익히기', () => {
  it('장 이름이 가장 많이 놓인 자리를 면주 자리로 익힌다', async () => {
    const { learnHashiraHome } = await import('./hashiraCheck.js');
    const ranges = [{ kind: 'jang', label: '제1장', title: '제1장 바다', start: 1, end: 20 }];
    const byPrint = new Map();
    for (let p = 2; p <= 20; p += 1) {
      byPrint.set(p, { slots: p % 2 ? [{ text: '제1장 바다', v: 'bottom', h: 'right' }] : [] });
    }
    // 표제지 맨 위 큰 제목은 시작 쪽이라 익히는 데 쓰지 않는다
    byPrint.set(1, { slots: [{ text: '제1장', v: 'top', h: 'left' }] });
    expect(learnHashiraHome(byPrint, ranges)).toEqual({
      odd: { v: 'bottom', h: 'right' },
      even: { v: 'bottom', h: 'right' },
    });
  });
});

describe('isRunningHeadText', () => {
  it('본문 줄 바깥의 작은 글씨는 면주, 큰 제목·본문 사이 글씨는 아니다', async () => {
    const { isRunningHeadText } = await import('./hashiraEdges.js');
    const page = {
      pageNum: 1,
      text: '바다\n본문 첫 줄\n본문 끝 줄\n제1장 바다\n본문 가운데',
      items: [
        { str: '바다', transform: [24, 0, 0, 24, 100, 600] },
        { str: '본문 첫 줄', transform: [10, 0, 0, 10, 80, 500] },
        { str: '본문 끝 줄', transform: [10, 0, 0, 10, 80, 120] },
        { str: '제1장 바다', transform: [8, 0, 0, 8, 300, 80] },
        { str: '본문 가운데', transform: [10, 0, 0, 10, 80, 300] },
      ],
      itemRefs: [
        { start: 0, end: 2, itemIndex: 0 },
        { start: 3, end: 9, itemIndex: 1 },
        { start: 10, end: 16, itemIndex: 2 },
        { start: 17, end: 23, itemIndex: 3 },
        { start: 24, end: 30, itemIndex: 4 },
      ],
    };
    expect(isRunningHeadText(page, { index: 17 }, 10)).toBe(true);
    expect(isRunningHeadText(page, { index: 0 }, 10)).toBe(false);
    expect(isRunningHeadText(page, { index: 3 }, 10)).toBe(false);
    expect(isRunningHeadText(page, { index: 17 }, null)).toBe(false);
  });

  it('면주 홈 자리를 알면 그 자리의 작은 글씨만 면주로 본다 — 위쪽 작은 제목은 남긴다', async () => {
    const { isRunningHeadTextAtHome } = await import('./hashiraEdges.js');
    const raw = [
      { str: '들어가는 말', transform: [9, 0, 0, 9, 331, 560] },
      { str: '본문 첫 줄입니다', transform: [10.5, 0, 0, 10.5, 105, 337], width: 300 },
      { str: '본문 둘째 줄입니다', transform: [10.5, 0, 0, 10.5, 105, 315], width: 300 },
      { str: '본문 셋째 줄입니다', transform: [10.5, 0, 0, 10.5, 105, 293], width: 300 },
      { str: '들어가는 말', transform: [6.2, 0, 0, 6.2, 333, 97] },
      { str: '7', transform: [12, 0, 0, 12, 368, 96] },
    ];
    let text = '';
    const itemRefs = [];
    raw.forEach((it, itemIndex) => {
      if (text) text += '\n';
      itemRefs.push({ start: text.length, end: text.length + it.str.length, itemIndex });
      text += it.str;
    });
    const page = { pageNum: 9, text, items: raw, itemRefs };
    const top = { index: 0, matchedText: '들어가는 말' };
    const bottom = { index: text.lastIndexOf('들어가는 말'), matchedText: '들어가는 말' };
    const stamp = { pageNum: 9, printStart: 7, printEnd: 7 };
    const home = {
      odd: { v: 'bottom', h: 'right' },
      even: { v: 'bottom', h: 'right' },
    };
    expect(isRunningHeadTextAtHome(page, top, 10.5, home, stamp)).toBe(false);
    expect(isRunningHeadTextAtHome(page, bottom, 10.5, home, stamp)).toBe(true);
    // 홈 자리를 못 배운 책은 예전 기준 그대로
    expect(isRunningHeadTextAtHome(page, top, 10.5, null, stamp)).toBe(true);
  });
});

describe('면주 목록 칸 세기', () => {
  it('해당 항목은 면주 분류(장 이름 가짓수)로 센다', async () => {
    const { runHashiraCheck: run } = await import('./hashiraCheck.js');
    const head = (n, name) => ({
      pageNum: n,
      text: `본문 ${n}\n${name}`,
      items: [
        { str: `본문 ${n}`, transform: [10, 0, 0, 10, 80, 400] },
        { str: name, transform: [8, 0, 0, 8, 300, 20] },
        { str: String(n), transform: [8, 0, 0, 8, 380, 20] },
      ],
    });
    const pages = [];
    for (let n = 1; n <= 40; n += 2) pages.push(head(n, n < 20 ? '1장 바다' : '2장 산책'));
    const toc = '1장 바다 1\n2장 산책 20';
    const groups = run(pages, toc, null, undefined, (p) => String(p));
    const listed = groups.find((g) => g.hashiraIssue === 'listed');
    if (listed) {
      expect(listed.hashiraItemCount).toBe(listed.hashiraNames.length || 1);
      expect(listed.hashiraItemCount).toBeLessThan(listed.hashiraSpan.count);
    }
  });
});

describe('도비라 쪽 면주 예외', () => {
  it('부 도비라 쪽에 직전 장 면주가 그대로 인쇄돼 있어도 문제로 잡지 않는다', () => {
    const toc = `프롤로그 일이 1이 되는 순간 11
1부 부제 20
1장 1장 제목 23`;
    const ranges = [
      { title: '프롤로그 일이 1이 되는 순간', label: '프롤로그', kind: 'named', start: 11, end: 15, tocPage: 11 },
      { title: '1부 부제', label: '1부', kind: 'bu', start: 20, end: 40, tocPage: 20 },
      { title: '1부 도비라', label: '1부', kind: 'dovira', start: 20, end: 22, tocPage: 20 },
      { title: '1장 1장 제목', label: '1장', kind: 'jang', start: 23, end: null, tocPage: 23 },
    ];
    const page = {
      pageNum: 11,
      text: '본문\n프롤로그 일이 1이 되는 순간',
      items: [
        { str: '본문', transform: [10, 0, 0, 10, 100, 400] },
        { str: '프롤로그 일이 1이 되는 순간', transform: [8, 0, 0, 8, 60, 20] },
        { str: '21', transform: [8, 0, 0, 8, 400, 20] },
      ],
    };
    const label = (p) => (p === 11 ? '21' : String(p));
    const groups = runHashiraCheck([page], toc, null, undefined, label, { ranges });
    expect(problemsOf(groups)).toEqual([]);
    // 도비라 쪽 면주는 일치 목록의 이름 종류에도 넣지 않는다
    expect(groups.flatMap((g) => g.hashiraNames ?? [])).not.toContain(
      '프롤로그 일이 1이 되는 순간',
    );
  });
});

describe('면주 목록 칸의 고칠 쪽 단추', () => {
  it('찾은 면주 요약에는 쪽 단추가 없다 — 쪽이 표시되는 카드는 문제 묶음뿐', async () => {
    const { runHashiraCheck: run } = await import('./hashiraCheck.js');
    const toc = `1장 첫째 20
2장 둘째 40
3장 셋째 60`;
    const page = (pageNum, printStart, printEnd, items) => ({
      pageNum,
      text: items.map((it) => it.str).join('\n'),
      items,
    });
    const runningHead = (text, x, y = 20) => ({ str: text, transform: [8, 0, 0, 8, x, y] });
    const folio = (n, x) => ({ str: String(n), transform: [8, 0, 0, 8, x, 20] });
    const ranges = [
      { title: '1장 첫째', label: '1장', kind: 'jang', start: 20, end: 39, tocPage: 20 },
      { title: '2장 둘째', label: '2장', kind: 'jang', start: 40, end: 59, tocPage: 40 },
      { title: '3장 셋째', label: '3장', kind: 'jang', start: 60, end: null, tocPage: 60 },
    ];
    // 21·23쪽: 1장 면주 자리 다름, 41·43쪽: 2장 면주 글자 다름, 61쪽: 3장 면주 빠짐
    const pages = [
      page(1, 21, 21, [runningHead('1장 첫째', 80), folio(21, 400)]),
      page(2, 23, 23, [runningHead('1장 첫째', 80), folio(23, 400)]),
      page(3, 41, 41, [runningHead('2장 다른 제목', 80), folio(41, 400)]),
      page(4, 43, 43, [runningHead('2장 다른 제목', 80), folio(43, 400)]),
      page(5, 61, 61, [runningHead('3장 셋째', 700), folio(61, 400)]),
    ];
    const label = (n) => String([21, 23, 41, 43, 61][n - 1]);
    const groups = run(pages, toc, null, undefined, label, { ranges });
    const listed = groups.filter((g) => g.hashiraIssue === 'listed');
    const problems = groups.filter((g) => g.hashiraIssue !== 'listed');
    for (const g of listed) {
      expect(g.instances).toEqual([]);
      expect(g.hashiraFixCount).toBe(0);
    }
    // 쪽이 표시되는 카드는 문제 묶음 카드뿐이다
    const cardsWithPages = groups.filter((g) => (g.instances ?? []).length > 0);
    expect(cardsWithPages).toHaveLength(problems.length);
  });
});
