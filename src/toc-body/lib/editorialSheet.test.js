import { describe, expect, it } from 'vitest';
import {
  editorialSheetBandSpans,
  editorialSheetChrome,
  editorialSheetDoviraText,
  editorialSheetPartBandText,
  editorialSheetPartFlow,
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
  editorialSheetShowsTailLabel,
  editorialSheetTailLabel,
  editorialSheetTailSpan,
} from './editorialSheetLayout.js';
import {
  EDITORIAL_SHEET_COLS,
  addDoviraRanges,
  addGapRanges,
  buildEditorialSheet,
  buildSheetRows,
  editorialSheetBlankPrintPages,
  isEditorialBlankPage,
  negativePrintSpan,
  expectedSheetRange,
  rowRangeSegments,
} from './editorialSheet.js';
import { trimRangesBeforeToc } from './chapterRanges.js';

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
      const tail = editorialSheetTailSpan(row.pages.length, EDITORIAL_SHEET_COLS);
      expect(tail ? tail.colEnd : row.pages.length).toBe(32);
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
      const tail = editorialSheetTailSpan(row.pages.length, EDITORIAL_SHEET_COLS);
      expect(tail ? tail.colEnd : row.pages.length).toBe(32);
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
  it('4단위만 숫자를 두고, 304쪽 행의 빈칸은 17칸부터 한 덩어리다', () => {
    expect(editorialSheetShowsPageNumber(4)).toBe(true);
    expect(editorialSheetShowsPageNumber(304)).toBe(true);
    expect(editorialSheetShowsPageNumber(305)).toBe(false);
    expect(editorialSheetTailSpan(16, 32)).toEqual({ colStart: 17, colEnd: 32 });
    expect(editorialSheetTailSpan(32, 32)).toBeNull();
    expect(editorialSheetTailLabel()).toBe('끝');
    expect(editorialSheetBlankLabel()).toBe('백');
    expect(editorialSheetShowsTailLabel(91, new Set([89, 91]))).toBe(false);
    expect(editorialSheetShowsTailLabel(91, new Set([89]))).toBe(true);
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
    const chrome = editorialSheetChrome(ranges, 1, 32, rows);
    expect(chrome.parts.map((item) => item.short)).toEqual(['1부']);
    expect(chrome.parts.map((item) => item.text)).toEqual(['1부 | 등장']);
    expect(chrome.parts[0]).toMatchObject({ priorCols: 0, ellipsis: false });
    expect(chrome.subs.map((item) => item.short)).toEqual(['추천사', '1장']);
    expect(chrome.markers.map((item) => item.page)).toEqual([20]);
    const continued = editorialSheetChrome(ranges, 33, 64, rows);
    expect(continued.parts).toEqual([
      expect.objectContaining({
        colStart: 1,
        colEnd: 31,
        short: '1부',
        text: '1부 | 등장',
        priorCols: 13,
        ellipsis: true,
      }),
    ]);
  });

  it('파트 글은 다음 줄 띠에 이어 쓰고, 마지막 칸만 … 한다', () => {
    const ranges = [
      {
        title: 'PART Ⅱ 외래관광객 방한관광 동향',
        label: 'PART Ⅱ',
        kind: 'bu',
        start: 21,
        end: 47,
        tocPage: 21,
      },
    ];
    const rows = [
      { start: -4, end: 28 },
      { start: 29, end: 60 },
    ];
    expect(editorialSheetPartBandText(ranges[0])).toBe(
      'PART Ⅱ | 외래관광객 방한관광 동향',
    );
    expect(editorialSheetPartFlow(ranges[0], -4, 28, rows)).toEqual({
      priorCols: 0,
      ellipsis: false,
    });
    expect(editorialSheetPartFlow(ranges[0], 29, 60, rows)).toEqual({
      priorCols: 8,
      ellipsis: true,
    });
    expect(editorialSheetChrome(ranges, -4, 28, rows).parts[0]).toMatchObject({
      colSpan: 8,
      priorCols: 0,
      ellipsis: false,
    });
    expect(editorialSheetChrome(ranges, 29, 60, rows).parts[0]).toMatchObject({
      colSpan: 19,
      priorCols: 8,
      ellipsis: true,
    });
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
