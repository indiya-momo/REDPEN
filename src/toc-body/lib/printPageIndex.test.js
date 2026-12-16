import { describe, expect, it } from 'vitest';
import { formatPrintedPageText } from '../../lib/printedPageDisplay.js';
import {
  buildPrintPageIndex,
  formatPrintStamp,
  getPrintStamp,
  stampCoversPrint,
  stampPrintDistance,
  stampTouchesPrintSet,
} from './printPageIndex.js';

describe('printPageIndex — 쪽 대장', () => {
  it('보정이 없으면 파일 쪽 = 인쇄 쪽', () => {
    const index = buildPrintPageIndex([1, 2, 3]);
    expect(getPrintStamp(index, 2)).toEqual({
      pageNum: 2,
      printStart: 2,
      printEnd: 2,
    });
  });

  it('펼침면 — 첫 장 단독, 이후 두 쪽씩', () => {
    const label = (s) => formatPrintedPageText(s, 0, true, 999, 1, true);
    const index = buildPrintPageIndex([1, 2, 4], label);
    expect(formatPrintStamp(getPrintStamp(index, 1))).toBe('1');
    expect(formatPrintStamp(getPrintStamp(index, 2))).toBe('2-3');
    expect(formatPrintStamp(getPrintStamp(index, 4))).toBe('6-7');
  });

  it('한 쪽짜리 PDF — 목차판 18 바로 앞 17쪽은 제외 대상이 아니다', () => {
    const index = buildPrintPageIndex([17, 18], (s) => String(s));
    const exclude = new Set([18, 19, 20]);
    expect(stampTouchesPrintSet(getPrintStamp(index, 17), exclude)).toBe(false);
    expect(stampTouchesPrintSet(getPrintStamp(index, 18), exclude)).toBe(true);
  });

  it('읽을 수 없는 인쇄 쪽 글자는 파일 쪽으로 대신한다', () => {
    const index = buildPrintPageIndex([5], () => '표지');
    expect(formatPrintStamp(getPrintStamp(index, 5))).toBe('5');
  });

  it('실림 여부와 거리', () => {
    const stamp = { pageNum: 12, printStart: 24, printEnd: 25 };
    expect(stampCoversPrint(stamp, 25)).toBe(true);
    expect(stampCoversPrint(stamp, 26)).toBe(false);
    expect(stampPrintDistance(stamp, 24)).toBe(0);
    expect(stampPrintDistance(stamp, 30)).toBe(5);
    expect(stampPrintDistance(stamp, 20)).toBe(4);
  });
});
