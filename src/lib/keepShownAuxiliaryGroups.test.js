import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearShownAuxiliaryGroups,
  mergeKeptAuxiliaryGroups,
} from './keepShownAuxiliaryGroups.js';

function aux(label, texts) {
  return {
    patternKind: 'auxiliary-verb',
    label,
    instances: texts.map((matchedText) => ({ matchedText })),
  };
}

describe('mergeKeptAuxiliaryGroups', () => {
  beforeEach(() => {
    clearShownAuxiliaryGroups();
  });

  it('건수가 있으면 그 묶음을 기억한다', () => {
    const next = mergeKeptAuxiliaryGroups(
      [{ patternKind: 'compound-find', instances: [{}] }],
      [aux('가다', ['가 있다', '가있다'])],
      true,
    );
    expect(next).toHaveLength(2);
    expect(next[1].instances).toHaveLength(2);
  });

  it('이미 보인 본보조를 빈 결과로 0으로 덮지 않는다', () => {
    mergeKeptAuxiliaryGroups([], [aux('가다', ['가 있다'])], true);
    const next = mergeKeptAuxiliaryGroups([], [], true);
    expect(next).toHaveLength(1);
    expect(next[0].instances).toHaveLength(1);
    expect(next[0].instances[0].matchedText).toBe('가 있다');
  });

  it('새 검수 전에는 기억을 비워 진짜 0을 그대로 둔다', () => {
    mergeKeptAuxiliaryGroups([], [aux('가다', ['가 있다'])], true);
    clearShownAuxiliaryGroups();
    const next = mergeKeptAuxiliaryGroups([], [], true);
    expect(next).toEqual([]);
  });

  it('유지는 자동 검수에서만 한다', () => {
    mergeKeptAuxiliaryGroups([], [aux('가다', ['가 있다'])], true);
    const next = mergeKeptAuxiliaryGroups([], [], false);
    expect(next).toEqual([]);
  });
});
