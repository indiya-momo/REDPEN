import { createElement } from 'react';
import AllCheckCompleteContent from '../components/AllCheckCompleteContent.jsx';
import { showAppAlert } from './appDialog.js';
import {
  finishGuestBrowseConsistencyResultThenUnlockExportGuide,
  finishGuestBrowseResultThenUnlockNextGuide,
} from './guestBrowsePolicy.js';
import { formatAllCheckCompleteMessage } from './resultBundleChips.js';

/**
 * 자동 검수 직후 — 결과창과 같은 전체 발견·묶음 칩 한 팝업.
 * @param {{
 *   totalFindings: number,
 *   chips: Array<{ id: string, findingsCount: number }>,
 * }} summary
 * @param {{ unlockExportGuide?: boolean }} [opts]
 */
export async function alertAllCheckAfterRun(
  summary,
  { unlockExportGuide = false } = {},
) {
  const message = formatAllCheckCompleteMessage(summary);
  await finishGuestBrowseResultThenUnlockNextGuide(async (extra = {}) => {
    await showAppAlert({
      title: '자동 검수를 진행했습니다',
      message,
      messageNode: createElement(AllCheckCompleteContent, summary),
      ...extra,
    });
  });
  if (unlockExportGuide) {
    await finishGuestBrowseConsistencyResultThenUnlockExportGuide(
      async () => {},
    );
  }
}
