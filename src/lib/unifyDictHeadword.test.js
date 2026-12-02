import { describe, expect, it } from 'vitest';
import { isUnifyDictGluedForm } from './unifyDictHeadword.js';

describe('isUnifyDictGluedForm', () => {
  it('붙여 쓴 표기만 사전 밑줄 대상이다', () => {
    expect(isUnifyDictGluedForm('한겨레신문')).toBe(true);
    expect(isUnifyDictGluedForm('한겨레 신문')).toBe(false);
    expect(isUnifyDictGluedForm('경제 신문')).toBe(false);
    expect(isUnifyDictGluedForm('')).toBe(false);
  });
});
