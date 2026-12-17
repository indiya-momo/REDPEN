import { describe, expect, it } from 'vitest';
import {
  buildHashiraChapterRanges,
  expectedHashiraChapter,
  groupHashiraFindings,
  isHashiraCandidate,
  judgeHashira,
  runHashiraCheck,
} from './hashiraCheck.js';

describe('buildHashiraChapterRanges / expectedHashiraChapter', () => {
  it('쪽수 있는 이름표+제목만 구간으로 두고, 쪽 P는 덮는 장에 속한다', () => {
    const ranges = buildHashiraChapterRanges([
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
    expect(expectedHashiraChapter(ranges, 23)?.title).toBe(
      '1장 2000년대생이 사회와 조직으로 들어올 때',
    );
    expect(expectedHashiraChapter(ranges, 40)?.title).toBe('2장 다음 장');
    expect(expectedHashiraChapter(ranges, 6)).toBeNull();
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
    const ranges = buildHashiraChapterRanges(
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
});

describe('isHashiraCandidate / judgeHashira', () => {
  it('쪽 숫자만 있는 줄은 후보가 아니다', () => {
    expect(isHashiraCandidate('23')).toBe(false);
    expect(
      isHashiraCandidate('1장 2000년대생이 사회와 조직으로 들어올 때'),
    ).toBe(true);
  });

  it('같으면 통과, 없으면 absent, 장이 다르면 chapter, 글자가 다르면 text', () => {
    const expected = {
      title: '1장 2000년대생이 사회와 조직으로 들어올 때',
      label: '1장',
    };
    expect(
      judgeHashira('1장 2000년대생이 사회와 조직으로 들어올 때', expected),
    ).toBeNull();
    expect(judgeHashira(null, expected)).toBe('absent');
    expect(judgeHashira('', expected)).toBe('absent');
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
        issue: 'absent',
        expected,
        found: null,
      },
      {
        printPage: 23,
        pageNum: 12,
        issue: 'absent',
        expected,
        found: null,
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].hashiraIssue).toBe('absent');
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
    expect(
      groups.some(
        (g) =>
          g.hashiraIssue === 'absent' &&
          g.label.includes('프롤로그 일이') &&
          g.instances.some((i) => i.printPage === 11),
      ),
    ).toBe(false);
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
    expect(runHashiraCheck([page], toc, null, undefined, label)).toEqual([]);
  });

  it('가장자리에 하시라가 없으면 없음', () => {
    // 쪽수만 가장자리 — 본문 글이 가장자리에 있으면 책 제목으로 통과할 수 있음
    const page = {
      pageNum: 11,
      text: '21',
      items: [{ str: '21', transform: [8, 0, 0, 8, 500, 20] }],
    };
    const label = (p) => (p === 11 ? '21' : String(p));
    const groups = runHashiraCheck([page], toc, null, undefined, label);
    expect(groups).toHaveLength(1);
    expect(groups[0].hashiraIssue).toBe('absent');
    expect(groups[0].tocHashira).toBe(true);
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
    const groups = runHashiraCheck([page], toc, null, undefined, label);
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
    const groups = runHashiraCheck([page], tocPro, null, undefined, label, {
      ranges,
    });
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
