import { describe, expect, it } from 'vitest';
import {
  editorialSheetBandSpans,
  editorialSheetChrome,
  editorialSheetDoviraText,
  editorialSheetPartBandText,
  editorialSheetFaceRuns,
  editorialSheetIssueMarks,
  editorialSheetLabelFits,
  editorialSheetShowsPageNumber,
  editorialSheetSpecialPages,
  editorialSheetSpreadLabel,
  editorialSheetStartLabels,
  editorialSheetBlankLabel,
  editorialSheetCellLabel,
  editorialSheetFittedText,
  editorialSheetFlowText,
} from './editorialSheetLayout.js';
import {
  EDITORIAL_SHEET_COLS,
  addDoviraRanges,
  addHeadingDoviras,
  addFrontMatterRanges,
  addGapRanges,
  buildEditorialSheet,
  buildSheetRows,
  editorialSheetBlankPrintPages,
  hasCopyrightNotice,
  isCopyrightPage,
  isEditorialBlankPage,
  negativePrintSpan,
  expectedSheetRange,
  rowRangeSegments,
} from './editorialSheet.js';
import { buildChapterRanges, trimRangesBeforeToc } from './chapterRanges.js';

describe('addDoviraRanges / expectedSheetRange', () => {
  it('부 시작~첫 장 직전이 도비라이고, 기대 소속은 장 > 도비라 > 부', () => {
    const base = [
      {
        title: '1부 등장',
        label: '1부',
        kind: 'bu',
        start: 20,
        end: 83,
        tocPage: 20,
      },
      {
        title: '1장 첫째',
        label: '1장',
        kind: 'jang',
        start: 23,
        end: 63,
        tocPage: 23,
      },
      {
        title: '2장 둘째',
        label: '2장',
        kind: 'jang',
        start: 64,
        end: 83,
        tocPage: 64,
      },
    ];
    const ranges = addDoviraRanges(base);
    expect(ranges.find((r) => r.kind === 'dovira')).toMatchObject({
      title: '1부 도비라',
      start: 20,
      end: 22,
    });
    expect(expectedSheetRange(ranges, 21)?.title).toBe('1부 도비라');
    expect(expectedSheetRange(ranges, 30)?.title).toBe('1장 첫째');
    expect(expectedSheetRange(ranges, 70)?.title).toBe('2장 둘째');
  });
});

describe('trimRangesBeforeToc / addGapRanges', () => {
  it('프롤로그는 목차 앞에서 끊기고 목차·앞칸은 gap', () => {
    const index = new Map([
      [9, { pageNum: 9, printStart: 16, printEnd: 17 }],
      [10, { pageNum: 10, printStart: 18, printEnd: 19 }],
    ]);
    const tocPages = [{ pageNum: 9 }, { pageNum: 10 }];
    const trimmed = trimRangesBeforeToc(
      [
        {
          title: '추천사',
          label: '추천사',
          kind: 'named',
          start: 7,
          end: 10,
          tocPage: 7,
        },
        {
          title: '프롤로그',
          label: '프롤로그',
          kind: 'named',
          start: 11,
          end: 19,
          tocPage: 11,
        },
        {
          title: '1부',
          label: '1부',
          kind: 'bu',
          start: 20,
          end: 83,
          tocPage: 20,
        },
      ],
      tocPages,
      index,
    );
    expect(trimmed.find((r) => r.label === '프롤로그')).toMatchObject({
      start: 11,
      end: 15,
    });
    expect(trimmed.find((r) => r.label === '추천사')).toMatchObject({
      start: 7,
      end: 10,
    });

    const withGaps = addGapRanges(trimmed, tocPages, index, 1);
    expect(withGaps.find((r) => r.title === '목차')).toMatchObject({
      start: 16,
      end: 19,
      kind: 'gap',
    });
    expect(
      withGaps.find((r) => r.kind === 'gap' && r.start === 1 && r.end === 6),
    ).toBeTruthy();
  });
});

