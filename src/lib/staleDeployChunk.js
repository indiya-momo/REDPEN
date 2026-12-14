/** 배포 후 옛 탭에서 해시된 청크가 사라졌을 때 안내 */
export const STALE_DEPLOY_REFRESH_MESSAGE =
  '새 버전이 배포되었습니다. 새로 고침(F5) 후 다시 시도해 주세요.';

/**
 * 동적 import가 배포 교체로 실패하면 호출부가 한도 차감 전에 멈춘다.
 * @template T
 * @param {() => Promise<T>} load
 * @returns {Promise<{ ok: true, value: T } | { ok: false }>}
 */
export async function tryLoadDeployChunk(load) {
  try {
    return { ok: true, value: await load() };
  } catch {
    return { ok: false };
  }
}

/**
 * `Failed to fetch dynamically imported module` 등 옛 청크 주소 실패.
 * @param {unknown} err
 */
export function isStaleChunkImportError(err) {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(
    msg,
  );
}
