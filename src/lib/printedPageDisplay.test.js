import { describe, expect, it } from 'vitest';
import {
  bookPrintedPageNumber,
  formatPageLabel,
  formatPrintedPageText,
  naturalBookPrintedPage,
  naturalPrintedLeft,
  shiftAfterFirstPageSingleChange,
  shiftFromPrintedInput,
  parsePrintedPageInput,
  spreadRangeForFolio,
  systemPageFromDisplayInput,
  systemPageFromFolio,
} from './printedPageDisplay.js';

describe('printedPageDisplay', () => {
  it('uses natural progression 1, 2-3, 4-5, 6-7 per file page', () => {
    expect(formatPrintedPageText(1, 0, true, 200, 4, true)).toBe('1');
    expect(formatPrintedPageText(2, 0, true, 200, 4, true)).toBe('2-3');
    expect(formatPrintedPageText(3, 0, true, 200, 4, true)).toBe('4-5');
    expect(formatPrintedPageText(4, 0, true, 200, 4, true)).toBe('6-7');
    expect(formatPrintedPageText(5, 0, true, 200, 4, true)).toBe('8-9');
  });

  it('starts spreads from 1-2 when first page is not single', () => {
    expect(formatPrintedPageText(1, 0, true, 200, 4, false)).toBe('1-2');
    expect(formatPrintedPageText(2, 0, true, 200, 4, false)).toBe('3-4');
  });

  it('derives zero shift when calibrating 6-7 on file page 4', () => {
    const parsed = { start: 6, end: 7 };
    expect(shiftFromPrintedInput(parsed, 4, true)).toBe(0);
    expect(naturalPrintedLeft(4, true)).toBe(6);
  });

  it('applies shift only from anchor page onward', () => {
    const shift = -16;
    const anchor = 82;
    expect(formatPrintedPageText(2, shift, true, 200, anchor, true)).toBe('2-3');
    expect(formatPrintedPageText(81, shift, true, 200, anchor, true)).toBe(
      '160-161',
    );
    expect(formatPrintedPageText(82, shift, true, 200, anchor, true)).toBe(
      '146-147',
    );
    expect(formatPageLabel(82, shift, true, 200, anchor, true)).toBe('146-147P');
  });

  it('formats page labels with trailing P', () => {
    expect(formatPageLabel(4, 0, true, 200, 4, true)).toBe('6-7P');
  });

  it('shows natural printed spreads when shift is null (preview only)', () => {
    expect(formatPrintedPageText(4, null, true, 200, 1, true)).toBe('6-7');
    expect(formatPageLabel(4, null, true, 200, 1, true)).toBe('6-7P');
    expect(systemPageFromDisplayInput('6-7', null, true, 200, 1, true)).toBe(4);
  });

  it('derives shift 30 when calibrating book spread 50-51 on file page 11', () => {
    const parsed = { start: 50, end: 51 };
    expect(shiftFromPrintedInput(parsed, 11, true)).toBe(30);
    expect(formatPrintedPageText(11, 30, true, 200, 11, true)).toBe('50-51');
    expect(formatPageLabel(11, 30, true, 200, 11, true)).toBe('50-51P');
    expect(systemPageFromDisplayInput('50-51', 30, true, 200, 11, true)).toBe(11);
  });

  it('does not treat spread input as single-page offset', () => {
    const parsed = { start: 50, end: 51 };
    expect(shiftFromPrintedInput({ start: 50, end: 50 }, 11, true)).toBe(39);
    expect(shiftFromPrintedInput(parsed, 11, true)).toBe(30);
  });

  it('converts spread input back to system page', () => {
    expect(systemPageFromDisplayInput('6-7', 0, true, 200, 4, true)).toBe(4);
    expect(systemPageFromDisplayInput('2-3', 0, true, 200, 4, true)).toBe(2);
    expect(systemPageFromDisplayInput('146', -16, true, 200, 82, true)).toBe(
      82,
    );
    expect(systemPageFromDisplayInput('146P', -16, true, 200, 82, true)).toBe(
      82,
    );
  });

  it('1P로 시작 토글 시 앵커 인쇄 쪽수를 유지하며 shift를 재계산한다', () => {
    const anchor = 4;
    const shift = shiftFromPrintedInput({ start: 6, end: 7 }, anchor, true);
    expect(shift).toBe(0);
    const nextShift = shiftAfterFirstPageSingleChange(shift, anchor, true, false);
    expect(formatPrintedPageText(anchor, nextShift, true, 200, anchor, false)).toBe(
      '6-7',
    );
    expect(systemPageFromDisplayInput('6-7', nextShift, true, 200, anchor, false)).toBe(
      anchor,
    );
  });

  it('maps file pages to single book sides for result pills', () => {
    expect(naturalBookPrintedPage(1, true)).toBe(1);
    expect(naturalBookPrintedPage(2, true)).toBe(2);
    expect(naturalBookPrintedPage(3, true)).toBe(3);
    expect(naturalBookPrintedPage(4, true)).toBe(4);
  });

  it('calibrates book sides from anchor spread left', () => {
    const anchor = 141;
    const shift = 0;
    expect(bookPrintedPageNumber(140, shift, true, anchor, true)).toBe(280);
    expect(bookPrintedPageNumber(141, shift, true, anchor, true)).toBe(281);
    expect(bookPrintedPageNumber(139, shift, true, anchor, true)).toBe(139);
  });

  it('한 쪽씩 단면 6은 짝수 왼쪽 펼침 6-7로 맞춘다', () => {
    expect(spreadRangeForFolio(6)).toEqual({ start: 6, end: 7 });
    expect(spreadRangeForFolio(7)).toEqual({ start: 6, end: 7 });
    expect(spreadRangeForFolio(1)).toEqual({ start: 1, end: 1 });
    const shift = shiftFromPrintedInput(spreadRangeForFolio(6), 14, true);
    expect(bookPrintedPageNumber(14, shift, true, 14, true)).toBe(6);
    expect(bookPrintedPageNumber(15, shift, true, 14, true)).toBe(7);
    expect(formatPrintedPageText(14, shift, true, 200, 14, true)).toBe('6-7');
    expect(systemPageFromFolio(6, shift, true, 200, 14, true)).toBe(14);
    expect(systemPageFromFolio(7, shift, true, 200, 14, true)).toBe(15);
  });

  it('홀수 7을 붙어 온으로 보면 6-7이지 7-8이 아니다', () => {
    const shift = shiftFromPrintedInput(spreadRangeForFolio(7), 15, true);
    expect(bookPrintedPageNumber(15, shift, true, 15, true)).toBe(7);
    expect(formatPrintedPageText(15, shift, true, 200, 15, true)).toBe('6-7');
  });

  it('단면 펼침에 8-9를 넣으면 지금 펼침이 8-9다', () => {
    const shift = shiftFromPrintedInput({ start: 8, end: 9 }, 16, false);
    expect(bookPrintedPageNumber(16, shift, true, 16, false)).toBe(9);
    expect(bookPrintedPageNumber(15, shift, true, 16, false)).toBe(8);
    expect(bookPrintedPageNumber(14, shift, true, 16, false)).toBe(7);
  });

  it('1P로 시작이면 맞춘 앞(표지·목차)은 그대로다', () => {
    const shift = shiftFromPrintedInput({ start: 8, end: 9 }, 16, true);
    expect(bookPrintedPageNumber(16, shift, true, 16, true)).toBe(8);
    expect(bookPrintedPageNumber(14, shift, true, 16, true)).toBe(14);
  });

  it('1P로 시작을 끄면 4-5의 앞 펼침은 2-3이다', () => {
    const shift = shiftFromPrintedInput({ start: 4, end: 5 }, 12, false);
    expect(bookPrintedPageNumber(12, shift, true, 12, false)).toBe(5);
    expect(bookPrintedPageNumber(11, shift, true, 12, false)).toBe(4);
    expect(bookPrintedPageNumber(10, shift, true, 12, false)).toBe(3);
    expect(bookPrintedPageNumber(9, shift, true, 12, false)).toBe(2);
  });

  it('1은 혼자 남는다', () => {
    const shift = shiftFromPrintedInput(spreadRangeForFolio(1), 1, true);
    expect(shift).toBe(0);
    expect(formatPrintedPageText(1, shift, true, 200, 1, true)).toBe('1');
    expect(bookPrintedPageNumber(1, shift, true, 1, true)).toBe(1);
  });

  it('표지 때문에 음수 쪽도 펼침으로 읽고 그 파일 장으로 간다', () => {
    const shift = -12;
    const anchor = 5;
    expect(formatPrintedPageText(5, shift, true, 200, anchor, true)).toBe(
      '-4--3',
    );
    expect(formatPrintedPageText(6, shift, true, 200, anchor, true)).toBe(
      '-2--1',
    );
    expect(spreadRangeForFolio(-2)).toEqual({ start: -2, end: -1 });
    expect(spreadRangeForFolio(-4)).toEqual({ start: -4, end: -3 });
    expect(parsePrintedPageInput('-4')).toEqual({ start: -4, end: -4 });
    expect(parsePrintedPageInput('-4--3')).toEqual({ start: -4, end: -3 });
    expect(systemPageFromDisplayInput('-4', shift, true, 200, anchor, true)).toBe(
      5,
    );
    expect(systemPageFromDisplayInput('-4--3', shift, true, 200, anchor, true)).toBe(
      5,
    );
    expect(systemPageFromDisplayInput('-2', shift, true, 200, anchor, true)).toBe(
      6,
    );
    expect(systemPageFromDisplayInput('-2--1', shift, true, 200, anchor, true)).toBe(
      6,
    );
    expect(systemPageFromFolio(-3, shift, true, 200, anchor, true)).toBe(5);
    expect(systemPageFromFolio(-2, shift, true, 200, anchor, true)).toBe(6);
  });
});