describe('buildSheetRows / buildEditorialSheet', () => {
  it('한 줄 32칸', () => {
    expect(EDITORIAL_SHEET_COLS).toBe(32);
    const rows = buildSheetRows(83);
    expect(rows[0]).toMatchObject({ start: 1, end: 32 });
    expect(rows[1]).toMatchObject({ start: 33, end: 64 });
    expect(rows[2]).toMatchObject({ start: 65, end: 83 });
    expect(rows[2].pages).toHaveLength(19);
    for (const row of [...rows, ...buildSheetRows(91, 32, -6)]) {
      expect(row.pages.length).toBeLessThanOrEqual(EDITORIAL_SHEET_COLS);
    }
  });

  it('마이너스 인쇄 쪽을 1쪽 앞에 모두 둔다', () => {
    const index = new Map([
      [2, { pageNum: 2, printStart: -4, printEnd: -3 }],
      [3, { pageNum: 3, printStart: -2, printEnd: -1 }],
    ]);
    expect(negativePrintSpan(index)).toEqual({ start: -4, end: -1 });
    const sheet = buildEditorialSheet([], [], index, [], 91);
    expect(sheet.rows[0].pages.slice(0, 5)).toEqual([-4, -3, -2, -1, 1]);
    expect(sheet.rows[0].pages).toHaveLength(32);
    expect(sheet.rows[1].start).toBe(29);
    expect(sheet.rows.some((row) => row.pages.every((page) => page < 0))).toBe(
      false,
    );
    expect(editorialSheetShowsPageNumber(-4)).toBe(true);
    expect(editorialSheetShowsPageNumber(-1)).toBe(true);
  });

  it('끝 페이지가 비어도 쪽 대장의 마지막 인쇄 쪽까지 채운다', () => {
    const index = new Map([
      [1, { pageNum: 1, printStart: -6, printEnd: -5 }],
      [2, { pageNum: 2, printStart: -4, printEnd: -3 }],
      [3, { pageNum: 3, printStart: -2, printEnd: -1 }],
      [4, { pageNum: 4, printStart: 1, printEnd: 2 }],
      [40, { pageNum: 40, printStart: 70, printEnd: 71 }],
    ]);
    const sheet = buildEditorialSheet([], [], index, []);
    expect(sheet.printPageCount).toBe(71);
    expect(sheet.rows[0].pages).toHaveLength(32);
    expect(sheet.rows[0].pages.slice(0, 6)).toEqual([-6, -5, -4, -3, -2, -1]);
    expect(sheet.rows.some((row) => row.pages.every((page) => page < 0))).toBe(
      false,
    );
  });

  it('시작 페이지를 넣으면 그 쪽부터 표를 만든다', () => {
    const index = new Map([
      [1, { pageNum: 1, printStart: -6, printEnd: -5 }],
      [2, { pageNum: 2, printStart: -4, printEnd: -3 }],
      [3, { pageNum: 3, printStart: -2, printEnd: -1 }],
    ]);
    const sheet = buildEditorialSheet([], [], index, [], 91, '-4');
    expect(sheet.rows[0].pages.slice(0, 5)).toEqual([-4, -3, -2, -1, 1]);
    expect(sheet.rows[0].pages.includes(-6)).toBe(false);
    expect(sheet.rows[0].pages.includes(-5)).toBe(false);
    expect(sheet.rows[0].pages).toHaveLength(32);
  });

  it('PART Ⅰ이 있으면 누락 PART Ⅲ이 맨 앞 부를 차지하지 않는다', () => {
    const index = new Map([
      [8, { pageNum: 8, printStart: 1, printEnd: 1 }],
      [9, { pageNum: 9, printStart: 20, printEnd: 21 }],
      [10, { pageNum: 10, printStart: 40, printEnd: 41 }],
    ]);
    const sheet = buildEditorialSheet(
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
      [],
      91,
    );
    const bus = sheet.ranges
      .filter((r) => r.kind === 'bu')
      .sort((a, b) => a.start - b.start);
    expect(bus[0]?.label).toBe('PART Ⅰ');
    expect(bus[0]?.start).toBe(1);
    expect(bus.find((r) => r.label === 'PART Ⅲ')?.start).toBeGreaterThan(
      bus[0].start,
    );
    for (const row of sheet.rows) {
      expect(row.pages.length).toBeLessThanOrEqual(EDITORIAL_SHEET_COLS);
    }
  });

  it('표본 구간: 추천사·프롤로그·1부·도비라·1장·2장', () => {
    const index = new Map([
      [9, { pageNum: 9, printStart: 16, printEnd: 17 }],
      [10, { pageNum: 10, printStart: 18, printEnd: 19 }],
      [11, { pageNum: 11, printStart: 20, printEnd: 21 }],
      [43, { pageNum: 43, printStart: 84, printEnd: 85 }],
    ]);
    const pages = [
      {
        pageNum: 11,
        text: '1부\n2000년대생의 등장',
        items: [],
      },
      {
        pageNum: 43,
        text: '2부\n무엇이 우리를 변하게 만들었는가',
        items: [],
      },
    ];
    const tocPages = [{ pageNum: 9 }, { pageNum: 10 }];
    const sheet = buildEditorialSheet(
      [
        { title: '추천사', tocPage: 7 },
        { title: '프롤로그 일이 1이 되는 순간', tocPage: 11 },
        { title: '1부 2000년대생의 등장', tocPage: null },
        { title: '1장 2000년대생이 사회와 조직으로 들어올 때', tocPage: 23 },
        { title: '2장 2000년대생을 제대로 바라보는 법', tocPage: 64 },
        { title: '2부 무엇이 우리를 변하게 만들었는가', tocPage: null },
      ],
      pages,
      index,
      tocPages,
      83,
    );

    const by = (pred) => sheet.ranges.find(pred);
    expect(by((r) => r.label === '추천사')).toMatchObject({
      start: 7,
      end: 10,
      kind: 'named',
    });
    expect(by((r) => r.label === '프롤로그')).toMatchObject({
      start: 11,
      end: 15,
      kind: 'named',
    });
    expect(by((r) => r.kind === 'bu' && r.label === '1부')).toMatchObject({
      start: 20,
      end: 83,
    });
    expect(by((r) => r.kind === 'dovira' && r.label === '1부')).toMatchObject({
      title: '1부 도비라',
      start: 20,
      end: 22,
    });
    expect(by((r) => r.label === '1장')).toMatchObject({
      start: 23,
      end: 63,
      kind: 'jang',
    });
    expect(by((r) => r.label === '2장')).toMatchObject({
      start: 64,
      end: 83,
      kind: 'jang',
    });
    expect(sheet.rows[0].pages).toHaveLength(32);
    expect(sheet.printPageCount).toBeGreaterThanOrEqual(83);

    const row1 = rowRangeSegments(sheet.ranges, 1, 32, {
      onceKinds: new Set(['bu']),
    });
    const buSeg = row1.find((s) => s.range.kind === 'bu' && s.range.label === '1부');
    expect(buSeg?.showLabel).toBe(false);
    const row2 = rowRangeSegments(sheet.ranges, 33, 64, {
      onceKinds: new Set(['bu']),
    });
    expect(
      row2.find((s) => s.range.kind === 'bu' && s.range.label === '1부')?.showLabel,
    ).toBe(true);
  });
});

