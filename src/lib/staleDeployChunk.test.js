import { describe, expect, it, vi } from 'vitest';
import {
  STALE_DEPLOY_REFRESH_MESSAGE,
  isStaleChunkImportError,
  tryLoadDeployChunk,
} from './staleDeployChunk.js';

describe('배포 후 옛 청크', () => {
  it('안내 문구는 PDF와 같다', () => {
    expect(STALE_DEPLOY_REFRESH_MESSAGE).toBe(
      '새 버전이 배포되었습니다. 새로 고침(F5) 후 다시 시도해 주세요.',
    );
  });

  it('exceljs import 실패면 ok:false이고 차감 함수를 부르지 않는다', async () => {
    const deductQuota = vi.fn();
    const loaded = await tryLoadDeployChunk(() =>
      Promise.reject(
        new Error(
          'Failed to fetch dynamically imported module: https://indiya.vercel.app/assets/exceljs.min-TvKVkYRP.js',
        ),
      ),
    );
    if (loaded.ok) {
      deductQuota();
    }
    expect(loaded).toEqual({ ok: false });
    expect(deductQuota).not.toHaveBeenCalled();
  });

  it('import 성공이면 값을 넘긴다', async () => {
    const loaded = await tryLoadDeployChunk(async () => ({ default: { ok: 1 } }));
    expect(loaded).toEqual({ ok: true, value: { default: { ok: 1 } } });
  });

  it('동적 import 실패 메시지를 옛 청크로 본다', () => {
    expect(
      isStaleChunkImportError(
        new Error(
          'Failed to fetch dynamically imported module: exceljs.min-TvKVkYRP.js',
        ),
      ),
    ).toBe(true);
    expect(isStaleChunkImportError(new Error('workbook write failed'))).toBe(
      false,
    );
  });
});
