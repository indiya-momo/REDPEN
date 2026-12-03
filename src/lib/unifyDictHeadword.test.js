import { afterEach, describe, expect, it } from 'vitest';
import { clearStdictPosIndexCache, setStdictPosIndexForTests } from './stdictPosIndex.js';
import { isUnifyDictGluedForm, isUnifyDictHeadword } from './unifyDictHeadword.js';

afterEach(() => {
  clearStdictPosIndexCache();
});

describe('isUnifyDictGluedForm', () => {
  it('붙여 쓴 표기만 사전 밑줄 대상이다', () => {
    expect(isUnifyDictGluedForm('한겨레신문')).toBe(true);
    expect(isUnifyDictGluedForm('한겨레 신문')).toBe(false);
    expect(isUnifyDictGluedForm('경제 신문')).toBe(false);
    expect(isUnifyDictGluedForm('')).toBe(false);
  });
});

describe('isUnifyDictHeadword', () => {
  it('품사 색인 명사 또는 ^ 연결 표제어를 등재로 본다', () => {
    setStdictPosIndexForTests({
      index: {
        해외여행: [{ word: '해외-여행', pos: '명사' }],
        관광산업: [{ word: '관광^산업', pos: '품사 없음' }],
        한겨레신문: [],
      },
    });
    expect(isUnifyDictHeadword('해외여행')).toBe(true);
    expect(isUnifyDictHeadword('관광산업')).toBe(true);
    expect(isUnifyDictHeadword('해외 여행')).toBe(false);
    expect(isUnifyDictHeadword('관광 산업')).toBe(false);
    expect(isUnifyDictHeadword('한겨레신문')).toBe(false);
  });

  it('숫자 표기는 단위 명사로 줄여 보지 않는다', () => {
    setStdictPosIndexForTests({
      index: {
        명: [{ word: '명01', pos: '명사' }],
        개: [{ word: '개01', pos: '명사' }],
        해외여행: [{ word: '해외-여행', pos: '명사' }],
      },
    });
    expect(isUnifyDictHeadword('1명')).toBe(false);
    expect(isUnifyDictHeadword('2개')).toBe(false);
    expect(isUnifyDictHeadword('3개')).toBe(false);
    expect(isUnifyDictHeadword('해외여행')).toBe(true);
  });

  it('한명은 등재여도 밑줄 예외다', () => {
    setStdictPosIndexForTests({
      index: {
        한명: [{ word: '한명', pos: '명사' }],
        해외여행: [{ word: '해외-여행', pos: '명사' }],
      },
    });
    expect(isUnifyDictHeadword('한명')).toBe(false);
    expect(isUnifyDictHeadword('해외여행')).toBe(true);
  });
});