describe('편집배열표 칸', () => {
  it('4단위만 숫자를 두고, 글자가 없는 쪽은 백면이다', () => {
    expect(editorialSheetShowsPageNumber(4)).toBe(true);
    expect(editorialSheetShowsPageNumber(304)).toBe(true);
    expect(editorialSheetShowsPageNumber(305)).toBe(false);
    expect(editorialSheetBlankLabel()).toBe('백');
    expect(isEditorialBlankPage({ pageNum: 91, text: '' })).toBe(true);
    expect(isEditorialBlankPage({ pageNum: 91, text: '91\n' })).toBe(true);
    expect(isEditorialBlankPage({ pageNum: 90, text: '본문 통계' })).toBe(false);
    expect(
      [...editorialSheetBlankPrintPages(
        [
          { pageNum: 89, text: '' },
          { pageNum: 90, text: '본문' },
          { pageNum: 91, text: '91' },
        ],
        new Map([
          [89, { pageNum: 89, printStart: 89, printEnd: 89 }],
          [90, { pageNum: 90, printStart: 90, printEnd: 90 }],
          [91, { pageNum: 91, printStart: 91, printEnd: 91 }],
        ]),
      )].sort((a, b) => a - b),
    ).toEqual([89, 91]);
    expect(editorialSheetShowsPageNumber(91, 91)).toBe(true);
    expect(editorialSheetShowsPageNumber(90, 91)).toBe(false);
    expect(editorialSheetCellLabel(89, 91, new Set([89, 91]))).toBe('백');
    expect(editorialSheetCellLabel(91, 91, new Set([89, 91]))).toBe('백');
    expect(editorialSheetCellLabel(88, 91, new Set([89, 91]))).toBe('88');
    expect(editorialSheetCellLabel(90, 91, new Set([89, 91]))).toBe('');
    expect(editorialSheetCellLabel(91, 91)).toBe('91');
    expect(
      editorialSheetFittedText(
        'PART Ⅱ | 외래관광객 방한관광 동향',
        'PART Ⅱ',
      ),
    ).toBe('PART Ⅱ | 외래관광객 방한관광 동향');
    expect(editorialSheetLabelFits('1부', 2)).toBe(true);
    expect(editorialSheetLabelFits('프롤로그', 3)).toBe(false);
  });

  it('같은 시작 칸의 1부는 한 번이고, 부도비 20–22는 한 막대다', () => {
    const ranges = [
      {
        title: '1부 등장',
        label: '1부',
        kind: 'bu',
        start: 20,
        end: 83,
        tocPage: 20,
      },
      {
        title: '1부 도비라',
        label: '1부',
        kind: 'dovira',
        start: 20,
        end: 22,
        tocPage: 20,
      },
      {
        title: '1장',
        label: '1장',
        kind: 'jang',
        start: 23,
        end: 63,
        tocPage: 23,
      },
    ];
    expect(
      editorialSheetStartLabels(ranges, 1, 32, 32).map((item) => [item.name, item.col]),
    ).toEqual([
      ['1부', 20],
      ['1장', 23],
    ]);
    const special = editorialSheetSpecialPages(ranges, null);
    expect(editorialSheetFaceRuns([20, 21, 22, 23], special)).toEqual([
      { colStart: 1, colEnd: 3 },
    ]);
    expect(editorialSheetBandSpans(ranges, 1, 32, 'bu')).toEqual([
      { colStart: 20, colEnd: 32 },
    ]);
  });

  it('펼침면은 이어 붙이고, 불일치가 누락·면주보다 앞선다', () => {
    const index = new Map([
      [5, { pageNum: 5, printStart: 20, printEnd: 21 }],
    ]);
    const special = editorialSheetSpecialPages([], index);
    expect(editorialSheetFaceRuns([19, 20, 21, 22], special)).toEqual([
      { colStart: 2, colEnd: 3 },
    ]);
    expect(editorialSheetSpreadLabel(20, index)).toBe('20–21');
    expect(editorialSheetSpreadLabel(19, index)).toBe('');
    const marks = editorialSheetIssueMarks(
      [
        { tocStatus: 'missing', tocListedPage: 20, instances: [] },
        { tocStatus: 'mismatch', tocListedPage: 20, instances: [] },
        { tocHashira: true, tocStatus: 'missing', tocListedPage: 21, instances: [] },
      ],
      null,
    );
    expect(marks.get(20)).toBe('mismatch');
    expect(marks.get(21)).toBe('hashira');
  });

  it('부 밴드는 이름표와 제목, 펼침면은 마커 글자만 둔다', () => {
    const ranges = [
      {
        title: '1부 등장',
        label: '1부',
        kind: 'bu',
        start: 20,
        end: 63,
        tocPage: 20,
      },
      {
        title: '1부 도비라',
        label: '1부',
        kind: 'dovira',
        start: 20,
        end: 22,
        tocPage: 20,
      },
      {
        title: '1장 첫째',
        label: '1장',
        kind: 'jang',
        start: 23,
        end: 63,
        tocPage: 23,
      },
      {
        title: '추천사',
        label: '추천사',
        kind: 'named',
        start: 1,
        end: 7,
        tocPage: 1,
      },
    ];
    expect(editorialSheetPartBandText(ranges[0])).toBe('1부 | 등장');
    expect(editorialSheetDoviraText(ranges[1])).toBe('1부 도비라 20~22P');
    const rows = [
      { start: 1, end: 32 },
      { start: 33, end: 64 },
    ];
    const chrome = editorialSheetChrome(ranges, 1, 32);
    expect(chrome.parts.map((item) => item.short)).toEqual(['1부']);
    expect(chrome.parts.map((item) => item.text)).toEqual(['1부 | 등장']);
    expect(chrome.subs.map((item) => item.short)).toEqual(['추천사', '1장']);
    expect(chrome.markers.map((item) => item.page)).toEqual([20]);
    const continued = editorialSheetChrome(ranges, 33, 64);
    expect(continued.parts).toEqual([
      expect.objectContaining({
        colStart: 1,
        colEnd: 31,
        short: '1부',
        text: '',
      }),
    ]);
  });

  it('이름표 띠도 다음 줄로 넘어가면 제목을 다시 쓰지 않는다', () => {
    const ranges = [
      { title: '들어가는 말', label: '들어가는 말', kind: 'named', start: 14, end: 37, tocPage: 14 },
      { title: '1장 바다', label: '1장', kind: 'jang', start: 38, end: 66, tocPage: 38 },
    ];
    const first = editorialSheetChrome(ranges, 1, 32);
    expect(first.subs.map((item) => item.text)).toEqual(['들어가는 말 (14~37P)']);
    const second = editorialSheetChrome(ranges, 33, 64);
    expect(second.subs).toEqual([
      expect.objectContaining({ colStart: 1, colEnd: 5, text: '', short: '들어가는 말' }),
    ]);
  });

  it('부가 없으면 장을 맨 위 띠로 그리고, 제목은 시작 줄에 한 번만 쓴다', () => {
    const ranges = [
      { title: '들어가는 말', label: '들어가는 말', kind: 'named', start: 7, end: 15, tocPage: 7 },
      { title: '목차', label: '목차', kind: 'gap', start: 16, end: 17, tocPage: 16 },
      { title: 'Chapter 1 바다', label: 'Chapter 1', kind: 'jang', start: 19, end: 49, tocPage: 19 },
      { title: 'Chapter 2 산책', label: 'Chapter 2', kind: 'jang', start: 50, end: 88, tocPage: 50 },
    ];
    const first = editorialSheetChrome(ranges, 5, 36);
    expect(first.parts).toEqual([
      expect.objectContaining({ colStart: 15, colEnd: 32, text: 'Chapter 1 | 바다', tone: 0 }),
    ]);
    expect(first.subs.map((item) => [item.kind, item.short])).toEqual([
      ['named', '들어가는 말'],
      ['toc', '목차'],
    ]);
    const second = editorialSheetChrome(ranges, 37, 68);
    expect(second.parts.map((item) => [item.colStart, item.text])).toEqual([
      [1, ''],
      [14, 'Chapter 2 | 산책'],
    ]);
    const third = editorialSheetChrome(ranges, 69, 100);
    expect(third.parts.map((item) => item.text)).toEqual(['']);
  });
});

