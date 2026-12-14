import { afterEach, describe, expect, it } from 'vitest';
import { KIWI_ANALYZE_PATH } from './serverContract.js';
import { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';

describe('resolveKiwiAnalyzeEndpoint', () => {
  const prevEndpoint = import.meta.env.VITE_KIWI_ANALYZE_ENDPOINT;
  const prevDev = import.meta.env.DEV;

  afterEach(() => {
    import.meta.env.VITE_KIWI_ANALYZE_ENDPOINT = prevEndpoint;
    import.meta.env.DEV = prevDev;
  });

  it('명시 인자가 있으면 그걸 쓴다', () => {
    expect(resolveKiwiAnalyzeEndpoint(' https://host/kiwi ')).toBe(
      'https://host/kiwi',
    );
  });

  it('배포(DEV 아님)에서도 기본이 /api/kiwi/analyze 이다', () => {
    import.meta.env.DEV = false;
    import.meta.env.VITE_KIWI_ANALYZE_ENDPOINT = '';
    expect(resolveKiwiAnalyzeEndpoint()).toBe(KIWI_ANALYZE_PATH);
  });

  it('VITE_KIWI_ANALYZE_ENDPOINT가 있으면 그걸 쓴다', () => {
    import.meta.env.DEV = false;
    import.meta.env.VITE_KIWI_ANALYZE_ENDPOINT = '/custom/kiwi';
    expect(resolveKiwiAnalyzeEndpoint()).toBe('/custom/kiwi');
  });
});
