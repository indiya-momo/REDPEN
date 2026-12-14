import { describe, expect, it } from 'vitest';
import { shouldSkipBrowserKiwi } from './loadBrowser.js';

describe('shouldSkipBrowserKiwi', () => {
  it('휴대폰·데이터 절약이면 건너뛰고 PC는 받는다', () => {
    expect(shouldSkipBrowserKiwi({ userAgentData: { mobile: true } })).toBe(
      true,
    );
    expect(
      shouldSkipBrowserKiwi({
        userAgent:
          'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Mobile Safari/537.36',
      }),
    ).toBe(true);
    expect(
      shouldSkipBrowserKiwi({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      }),
    ).toBe(true);
    expect(
      shouldSkipBrowserKiwi({
        userAgent:
          'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      }),
    ).toBe(true);
    expect(
      shouldSkipBrowserKiwi({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0',
        connection: { saveData: true },
      }),
    ).toBe(true);
    expect(
      shouldSkipBrowserKiwi({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0',
      }),
    ).toBe(false);
  });
});
