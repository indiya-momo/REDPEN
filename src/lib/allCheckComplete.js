import { createElement } from 'react';
import AllCheckCompleteContent from '../components/AllCheckCompleteContent.jsx';
import { showAppAlert } from './appDialog.js';
import {
  finishGuestBrowseConsistencyResultThenUnlockExportGuide,
  finishGuestBrowseResultThenUnlockNextGuide,
} from './guestBrowsePolicy.js';
import { formatAllCheckCompleteMessage } from './resultBundleChips.js';

export const AUXILIARY_SKIPPED_COMPLETE_MESSAGE =
  '④ 본용언·보조용언은 검수 중 오류가 나서 건너뛰었습니다. ④만 다시 검수해 주세요.';

/**
 * 자동 검수 직후 — 결과창과 같은 전체 발견·묶음 칩 한 팝업.
 * @param {{
 *   totalFindings: number,
 *   chips: Array<{ id: string, findingsCount: number }>,
 * }} summary
 * @param {{ unlockExportGuide?: boolean, auxiliarySkipped?: boolean }} [opts]
 */
export async function alertAllCheckAfterRun(
  summary,
  { unlockExportGuide = false, auxiliarySkipped = false } = {},
) {
  const extraMessage = auxiliarySkipped
    ? AUXILIARY_SKIPPED_COMPLETE_MESSAGE
    : '';
  const base = formatAllCheckCompleteMessage(summary);
  const message = extraMessage ? `${base}\n\n${extraMessage}` : base;
  await finishGuestBrowseResultThenUnlockNextGuide(async (extra = {}) => {
    await showAppAlert({
      title: '자동 검수를 진행했습니다',
      message,
      messageNode: createElement(AllCheckCompleteContent, {
        ...summary,
        extraMessage: extraMessage || undefined,
      }),
      ...extra,
    });
  });
  if (unlockExportGuide) {
    await finishGuestBrowseConsistencyResultThenUnlockExportGuide(
      async () => {},
    );
  }
}
