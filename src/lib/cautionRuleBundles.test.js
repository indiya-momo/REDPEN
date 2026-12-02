import { describe, expect, it } from 'vitest';
import { CAUTION_GROUPS } from './cautionRules.js';
import {
  buildCautionChecklistBundles,
  buildCautionRuleBundles,
  cautionItemBundleKey,
  groupEntriesByCommonWord,
} from './cautionRuleBundles.js';
import {
  CAUTION_GROUPS,
  MEANING_SPLIT_TOGGLE_ID,
} from './cautionRules.js';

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

describe('buildCautionChecklistBundles', () => {
  it('뜻 갈림 칸을 「띄어쓰기로 뜻이 달라지는 경우(명사)」 폴더 맨 앞에 넣고 개수에 센다', () => {
    const base = buildCautionRuleBundles(CAUTION_GROUPS);
    const folder = '띄어쓰기로 뜻이 달라지는 경우(명사)';
    const baseFolder = base.find((b) => b.label === folder);
    expect(baseFolder).toBeTruthy();

    const bundles = buildCautionChecklistBundles(CAUTION_GROUPS);
    const withToggle = bundles.find((b) => b.label === folder);
    expect(withToggle.entries[0].item.id).toBe(MEANING_SPLIT_TOGGLE_ID);
    expect(withToggle.ruleCount).toBe(baseFolder.ruleCount + 1);
    expect(bundles).toHaveLength(base.length);
    expect(
      bundles.filter((b) =>
        b.entries.some((e) => e.item.id === MEANING_SPLIT_TOGGLE_ID),
      ),
    ).toHaveLength(1);
  });
});

describe('groupEntriesByCommonWord', () => {
  const entry = (id, stems) => ({ item: item(id, { stems }) });

  it('공통 낱말별로 묶고, 앞말 묶음이 뒷말을 둘 이상 같이 가지면 합친다', () => {
    const entries = [
      entry('a1', ['안개 속', '안갯속']),
      entry('a2', ['배 속']),
      entry('a3', ['가슴 속']),
      entry('b1', ['큰 일']),
      entry('b2', ['큰 방']),
      entry('b3', ['작은 방']),
      entry('b4', ['작은 일']),
      entry('c1', ['먼 빛']),
    ];
    const { loose, groups } = groupEntriesByCommonWord(entries);
    expect(groups.map((g) => g.label)).toEqual(['^속', '큰^·작은^']);
    expect(groups[0].entries.map((e) => e.item.id)).toEqual(['a1', 'a2', 'a3']);
    expect(groups[1].entries.map((e) => e.item.id)).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect(loose.map((e) => e.item.id)).toEqual(['c1']);
  });

  it('항목이 하나뿐인 낱말은 묶지 않는다', () => {
    const { loose, groups } = groupEntriesByCommonWord([
      entry('x', ['큰 일']),
      entry('y', ['작은 방']),
    ]);
    expect(groups).toEqual([]);
    expect(loose).toHaveLength(2);
  });

  it('묶음과 묶이지 않은 항목을 합치면 폴더 항목 전부이고 개수는 그대로다', () => {
    const folder = '띄어쓰기로 뜻이 달라지는 경우(명사)';
    const bundle = buildCautionChecklistBundles(CAUTION_GROUPS).find(
      (b) => b.label === folder,
    );
    const grouped = bundle.wordGroups.flatMap((g) => g.entries);
    expect(bundle.wordGroups.length).toBeGreaterThan(0);
    expect(grouped.length + bundle.looseEntries.length).toBe(bundle.ruleCount);
    expect(bundle.looseEntries[0].item.id).toBe(MEANING_SPLIT_TOGGLE_ID);
    const ids = [...grouped, ...bundle.looseEntries].map((e) => e.item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(bundle.cells.flatMap((cell) => cell.entries)).toHaveLength(bundle.ruleCount);
    expect(bundle.cells.length).toBe(
      bundle.looseEntries.length + bundle.wordGroups.length,
    );
    expect(bundle.wordGroups.map((g) => g.label)).toEqual(
      expect.arrayContaining(['^속', '큰^·작은^']),
    );
  });
});
