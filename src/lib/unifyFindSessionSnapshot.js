/**
 * 표기 통일(⑤) 찾기 결과 — 작업 세션 저장·복원용 스냅샷.
 * 패널 React state만 있으면 F5·탭 폐기 후 건수 배지만 남고 목록이 비므로,
 * findListGroups·선택·숨김까지 같이 둔다.
 */

/**
 * @typedef {import('./unifyCandidateDiscover.js').UnifySpacingCluster} UnifySpacingCluster
 * @typedef {import('./unifyCandidateGrouping.js').ClusterGroup} ClusterGroup
 */

/**
 * @typedef {{
 *   searched: true,
 *   findListGroups: ClusterGroup[],
 *   clusters: UnifySpacingCluster[],
 *   hiddenPdfKeys: string[],
 *   registeredVariants: [string, string][],
 *   preSelected: [string, string][],
 *   itemCount: number,
 *   findings: number,
 * }} UnifyFindSessionSnapshot
 */

/**
 * @param {unknown} value
 * @returns {value is UnifyFindSessionSnapshot}
 */
export function isUnifyFindSessionSnapshot(value) {
  if (!value || typeof value !== 'object') return false;
  const v = /** @type {Record<string, unknown>} */ (value);
  return (
    v.searched === true &&
    Array.isArray(v.findListGroups) &&
    Array.isArray(v.clusters)
  );
}

/**
 * @param {{
 *   findListGroups: ClusterGroup[] | null | undefined,
 *   clusters: UnifySpacingCluster[] | null | undefined,
 *   hiddenPdfKeys: Set<string> | Iterable<string> | null | undefined,
 *   registeredVariants: Map<string, string> | null | undefined,
 *   preSelected: Map<string, string> | null | undefined,
 *   itemCount: number,
 *   findings: number,
 * }} parts
 * @returns {UnifyFindSessionSnapshot | null}
 */
export function buildUnifyFindSessionSnapshot(parts) {
  const groups = parts.findListGroups;
  const clusters = parts.clusters;
  if (!Array.isArray(groups) || !Array.isArray(clusters)) return null;
  if (groups.length === 0 && clusters.length === 0) return null;
  return {
    searched: true,
    findListGroups: groups,
    clusters,
    hiddenPdfKeys: [...(parts.hiddenPdfKeys ?? [])],
    registeredVariants: [...(parts.registeredVariants ?? new Map())],
    preSelected: [...(parts.preSelected ?? new Map())],
    itemCount: Number(parts.itemCount) || 0,
    findings: Number(parts.findings) || 0,
  };
}

/**
 * IndexedDB 용량 한도 — 맞춤법 trim(800k)보다 여유 (쪽 칩 occurrence 포함).
 * @param {UnifyFindSessionSnapshot | null | undefined} snap
 * @returns {UnifyFindSessionSnapshot | null}
 */
export function trimUnifyFindSessionSnapshot(snap) {
  if (!isUnifyFindSessionSnapshot(snap)) return null;
  try {
    const json = JSON.stringify(snap);
    if (json.length < 2_500_000) return snap;
    return null;
  } catch {
    return null;
  }
}

/**
 * @param {unknown} raw
 * @returns {UnifyFindSessionSnapshot | null}
 */
export function normalizeUnifyFindSessionSnapshot(raw) {
  if (!isUnifyFindSessionSnapshot(raw)) return null;
  return {
    searched: true,
    findListGroups: raw.findListGroups,
    clusters: raw.clusters,
    hiddenPdfKeys: Array.isArray(raw.hiddenPdfKeys)
      ? raw.hiddenPdfKeys.map(String)
      : [],
    registeredVariants: Array.isArray(raw.registeredVariants)
      ? raw.registeredVariants
          .filter((e) => Array.isArray(e) && e.length >= 2)
          .map((e) => [String(e[0]), String(e[1])])
      : [],
    preSelected: Array.isArray(raw.preSelected)
      ? raw.preSelected
          .filter((e) => Array.isArray(e) && e.length >= 2)
          .map((e) => [String(e[0]), String(e[1])])
      : [],
    itemCount: Number(raw.itemCount) || 0,
    findings: Number(raw.findings) || 0,
  };
}