describe('표1·판권·표2', () => {
  const stamp = (n) => [n, { pageNum: n, printStart: n, printEnd: n }];
  it('판권 바로 앞 쪽은 표1, 바로 뒤 쪽은 표2 (제목이 그림이라 글자가 없어도)', () => {
    const pages = [
      { pageNum: 3, text: '바다 이야기에 대한 서평입니다. '.repeat(10) },
      { pageNum: 4, text: '바다 이야기에 대한 서평입니다. '.repeat(10) },
      { pageNum: 5, text: '' },
      { pageNum: 6, text: '바다\n펴낸이 산책\n펴낸곳 바다출판\nISBN 000-0-0000-0000-0' },
      { pageNum: 7, text: '바다\n산책 지음 · 기록 옮김' },
      { pageNum: 8, text: '들어가는 말\n본문' },
    ];
    const index = new Map(pages.map((p) => stamp(p.pageNum)));
    const ranges = [{ title: '들어가는 말', label: '들어가는 말', kind: 'named', start: 8, end: 15, tocPage: 8 }];
    const out = addFrontMatterRanges(ranges, pages, index);
    expect(out.filter((r) => r.kind === 'gap').map((r) => [r.label, r.start])).toEqual([
      ['표1', 5],
      ['판권', 6],
      ['표2', 7],
    ]);
    expect(isCopyrightPage(pages[3])).toBe(true);
    expect(isCopyrightPage({ text: '이 책은 2015년 1쇄 발행되었다' })).toBe(false);
  });

  it('판권과 별개로 저작권 표시만 있는 펼침면 왼쪽 쪽은 ©로 둔다', () => {
    const page = {
      pageNum: 5,
      text: 'Copyright ⓒ 2005 by Tracy Hogg\n감수자 추천의 글',
      items: [
        { str: 'Copyright ⓒ 2005 by Tracy Hogg', width: 120, transform: [10, 0, 0, 10, 50, 700] },
        { str: '감수자 추천의 글', width: 80, transform: [10, 0, 0, 10, 300, 700] },
      ],
    };
    const index = new Map([[5, { pageNum: 5, printStart: 8, printEnd: 9 }]]);
    const ranges = [
      { title: '감수자 추천의 글', label: '감수자 추천의 글', kind: 'named', start: 9, end: 13, tocPage: 9 },
    ];
    const out = addFrontMatterRanges(ranges, [page], index);
    expect(out.filter((r) => r.kind === 'gap').map((r) => [r.label, r.start, r.end])).toEqual([
      ['©', 8, 8],
    ]);
    expect(hasCopyrightNotice({ text: 'Copyright ⓒ 2005' })).toBe(true);
    expect(hasCopyrightNotice({ text: 'ISBN 000-0-0000-0000-0' })).toBe(false);
  });

  it('판권이 책 뒤에 있으면 앞부분에 아무것도 두지 않는다', () => {
    const pages = [
      { pageNum: 1, text: '바다' },
      { pageNum: 2, text: '들어가는 말\n본문' },
      { pageNum: 90, text: '펴낸이 산책\nISBN 000' },
    ];
    const index = new Map(pages.map((p) => stamp(p.pageNum)));
    const ranges = [{ title: '들어가는 말', label: '들어가는 말', kind: 'named', start: 2, end: 89, tocPage: 2 }];
    expect(addFrontMatterRanges(ranges, pages, index)).toEqual(ranges);
  });
});

