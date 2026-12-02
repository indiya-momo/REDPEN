import { describe, expect, it } from 'vitest';
import { CAUTION_GROUPS } from './cautionRules.js';
import {
  buildCautionRuleBundles,
  cautionItemBundleKey,
} from './cautionRuleBundles.js';

/** @param {Partial<import('./cautionRules.js').CautionGroup> & { id: string }} group */
function group(group) {
  return {
    tip: '',
    items: [],
    ...group,
  };
}

/** @param {string} id @param {Partial<import('./cautionRules.js').CautionItem>} [overrides */
function item(id, overrides = {}) {
  return {
    id,
    label: id,
    enabled: true,
    matchMode: 'any-before',
    inventoryOnly: false,
    ...overrides,
  };
}

describe('cautionItemBundleKey', () => {
  it('항목 groupLabel을 우선한다', () => {
    expect(
      cautionItemBundleKey(
        item('a', { groupLabel: '띄어쓰기로 뜻이 달라지는 경우' }),
        group({ id: 'g1', title: '틀리기 쉬운 경우' }),
      ),
    ).toBe('띄어쓰기로 뜻이 달라지는 경우');
  });
});

describe('buildCautionRuleBundles', () => {
  it('같은 groupLabel 항목을 한 묶음으로 합친다', () => {
    const bundles = buildCautionRuleBundles([
      group({
        id: 'eogan-eomi',
        title: '틀리기 쉬운 경우',
        items: [
          item('mot', { groupLabel: '띄어쓰기로 뜻이 달라지는 경우' }),
          item('doei', { groupLabel: '틀리기 쉬운 경우' }),
          item('aniyo', { groupLabel: '틀리기 쉬운 경우' }),
        ],
      }),
    ]);

    expect(bundles).toHaveLength(2);
    expect(bundles[0].label).toBe('띄어쓰기로 뜻이 달라지는 경우');
    expect(bundles[0].entries.map((e) => e.item.id)).toEqual(['mot']);
    expect(bundles[1].label).toBe('틀리기 쉬운 경우');
    expect(bundles[1].ruleCount).toBe(2);
  });

  it('용언 등 다음에 명사, 그다음 헷갈리기 쉬운 경우', () => {
    const bundles = buildCautionRuleBundles([
      group({
        id: 'mixed',
        title: '섞임',
        items: [
          item('confuse', { groupLabel: '헷갈리기 쉬운 경우' }),
          item('noun', { groupLabel: '띄어쓰기로 뜻이 달라지는 경우(명사)' }),
          item('verb', { groupLabel: '띄어쓰기로 뜻이 달라지는 경우(용언 등)' }),
        ],
      }),
    ]);

    expect(bundles.map((b) => b.label)).toEqual([
      '띄어쓰기로 뜻이 달라지는 경우(용언 등)',
      '띄어쓰기로 뜻이 달라지는 경우(명사)',
      '헷갈리기 쉬운 경우',
    ]);
  });

  it('실제 시트에서 명사가 용언 등과 헷갈리기 사이에 온다', () => {
    const labels = buildCautionRuleBundles(CAUTION_GROUPS).map((b) => b.label);
    expect(labels).toEqual([
      '붙여 쓰는 경우',
      '띄어 쓰는 경우',
      '앞말에 따라 띄어쓰기가 달라지는 경우',
      '띄어쓰기로 뜻이 달라지는 경우(용언 등)',
      '띄어쓰기로 뜻이 달라지는 경우(명사)',
      '헷갈리기 쉬운 경우',
    ]);
  });
});
