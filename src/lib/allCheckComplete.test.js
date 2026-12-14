import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUXILIARY_SKIPPED_COMPLETE_MESSAGE,
  alertAllCheckAfterRun,
} from './allCheckComplete.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.stubGlobal('alert', vi.fn());
});

describe('alertAllCheckAfterRun', () => {
  it('제목은 자동 검수를 진행했습니다이고 본문은 결과창 칩과 같다', async () => {
    const alertMock = vi.fn();
    vi.stubGlobal('alert', alertMock);

    await alertAllCheckAfterRun({
      totalFindings: 8,
      chips: [
        { id: 'builtin', findingsCount: 5 },
        { id: 'loanword', findingsCount: 3 },
        { id: 'unifyFind', findingsCount: 1 },
      ],
    });

    expect(alertMock).toHaveBeenCalledWith(
      '자동 검수를 진행했습니다\n\n전체 발견 8\n맞춤법 5, 외래어 3, 표기 통일 1',
    );
  });

  it('④를 돌리다 예외면 건너뜀 문장을 붙인다', async () => {
    const alertMock = vi.fn();
    vi.stubGlobal('alert', alertMock);

    await alertAllCheckAfterRun(
      {
        totalFindings: 8,
        chips: [
          { id: 'builtin', findingsCount: 5 },
          { id: 'loanword', findingsCount: 3 },
        ],
      },
      { auxiliarySkipped: true },
    );

    expect(alertMock).toHaveBeenCalledWith(
      `자동 검수를 진행했습니다\n\n전체 발견 8\n맞춤법 5, 외래어 3\n\n${AUXILIARY_SKIPPED_COMPLETE_MESSAGE}`,
    );
  });
});