describe('편집배열표 칸 표기', () => {
  it('4단위 쪽수만 숫자를 보이고, 좁은 칸에는 잘린 이름을 두지 않는다', () => {
    expect(editorialSheetShowsPageNumber(4)).toBe(true);
    expect(editorialSheetShowsPageNumber(16)).toBe(true);
    expect(editorialSheetShowsPageNumber(100)).toBe(true);
    expect(editorialSheetShowsPageNumber(3)).toBe(false);
    expect(editorialSheetShowsPageNumber(17)).toBe(false);
    expect(editorialSheetLabelFits('1부', 2)).toBe(true);
    expect(editorialSheetLabelFits('프롤로그', 3)).toBe(false);
    expect(editorialSheetLabelFits('추천사', 2)).toBe(false);
  });

  it('같은 시작 칸의 같은 이름은 한 번만, 시작 칸에 둔다', () => {
    const labels = editorialSheetStartLabels(
      [
        {
          title: '1부 등장',
          label: '1부',
          kind: 'bu',
          start: 289,
          end: 304,
          tocPage: 289,
        },
        {
          title: '1부 도비라',
          label: '1부',
          kind: 'dovira',
          start: 289,
          end: 290,
          tocPage: 289,
        },
        {
          title: '1장',
          label: '1장',
          kind: 'jang',
          start: 291,
          end: 304,
          tocPage: 291,
        },
      ],
      289,
      304,
      32,
    );
    expect(labels.map((item) => [item.name, item.col])).toEqual([
      ['1부', 1],
      ['1장', 3],
    ]);
  });
});

