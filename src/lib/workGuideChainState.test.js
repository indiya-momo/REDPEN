import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginGuestBrowse, endGuestBrowse } from './guestBrowsePolicy.js';
import { getWorkGuideChainState } from './workGuideChainState.js';
import { WORK_GUIDE_KEYS, workGuideStorageKey } from './workGuideKeys.js';

/** @type {Record<string, string>} */
const store = {};

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  vi.stubGlobal('localStorage', {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => {
      store[key] = String(value);
    },
    removeItem: (key) => {
      delete store[key];
    },
  });
  vi.stubGlobal('sessionStorage', {
    getItem: (key) => store[`session:${key}`] ?? null,
    setItem: (key, value) => {
      store[`session:${key}`] = String(value);
    },
    removeItem: (key) => {
      delete store[`session:${key}`];
    },
  });
  beginGuestBrowse();
});

afterEach(() => {
  endGuestBrowse();
  vi.unstubAllGlobals();
});

const baseCtx = {
  hasPdf: true,
  pageTextsReady: true,
  workTab: 'spelling',
  spellingCheckDone: false,
};

const keyFor = (key) => workGuideStorageKey('u1', key);

const guestDoneThrough3 = {
  [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
  [keyFor(WORK_GUIDE_KEYS.SPELLING_START_CHECK)]: true,
  [keyFor(WORK_GUIDE_KEYS.FIRST_RESULT)]: true,
};

describe('getWorkGuideChainState', () => {
  it('PDF 열림 후 1단(자동 검수 탭)만 보인다', () => {
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, null, {
      pinAll: false,
    });
    expect(chain.showLeftCriteriaGuide).toBe(true);
    expect(chain.showSpellingStartCheckGuide).toBe(false);
    expect(chain.showFirstResultGuide).toBe(false);
  });

  it('텍스트 추출 전에도 PDF만 있으면 1단이 보인다', () => {
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, pageTextsReady: false },
      keyFor,
      null,
      { pinAll: false },
    );
    expect(chain.showLeftCriteriaGuide).toBe(true);
    expect(chain.showSpellingStartCheckGuide).toBe(false);
    expect(chain.showFirstResultGuide).toBe(false);
  });

  it('1단 확인 후 검수 전에는 말풍선이 없다', () => {
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
    };
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, dismissedMap, {
      pinAll: false,
    });
    expect(chain.showLeftCriteriaGuide).toBe(false);
    expect(chain.showSpellingStartCheckGuide).toBe(false);
    expect(chain.showFirstResultGuide).toBe(false);
    expect(chain.workGuideOpen).toBe(false);
  });

  it('1·2단 확인·검수 완료 후 3단(결과)이 보인다', () => {
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      [keyFor(WORK_GUIDE_KEYS.SPELLING_START_CHECK)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showFirstResultGuide).toBe(true);
    expect(chain.showSpellingStartCheckGuide).toBe(false);
  });

  it('dev force 1이어도 1단 dismiss면 2단으로 넘어간다', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => '1',
      setItem: () => {},
      removeItem: () => {},
    });
    vi.stubGlobal('window', {
      location: { hostname: 'localhost', search: '' },
    });
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
    };
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, dismissedMap, {
      pinAll: false,
    });
    expect(chain.showLeftCriteriaGuide).toBe(false);
    expect(chain.showSpellingStartCheckGuide).toBe(false);
    expect(chain.showFirstResultGuide).toBe(false);
    expect(chain.workGuideOpen).toBe(false);
  });

  it('3단 확인·검수 완료 후 자동 검수 탭에서 4단(⑤ 표기 통일)이 보인다', () => {
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      guestDoneThrough3,
      { pinAll: false },
    );
    expect(chain.showConsistencyGuide).toBe(true);
    expect(chain.requestConsistencyTab).toBe(false);
    expect(chain.showDirectWorkToolboxGuide).toBe(false);
  });

  it('4단 확인 후 자동 검수 탭이 아니면 복귀를 요청한다(5단·결과 유지)', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true, workTab: 'consistency' },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.requestSpellingTab).toBe(true);
    expect(chain.requestConsistencyTab).toBe(false);
    expect(chain.showDirectWorkToolboxGuide).toBe(false);
  });

  it('4단 확인·자동 검수 탭에서 5단(직접 편집 안내)이 보인다', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showDirectWorkToolboxGuide).toBe(true);
    expect(chain.requestConsistencyTab).toBe(false);
    expect(chain.showConsistencyUnifyPinGuide).toBe(false);
    expect(chain.showConsistencyLiteralGuide).toBe(false);
    expect(chain.showAuxiliaryVerbGuide).toBe(false);
  });

  it('직접 편집 안내 확인 후 프로젝트 저장이 보인다', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true, workTab: 'consistency' },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.requestSpellingTab).toBe(false);
    expect(chain.showRuleSetSaveGuide).toBe(false);
    expect(chain.showProjectSaveGuide).toBe(true);
  });

  it('직접 편집 안내 확인 후 다운로드 말풍선은 없다', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showRuleSetSaveGuide).toBe(false);
    expect(chain.showProjectSaveGuide).toBe(true);
  });

  it('6단 확인 후 7단(프로젝트 저장)이 보인다', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)]: true,
      [keyFor(WORK_GUIDE_KEYS.RULE_SET_SAVE)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showProjectSaveGuide).toBe(true);
    expect(chain.showWorkExitGuide).toBe(false);
    expect(chain.showRuleSetSaveGuide).toBe(false);
  });

  it('모든 단계 확인 후 체인이 끝난다', () => {
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.PRE_UPLOAD)]: true,
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.DIRECT_WORK_TOOLBOX)]: true,
      [keyFor(WORK_GUIDE_KEYS.RULE_SET_SAVE)]: true,
      [keyFor(WORK_GUIDE_KEYS.PROJECT_SAVE)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.workGuideOpen).toBe(false);
  });

  it('둘러보기는 통일형·여러항목·본보조·로그아웃 단계를 쓰지 않는다', () => {
    const dismissedMap = {
      ...guestDoneThrough3,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showConsistencyUnifyPinGuide).toBe(false);
    expect(chain.showConsistencyLiteralGuide).toBe(false);
    expect(chain.showAuxiliaryVerbGuide).toBe(false);
    expect(chain.showConsistencyStartCheckGuide).toBe(false);
    expect(chain.showWorkExitGuide).toBe(false);
    expect(chain.showDirectWorkToolboxGuide).toBe(true);
  });

  it('pin 모드여도 1단만 보인다', () => {
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, null, {
      pinAll: true,
    });
    expect(chain.showLeftCriteriaGuide).toBe(true);
    expect(chain.pinAll).toBe(true);
  });

  it('검수 완료여도 3단 미확인이면 4단 대신 3단', () => {
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      [keyFor(WORK_GUIDE_KEYS.SPELLING_START_CHECK)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, spellingCheckDone: true },
      keyFor,
      dismissedMap,
      { pinAll: false },
    );
    expect(chain.showFirstResultGuide).toBe(true);
    expect(chain.showConsistencyGuide).toBe(false);
  });

  it('비로그인·비둘러보기에서는 체인이 꺼진다', () => {
    endGuestBrowse();
    const chain = getWorkGuideChainState('', baseCtx, (k) => k, null, {
      pinAll: true,
      guestBrowseActive: false,
    });
    expect(chain.workGuideOpen).toBe(false);
    expect(chain.showLeftCriteriaGuide).toBe(false);
  });

  it('로그인 회원은 둘러보기 없이도 온보딩 말풍선이 켜진다', () => {
    endGuestBrowse();
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, null, {
      pinAll: false,
      guestBrowseActive: false,
    });
    expect(chain.workGuideOpen).toBe(true);
    expect(chain.showLoanwordIntroGuide).toBe(true);
  });

  it('온보딩 5회 소진 후 말풍선이 뜨지 않는다', () => {
    endGuestBrowse();
    localStorage.setItem(
      'indiya-work-guide-onboarding-exposure--u1',
      JSON.stringify({ count: 5, lastDayId: '2026-06-01' }),
    );
    const chain = getWorkGuideChainState('u1', baseCtx, keyFor, null, {
      pinAll: false,
      guestBrowseActive: false,
    });
    expect(chain.workGuideOpen).toBe(false);
    expect(chain.showLeftCriteriaGuide).toBe(false);
  });

  it('회원 온보딩은 0 외래어 → 1 기준 → 1b 업로드 → 업로드 후 기준 검수 순이다', () => {
    endGuestBrowse();
    const chain0 = getWorkGuideChainState(
      'u1',
      { ...baseCtx, hasPdf: false },
      keyFor,
      null,
      { pinAll: false, guestBrowseActive: false },
    );
    expect(chain0.showLoanwordIntroGuide).toBe(true);
    expect(chain0.showLeftCriteriaGuide).toBe(false);
    expect(chain0.showPreUploadGuide).toBe(false);

    const chain1 = getWorkGuideChainState(
      'u1',
      { ...baseCtx, hasPdf: false },
      keyFor,
      { [keyFor(WORK_GUIDE_KEYS.LOANWORD_INTRO)]: true },
      { pinAll: false, guestBrowseActive: false },
    );
    expect(chain1.showLeftCriteriaGuide).toBe(true);
    expect(chain1.showPreUploadGuide).toBe(false);

    const chain1b = getWorkGuideChainState(
      'u1',
      { ...baseCtx, hasPdf: false },
      keyFor,
      {
        [keyFor(WORK_GUIDE_KEYS.LOANWORD_INTRO)]: true,
        [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      },
      { pinAll: false, guestBrowseActive: false },
    );
    expect(chain1b.showPreUploadGuide).toBe(true);
    expect(chain1b.showSpellingStartCheckGuide).toBe(false);

    const chainAfterUpload = getWorkGuideChainState(
      'u1',
      { ...baseCtx, hasPdf: true, pageTextsReady: true, spellingCheckDone: false },
      keyFor,
      {
        [keyFor(WORK_GUIDE_KEYS.LOANWORD_INTRO)]: true,
        [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      },
      { pinAll: false, guestBrowseActive: false },
    );
    expect(chainAfterUpload.showPreUploadGuide).toBe(false);
    expect(chainAfterUpload.showSpellingStartCheckGuide).toBe(true);
    expect(chainAfterUpload.showFirstResultGuide).toBe(false);
  });

  it('업로드 전에는 pre-upload만 대상이다', () => {
    const chain = getWorkGuideChainState(
      'u1',
      { ...baseCtx, hasPdf: false, pageTextsReady: false },
      keyFor,
      null,
      { pinAll: false },
    );
    expect(chain.showPreUploadGuide).toBe(true);
  });

  it('회원은 결과 팝업 확인 전에 저장 안내를 숨긴다', () => {
    endGuestBrowse();
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LOANWORD_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      [keyFor(WORK_GUIDE_KEYS.SPELLING_START_CHECK)]: true,
      [keyFor(WORK_GUIDE_KEYS.FIRST_RESULT)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND)]: true,
      [keyFor(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO)]: true,
    };
    const locked = getWorkGuideChainState(
      'u1',
      {
        ...baseCtx,
        spellingCheckDone: true,
        consistencyCheckDone: true,
        consistencyExportGuideReady: false,
        workTab: 'consistency',
      },
      keyFor,
      dismissedMap,
      { pinAll: false, guestBrowseActive: false },
    );
    expect(locked.showRuleSetSaveGuide).toBe(false);
    expect(locked.workGuideOpen).toBe(false);

    const unlocked = getWorkGuideChainState(
      'u1',
      {
        ...baseCtx,
        spellingCheckDone: true,
        consistencyCheckDone: true,
        consistencyExportGuideReady: true,
        workTab: 'consistency',
      },
      keyFor,
      dismissedMap,
      { pinAll: false, guestBrowseActive: false },
    );
    expect(unlocked.showRuleSetSaveGuide).toBe(true);
    expect(unlocked.workGuideOpen).toBe(true);
  });

  it('본·보 안내 후 표기 통일 기준 검수 말풍선은 없다', () => {
    endGuestBrowse();
    const dismissedMap = {
      [keyFor(WORK_GUIDE_KEYS.LOANWORD_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.LEFT_CRITERIA)]: true,
      [keyFor(WORK_GUIDE_KEYS.SPELLING_START_CHECK)]: true,
      [keyFor(WORK_GUIDE_KEYS.FIRST_RESULT)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_INTRO)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_UNIFY_PIN)]: true,
      [keyFor(WORK_GUIDE_KEYS.CONSISTENCY_LITERAL_FIND)]: true,
      [keyFor(WORK_GUIDE_KEYS.AUXILIARY_VERB_INTRO)]: true,
    };
    const chain = getWorkGuideChainState(
      'u1',
      {
        ...baseCtx,
        spellingCheckDone: true,
        consistencyCheckDone: false,
        workTab: 'consistency',
      },
      keyFor,
      dismissedMap,
      { pinAll: false, guestBrowseActive: false },
    );
    expect(chain.showConsistencyStartCheckGuide).toBe(false);
    expect(chain.showRuleSetSaveGuide).toBe(false);
    expect(chain.workGuideOpen).toBe(false);
  });
});
