import { describe, expect, it } from 'vitest';
import {
  TWO_PAGE_LAYOUT_AUTO,
  TWO_PAGE_LAYOUT_SINGLE,
  TWO_PAGE_LAYOUT_SPREAD,
  facingFilePages,
  resolveLayoutMode,
  resolveVisibleSpread,
  stepSpreadSystemPage,
} from './twoPageView.js';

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
  it('자동은 펼침면 텍스트가 없으면 한 쪽씩', () => {
    expect(resolveLayoutMode(TWO_PAGE_LAYOUT_AUTO, { items: [] })).toBe(
      TWO_PAGE_LAYOUT_SINGLE,
    );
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
