import { describe, expect, it } from 'vitest';
import {
  TWO_PAGE_LAYOUT_AUTO,
  TWO_PAGE_LAYOUT_SINGLE,
  TWO_PAGE_LAYOUT_SPREAD,
  facingFilePages,
  formatJumpPageText,
  layoutFromUserPageInput,
  layoutModeShortLabel,
  resolveLayoutMode,
  resolveVisibleSpread,
  stepSpreadSystemPage,
} from './twoPageView.js';
import {
  shiftFromPrintedInput,
  spreadRangeForFolio,
} from './printedPageDisplay.js';

describe('facingFilePages', () => {
  it('미보정·1P로 시작 — 1쪽은 오른쪽만, 2-3은 짝', () => {
    expect(
      facingFilePages({
        systemPage: 1,
        numPages: 10,
        firstPageSingle: true,
      }),
    ).toEqual({ left: null, right: 1 });
    expect(
      facingFilePages({
        systemPage: 2,
        numPages: 10,
        firstPageSingle: true,
      }),
    ).toEqual({ left: 2, right: 3 });
    expect(
      facingFilePages({
        systemPage: 3,
        numPages: 10,
        firstPageSingle: true,
      }),
    ).toEqual({ left: 2, right: 3 });
  });

  it('마지막 짝수는 왼쪽만', () => {
    expect(
      facingFilePages({
        systemPage: 10,
        numPages: 10,
        firstPageSingle: true,
      }),
    ).toEqual({ left: 10, right: null });
  });

  it('맞춘 인쇄 쪽이 홀수면 오른쪽', () => {
    expect(
      facingFilePages({
        systemPage: 11,
        numPages: 40,
        shift: 30,
        anchorPage: 11,
        firstPageSingle: true,
      }),
    ).toEqual({ left: 10, right: 11 });
  });
});

describe('resolveVisibleSpread', () => {
  it('꺼져 있으면 한 장만', () => {
    const vis = resolveVisibleSpread({
      enabled: false,
      systemPage: 4,
      numPages: 10,
    });
    expect(vis.pair).toBe(false);
    expect(vis.left).toBe(4);
    expect(vis.right).toBeNull();
  });

  it('한 쪽씩이면 빈 칸을 포함한 펼침', () => {
    const vis = resolveVisibleSpread({
      enabled: true,
      systemPage: 1,
      numPages: 10,
      layoutOverride: TWO_PAGE_LAYOUT_SINGLE,
    });
    expect(vis.pair).toBe(true);
    expect(vis.left).toBeNull();
    expect(vis.right).toBe(1);
  });

  it('붙어 온 원고는 짝을 만들지 않는다', () => {
    const vis = resolveVisibleSpread({
      enabled: true,
      systemPage: 4,
      numPages: 10,
      layoutOverride: TWO_PAGE_LAYOUT_SPREAD,
    });
    expect(vis.pair).toBe(false);
    expect(vis.left).toBe(4);
    expect(vis.right).toBeNull();
  });
});

describe('resolveLayoutMode', () => {
  it('자동은 페이지를 보지 않고 한 쪽씩이다', () => {
    expect(resolveLayoutMode(TWO_PAGE_LAYOUT_AUTO)).toBe(TWO_PAGE_LAYOUT_SINGLE);
    expect(
      resolveLayoutMode(TWO_PAGE_LAYOUT_AUTO, {
        items: [],
        pageWidth: 1190,
        pageHeight: 842,
      }),
    ).toBe(TWO_PAGE_LAYOUT_SINGLE);
  });

  it('양면·단면 메뉴는 그대로 따른다', () => {
    expect(resolveLayoutMode(TWO_PAGE_LAYOUT_SPREAD)).toBe(
      TWO_PAGE_LAYOUT_SPREAD,
    );
    expect(resolveLayoutMode(TWO_PAGE_LAYOUT_SINGLE)).toBe(
      TWO_PAGE_LAYOUT_SINGLE,
    );
  });
});