describe('addHeadingDoviras', () => {
  const body = (n) => ({
    pageNum: n,
    text: `본문 이야기 ${n}`,
    items: [
      { str: `본문 이야기 ${n}`, transform: [10, 0, 0, 10, 80, 400] },
      { str: String(n), transform: [8, 0, 0, 8, 300, 20] },
    ],
  });
  const opener = (n, a, b) => ({
    pageNum: n,
    text: `${a}\n${b}`,
    items: [
      { str: a, transform: [20, 0, 0, 20, 200, 500] },
      { str: b, transform: [20, 0, 0, 20, 200, 460] },
    ],
  });
  const blank = (n) => ({ pageNum: n, text: '', items: [] });

  it('쪽 번호 없는 머리 쪽을 도비라로 잡고, 목차 쪽수보다 앞이면 구간을 거기서 시작한다', () => {
    const pages = [];
    for (let n = 1; n <= 60; n++) {
      if (n === 18) pages.push(opener(n, '1단계', '바다'));
      else if (n === 38) pages.push(opener(n, '2단계', '산책'));
      else if (n === 19 || n === 39) pages.push(blank(n));
      else pages.push(body(n));
    }
    const index = new Map(pages.map((p) => [p.pageNum, { pageNum: p.pageNum, printStart: p.pageNum, printEnd: p.pageNum }]));
    const ranges = [
      { title: '머리말', label: '머리말', kind: 'named', start: 1, end: 19, tocPage: 1 },
      { title: '1단계 바다', label: '1단계', kind: 'jang', start: 20, end: 39, tocPage: 20 },
      { title: '2단계 산책', label: '2단계', kind: 'jang', start: 40, end: 60, tocPage: 40 },
    ];
    const out = addHeadingDoviras(ranges, pages, index);
    const pick = (kind, label) => out.find((r) => r.kind === kind && r.label === label);
    expect(pick('named', '머리말')).toMatchObject({ start: 1, end: 17 });
    expect(pick('jang', '1단계')).toMatchObject({ start: 18, end: 37 });
    expect(pick('jang', '2단계')).toMatchObject({ start: 38, end: 60 });
    expect(pick('dovira', '1단계')).toMatchObject({ start: 18, end: 19 });
    expect(pick('dovira', '2단계')).toMatchObject({ start: 38, end: 39 });
  });

  it('시작점 대부분에 도비라가 없는 층은 도비라를 두지 않는다', () => {
    const pages = [];
    for (let n = 1; n <= 60; n++) pages.push(n === 18 ? opener(n, '1단계', '바다') : body(n));
    const index = new Map(pages.map((p) => [p.pageNum, { pageNum: p.pageNum, printStart: p.pageNum, printEnd: p.pageNum }]));
    const ranges = [
      { title: '1단계 바다', label: '1단계', kind: 'jang', start: 20, end: 29, tocPage: 20 },
      { title: '2단계 산책', label: '2단계', kind: 'jang', start: 30, end: 44, tocPage: 30 },
      { title: '3단계 구름', label: '3단계', kind: 'jang', start: 45, end: 60, tocPage: 45 },
    ];
    const out = addHeadingDoviras(ranges, pages, index);
    expect(out.some((r) => r.kind === 'dovira')).toBe(false);
    expect(out.find((r) => r.label === '1단계')?.start).toBe(20);
  });
});

