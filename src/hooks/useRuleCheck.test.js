import { describe, expect, it } from 'vitest';
import { useRuleCheck } from './useRuleCheck.js';
import {
  ALL_CHECK_TIMELINE_STEPS,
  allCheckProgressCopy,
  allCheckBarSegmentMs,
  allCheckEtaCopy,
  estimateAllCheckMinutes,
  estimateAllCheckSeconds,
  initialAllCheckStatuses,
  isSameManuscriptRecheckFree,
  manuscriptCheckKey,
  markAuxiliaryComplete,
  markSpellingDisplayComplete,
  markUnifyComplete,
  selectedAllCheckSteps,
  spellingDisplaySliceMs,
  SPELLING_DISPLAY_BAR_SPEED,
} from '../lib/allCheckEstimate.js';
import {
  rememberAllCheckPaidKey,
  runRegisteredUnifyCandidateFind,
  shouldSkipUnifyFindQuota,
} from './useUnifyCandidateFind.js';
import { summarizeUnifyListSnapshot } from '../lib/runUnifyCandidateFind.js';

describe('useRuleCheck', () => {
  it('runAllCheck를 훅에서 쓸 수 있다', () => {
    expect(typeof useRuleCheck).toBe('function');
  });
});

describe('estimateAllCheckMinutes', () => {
  it('98쪽은 화면 60%로 2분이다', () => {
    expect(estimateAllCheckSeconds(98)).toBeCloseTo(7 + 98 * 1.5, 5);
    expect(estimateAllCheckMinutes(98)).toBe(2);
  });

  it('199쪽은 화면 60%로 4분이다', () => {
    expect(estimateAllCheckMinutes(199)).toBe(4);
  });

  it('로딩 문구는 절반~최댓값 구간이다', () => {
    expect(allCheckEtaCopy(4)).toBe('예상 시간 : 약 [2~4]분');
  });
});

describe('spellingDisplaySliceMs', () => {
  it('①~③ 보기용 칸은 쪽당 0.4초를 셋으로 나눈 뒤 2배·1.3배로 움직인다', () => {
    expect(spellingDisplaySliceMs(90)).toBeCloseTo(
      6_000 / SPELLING_DISPLAY_BAR_SPEED,
      5,
    );
    expect(allCheckBarSegmentMs(0, 90)).toBeCloseTo(
      6_000 / SPELLING_DISPLAY_BAR_SPEED,
      5,
    );
    expect(allCheckBarSegmentMs(3, 90)).toBe(22_500);
    expect(allCheckBarSegmentMs(4, 90)).toBe(76_500);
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
  it('③ 진행은 3/5 편집자 검토 필요이다', () => {
    expect(allCheckProgressCopy(2)).toEqual({
      current: 3,
      total: 5,
      label: '편집자 검토 필요',
    });
  });

  it('⑤ 진행은 5/5 표기 통일이다', () => {
    expect(ALL_CHECK_TIMELINE_STEPS[4].deferred).toBeUndefined();
    expect(allCheckProgressCopy(4)).toEqual({
      current: 5,
      total: 5,
      label: '표기 통일',
    });
  });

  it('③만 고르면 ④는 빠진다', () => {
    const steps = selectedAllCheckSteps({
      spelling: false,
      loanword: false,
      caution: true,
      auxiliary: false,
      unify: false,
    });
    expect(steps.map((s) => s.id)).toEqual(['caution']);
    expect(allCheckProgressCopy(0, steps)).toEqual({
      current: 1,
      total: 1,
      label: '편집자 검토 필요',
    });
  });

  it('고른 칸만 분모에 넣는다', () => {
    const steps = selectedAllCheckSteps({
      spelling: true,
      loanword: false,
      caution: false,
      auxiliary: false,
      unify: true,
    });
    expect(steps.map((s) => s.id)).toEqual(['spelling', 'unify']);
    expect(allCheckProgressCopy(0, steps)).toEqual({
      current: 1,
      total: 2,
      label: '맞춤법 규칙',
    });
    expect(allCheckProgressCopy(1, steps)).toEqual({
      current: 2,
      total: 2,
      label: '표기 통일',
    });
  });
});

describe('timeline status helpers', () => {
  it('처음에는 ①만 검수 중이다', () => {
    expect(initialAllCheckStatuses()).toEqual([
      'running',
      'pending',
      'pending',
      'pending',
      'pending',
    ]);
  });

  it('맞춤법 구간이 끝나면 ④를 켠다', () => {
    expect(markSpellingDisplayComplete(initialAllCheckStatuses())).toEqual([
      'done',
      'done',
      'done',
      'running',
      'pending',
    ]);
  });

  it('④가 끝나면 ⑤를 켠다', () => {
    expect(markAuxiliaryComplete()).toEqual([
      'done',
      'done',
      'done',
      'done',
      'running',
    ]);
  });

  it('⑤가 끝나면 모두 완료다', () => {
    expect(markUnifyComplete()).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
    ]);
  });
});

describe('shouldSkipUnifyFindQuota', () => {
  it('같은 원고가 이미 차감됐으면 찾기도 차감하지 않는다', () => {
    rememberAllCheckPaidKey('1:가나다');
    expect(shouldSkipUnifyFindQuota([{ text: '가나다' }])).toBe(true);
    rememberAllCheckPaidKey('');
    expect(shouldSkipUnifyFindQuota([{ text: '가나다' }])).toBe(false);
    expect(
      shouldSkipUnifyFindQuota([{ text: '가나다' }], { skipQuota: true }),
    ).toBe(true);
  });
});

describe('runRegisteredUnifyCandidateFind', () => {
  it('등록이 없으면 skipped다', async () => {
    const out = await runRegisteredUnifyCandidateFind();
    expect(out).toEqual({ ok: false, skipped: true, reason: 'unregistered' });
  });
});

describe('summarizeUnifyListSnapshot', () => {
  it('빈 그룹은 0이다', () => {
    const snap = summarizeUnifyListSnapshot([]);
    expect(snap.itemCount).toBe(0);
    expect(snap.findings).toBe(0);
    expect(snap.listClusters).toEqual([]);
  });
});