describe('layoutFromUserPageInput', () => {
  it('한 장 화면에 10-11을 넣으면 양면 원고다', () => {
    expect(
      layoutFromUserPageInput({
        override: TWO_PAGE_LAYOUT_AUTO,
        raw: '10-11',
        pairView: false,
      }),
    ).toEqual({ layout: TWO_PAGE_LAYOUT_SPREAD, isSpread: true });
  });

  it('양면 보기에서 넣은 10-11은 단면 펼침 맞추기다', () => {
    expect(
      layoutFromUserPageInput({
        override: TWO_PAGE_LAYOUT_AUTO,
        raw: '10-11',
        pairView: true,
      }),
    ).toEqual({ layout: TWO_PAGE_LAYOUT_SINGLE, isSpread: false });
  });

  it('숫자 하나만 넣으면 단면이다', () => {
    expect(
      layoutFromUserPageInput({
        override: TWO_PAGE_LAYOUT_AUTO,
        raw: '12',
        pairView: false,
      }),
    ).toEqual({ layout: TWO_PAGE_LAYOUT_SINGLE, isSpread: false });
  });

  it('이미 고른 형태는 입력이 덮지 않는다', () => {
    expect(
      layoutFromUserPageInput({
        override: TWO_PAGE_LAYOUT_SPREAD,
        raw: '12',
        pairView: false,
      }),
    ).toEqual({ layout: TWO_PAGE_LAYOUT_SPREAD, isSpread: true });
    expect(
      layoutFromUserPageInput({
        override: TWO_PAGE_LAYOUT_SINGLE,
        raw: '10-11',
        pairView: false,
      }),
    ).toEqual({ layout: TWO_PAGE_LAYOUT_SINGLE, isSpread: false });
  });
});

describe('stepSpreadSystemPage', () => {
  const ctx = {
    numPages: 10,
    layoutOverride: TWO_PAGE_LAYOUT_SINGLE,
    firstPageSingle: true,
  };

  it('2-3에서 다음은 4', () => {
    expect(stepSpreadSystemPage(2, 1, ctx)).toBe(4);
    expect(stepSpreadSystemPage(3, 1, ctx)).toBe(4);
  });

  it('2-3에서 이전은 1', () => {
    expect(stepSpreadSystemPage(2, -1, ctx)).toBe(1);
  });

  it('끝에 닿으면 그 쪽을 유지한다', () => {
    expect(stepSpreadSystemPage(1, -1, ctx)).toBe(1);
    expect(stepSpreadSystemPage(10, 1, ctx)).toBe(10);
  });
});

describe('formatJumpPageText', () => {
  it('1P를 끄고 4-5에서 이전이면 2-3이지 10-4가 아니다', () => {
    const shift = shiftFromPrintedInput({ start: 4, end: 5 }, 12, false);
    const shared = {
      numPages: 40,
      layout: TWO_PAGE_LAYOUT_SINGLE,
      twoPageOn: true,
      shift,
      calibrated: true,
      anchorPage: 12,
      firstPageSingle: false,
    };
    expect(formatJumpPageText({ ...shared, systemPage: 12 })).toBe('4-5');
    expect(formatJumpPageText({ ...shared, systemPage: 10 })).toBe('2-3');
  });

  it('양면 10-11 다음 장은 12-13이다', () => {
    expect(
      formatJumpPageText({
        systemPage: 7,
        numPages: 40,
        layout: TWO_PAGE_LAYOUT_SPREAD,
        calibrated: true,
        shift: 0,
        anchorPage: 6,
        firstPageSingle: true,
      }),
    ).toBe('12-13');
    expect(
      formatJumpPageText({
        systemPage: 7,
        numPages: 40,
        layout: TWO_PAGE_LAYOUT_SINGLE,
        twoPageOn: false,
        calibrated: true,
        shift: 0,
        anchorPage: 6,
        firstPageSingle: true,
      }),
    ).toBe('11');
  });

  it('한 쪽씩 맞춘 뒤 두 쪽 보기는 6-7, 한 쪽은 6', () => {
    const shift = shiftFromPrintedInput(spreadRangeForFolio(6), 14, true);
    const shared = {
      systemPage: 14,
      numPages: 40,
      shift,
      calibrated: true,
      anchorPage: 14,
      firstPageSingle: true,
    };
    expect(
      formatJumpPageText({
        ...shared,
        layout: TWO_PAGE_LAYOUT_SINGLE,
        twoPageOn: true,
      }),
    ).toBe('6-7');
    expect(
      formatJumpPageText({
        ...shared,
        layout: TWO_PAGE_LAYOUT_SINGLE,
        twoPageOn: false,
      }),
    ).toBe('6');
    expect(
      formatJumpPageText({
        ...shared,
        layout: TWO_PAGE_LAYOUT_SPREAD,
        twoPageOn: true,
      }),
    ).toBe('6-7');
  });
});

describe('layoutModeShortLabel', () => {
  it('자동이면 지금 추정값을 글자로 보여 준다', () => {
    expect(
      layoutModeShortLabel(TWO_PAGE_LAYOUT_AUTO, TWO_PAGE_LAYOUT_SINGLE),
    ).toBe('단면');
    expect(
      layoutModeShortLabel(TWO_PAGE_LAYOUT_SPREAD, TWO_PAGE_LAYOUT_SPREAD),
    ).toBe('양면');
  });
});