describe('editorialSheetFlowText', () => {
  const measure = (text) => [...text].length * 6;

  it('한 띠에 다 들어가면 거기에만 쓴다', () => {
    expect(
      editorialSheetFlowText('Chapter 3 | 일본의 함정', [200, 300], measure),
    ).toEqual(['Chapter 3 | 일본의 함정', '']);
  });

  it('앞 띠에 넘치면 낱말 사이에서 끊어 다음 줄 띠로 잇는다', () => {
    expect(
      editorialSheetFlowText('Chapter 3 | 일본의 함정', [90, 300], measure),
    ).toEqual(['Chapter 3 | 일본의', '함정']);
  });

  it('마지막 줄 띠까지 가도 남으면 들어가는 만큼만 두고 …을 붙인다', () => {
    expect(
      editorialSheetFlowText('Chapter 3 | 일본의 함정', [90], measure),
    ).toEqual(['Chapter 3 |…']);
    expect(
      editorialSheetFlowText('가나다라마바사아자차', [24, 24], measure),
    ).toEqual(['', '가나다…']);
  });

  it('한 칸짜리 좁은 띠에서도 글자가 안 들어가면 …은 보이게 둔다', () => {
    expect(editorialSheetFlowText('표1', [10], measure)).toEqual(['…']);
    expect(editorialSheetFlowText('판권', [10], measure)).toEqual(['…']);
    expect(editorialSheetFlowText('가나다라마바사', [22], measure)).toEqual(['가나…']);
  });

  it('낱말은 중간에서 자르지 않는다 — 자리가 모자라면 다음 줄 띠로 통째로 넘긴다', () => {
    expect(
      editorialSheetFlowText('가나다라마바사', [18, 100], measure),
    ).toEqual(['', '가나다라마바사']);
    expect(editorialSheetFlowText('3부 | 2000년대생', [10, 200], measure)).toEqual([
      '',
      '3부 | 2000년대생',
    ]);
    expect(editorialSheetFlowText('2장', [8, 200], measure)).toEqual(['', '2장']);
  });
});

