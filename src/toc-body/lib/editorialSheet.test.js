import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_SHEET_COLS,
  addDoviraRanges,
  addGapRanges,
  buildEditorialSheet,
  buildSheetRows,
  expectedSheetRange,
  rowRangeSegments,
  trimRangesBeforeToc,
} from './editorialSheet.js';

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
