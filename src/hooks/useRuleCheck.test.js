import { describe, expect, it } from 'vitest';
import { useRuleCheck } from './useRuleCheck.js';
import {
  ALL_CHECK_TIMELINE_STEPS,
  allCheckProgressCopy,
  estimateAllCheckMinutes,
  estimateAllCheckSeconds,
  initialAllCheckStatuses,
  isSameManuscriptRecheckFree,
  manuscriptCheckKey,
  markAuxiliaryComplete,
  markSpellingDisplayComplete,
  spellingDisplaySliceMs,
} from '../lib/allCheckEstimate.js';

describe('useRuleCheck', () => {
  it('runAllCheck를 훅에서 쓸 수 있다', () => {
    expect(typeof useRuleCheck).toBe('function');
  });
});

describe('estimateAllCheckMinutes', () => {
  it('98쪽은 4분으로 올린다', () => {
    expect(estimateAllCheckSeconds(98)).toBeCloseTo(15 + 98 * 1.8, 5);
    expect(estimateAllCheckMinutes(98)).toBe(4);
  });

  it('199쪽은 7분으로 올린다', () => {
    expect(estimateAllCheckMinutes(199)).toBe(7);
  });
});

describe('spellingDisplaySliceMs', () => {
  it('①~③ 보기용 칸을 쪽당 0.5초를 셋으로 나눈다', () => {
    expect(spellingDisplaySliceMs(90)).toBe(15_000);
  });
});

describe('manuscriptCheckKey', () => {
  it('쪽 수와 첫 쪽 앞부분으로 같은 원고를 본다', () => {
    const pages = [{ text: '가나다라' }, { text: '마바사' }];
    expect(manuscriptCheckKey(pages)).toBe('2:가나다라');
    expect(isSameManuscriptRecheckFree('2:가나다라', pages)).toBe(true);
    expect(
      isSameManuscriptRecheckFree('2:가나다라', [{ text: '다른원고' }]),
    ).toBe(false);
  });
});

describe('allCheckProgressCopy', () => {
  it('③ 진행은 3/5 편집자 검토 필요 확인 중이다', () => {
    expect(allCheckProgressCopy(2)).toEqual({
      current: 3,
      total: 5,
      label: '편집자 검토 필요 확인 중',
    });
  });

  it('⑤는 흐리게만 두고 진행 문구는 ④에 둔다', () => {
    expect(ALL_CHECK_TIMELINE_STEPS[4].deferred).toBe(true);
    expect(allCheckProgressCopy(4).current).toBe(4);
  });
});

describe('timeline status helpers', () => {
  it('처음에는 ①만 검수 중이고 ⑤는 따로 실행이다', () => {
    expect(initialAllCheckStatuses()).toEqual([
      'running',
      'pending',
      'pending',
      'pending',
      'deferred',
    ]);
  });

  it('맞춤법 구간이 끝나면 ④를 켠다', () => {
    expect(markSpellingDisplayComplete(initialAllCheckStatuses())).toEqual([
      'done',
      'done',
      'done',
      'running',
      'deferred',
    ]);
  });

  it('④가 끝나면 ⑤는 따로 실행으로 남긴다', () => {
    expect(markAuxiliaryComplete()).toEqual([
      'done',
      'done',
      'done',
      'done',
      'deferred',
    ]);
  });
});
