import { describe, expect, it } from 'vitest';
import { isKornormsPathAllowed } from './kornormsAllowedPaths.js';

describe('isKornormsPathAllowed', () => {
  it('용례 목록만 허용한다', () => {
    expect(isKornormsPathAllowed('exampleReqList.do')).toBe(true);
    expect(isKornormsPathAllowed('/exampleReqList.do')).toBe(true);
  });

  it('다른 경로는 막는다', () => {
    expect(isKornormsPathAllowed('admin.do')).toBe(false);
    expect(isKornormsPathAllowed('../exampleReqList.do')).toBe(false);
  });
});