describe('펼침면 부·장 시작 찾기', () => {
  const bodyText = (n) => `본문 ${n} ` + '본문 문장이 길게 이어집니다. '.repeat(8);
  const bodyPage = (n) => ({
    pageNum: n,
    text: bodyText(n),
    items: [
      { str: bodyText(n), transform: [10, 0, 0, 10, 80, 400] },
      { str: String(n), transform: [9, 0, 0, 9, 30, 30] },
    ],
  });
  // 왼쪽 인쇄 쪽(백면·책제목 면주) | 오른쪽 인쇄 쪽(큰 「1부」 — 부제는 그림이라 글자 없음)
  const spreadPart = (pageNum, leftPrint, rightPrint, label) => ({
    pageNum,
    text: '',
    items: [
      { str: String(leftPrint), transform: [9, 0, 0, 9, 50, 44] },
      { str: '2000년생이 온다', transform: [6, 0, 0, 6, 280, 48] },
      { str: String(rightPrint), transform: [9, 0, 0, 9, 700, 44] },
      { str: '프롤로그 일이 1이 되는 순간', transform: [6, 0, 0, 6, 500, 48] },
      { str: label.slice(0, 1), transform: [17, 0, 0, 17, 600, 540] },
      { str: label.slice(1), transform: [19, 0, 0, 19, 615, 536] },
    ],
  });
  const spreadChapter = (pageNum, leftPrint, rightPrint, heading) => ({
    pageNum,
    text: '',
    items: [
      { str: String(leftPrint), transform: [9, 0, 0, 9, 50, 44] },
      { str: '2000년생이 온다', transform: [6, 0, 0, 6, 280, 48] },
      { str: String(rightPrint), transform: [9, 0, 0, 9, 700, 44] },
      { str: heading, transform: [16, 0, 0, 16, 560, 496], width: 160 },
      { str: '본문 첫 문장입니다.', transform: [10.8, 0, 0, 10.8, 500, 312], width: 280 },
    ],
  });

  const fixture = () => {
    const pages = [
      bodyPage(1),
      bodyPage(2),
      bodyPage(3),
      spreadPart(11, 20, 21, '1부'),
      spreadChapter(12, 22, 23, '1장 2000년대생이 사회와 조직으로 들어올 때'),
      spreadPart(43, 84, 85, '2부'),
      spreadChapter(44, 86, 87, '3장 관계에서도 효율을 추구하는 사람들'),
    ];
    const index = new Map([
      [1, { pageNum: 1, printStart: 1, printEnd: 1 }],
      [2, { pageNum: 2, printStart: 2, printEnd: 2 }],
      [3, { pageNum: 3, printStart: 3, printEnd: 3 }],
      [11, { pageNum: 11, printStart: 20, printEnd: 21 }],
      [12, { pageNum: 12, printStart: 22, printEnd: 23 }],
      [43, { pageNum: 43, printStart: 84, printEnd: 85 }],
      [44, { pageNum: 44, printStart: 86, printEnd: 87 }],
    ]);
    const entries = [
      { title: '1부 2000년대생의 등장', tocPage: null },
      { title: '1장 2000년대생이 사회와 조직으로 들어올 때', tocPage: 23 },
      { title: '2부 무엇이 우리를 변하게 만들었는가', tocPage: null },
      { title: '3장 관계에서도 효율을 추구하는 사람들', tocPage: 87 },
    ];
    return { pages, index, entries };
  };

  it('부제가 글자로 없어도 큰 이름표(1부·2부)가 있는 펼침면 오른쪽 쪽을 부 시작으로 잡는다', () => {
    const { pages, index, entries } = fixture();
    const base = buildChapterRanges(entries, pages, index);
    const out = addHeadingDoviras(base, pages, index);
    const pick = (kind, label) => out.find((r) => r.kind === kind && r.label === label);
    // 1부는 20(펼침면 왼쪽 쪽부터), 2부는 84 — 2장 면주 「2000년대…」에 끌리지 않는다
    expect(pick('bu', '1부')).toMatchObject({ start: 20, end: 83 });
    expect(pick('bu', '2부')).toMatchObject({ start: 84 });
    expect(pick('dovira', '1부')).toMatchObject({ start: 20, end: 22 });
    expect(pick('dovira', '2부')).toMatchObject({ start: 84, end: 86 });
    // 장 시작 쪽(23·87)은 쪽 번호가 있으니 반대쪽 면 제목에 밀리지 않는다
    expect(pick('jang', '1장')).toMatchObject({ start: 23 });
    expect(pick('jang', '3장')).toMatchObject({ start: 87 });
    expect(out.some((r) => r.kind === 'dovira' && r.label === '1장')).toBe(false);
    expect(out.some((r) => r.kind === 'dovira' && r.label === '3장')).toBe(false);
  });
});
