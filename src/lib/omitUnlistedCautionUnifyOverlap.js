/**
 * ③ 사전에 없는 명사+명사와 ⑤ 표기 통일 세트가 같은 말(한글만)이면 ③에서 뺀다.
 * ⑤를 이번 검수에 안 넣었으면 ③을 그대로 둔다.
 */

/**
 * @param {unknown} value
 * @returns {string}
 */
export function hangulOnlyKey(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[^\uAC00-\uD7A3]/g, '');
}

/**
 * @param {object | null | undefined} group
 * @returns {boolean}
 */
export function isUnlistedCompoundCautionGroup(group) {
  if (!group) return false;
  if (group.unlistedCompoundNoun === true) return true;
  if (group.dividerGroup === 'unlisted-compound') return true;
  return String(group.cautionId ?? '').startsWith(
    'unlisted-compound-noun-caution',
  );
}

/**
 * @param {Array<{ variants?: string[] } | null | undefined> | null | undefined} clusters
 * @returns {Set<string>}
 */
export function unifyClusterHangulKeys(clusters) {
  const keys = new Set();
  for (const cluster of clusters ?? []) {
    for (const variant of cluster?.variants ?? []) {
      const key = hangulOnlyKey(variant);
      if (key) keys.add(key);
    }
  }
  return keys;
}

/**
 * @param {object | null | undefined} group
 * @param {Set<string>} unifyKeys
 * @returns {boolean}
 */
function unlistedGroupOverlapsUnify(group, unifyKeys) {
  const stems = [
    ...(Array.isArray(group?.cautionStems) ? group.cautionStems : []),
    group?.find,
    group?.pairReplace,
    group?.replace,
    group?.label,
  ];
  return stems.some((stem) => {
    const key = hangulOnlyKey(stem);
    return Boolean(key) && unifyKeys.has(key);
  });
}

/**
 * @template {object} T
 * @param {T[] | null | undefined} groups
 * @param {Array<{ variants?: string[] }> | null | undefined} clusters
 * @param {{ unifyRan?: boolean }} [opts]
 * @returns {T[]}
 */
export function omitUnlistedCautionGroupsOverlappingUnify(
  groups,
  clusters,
  opts = {},
) {
  const list = Array.isArray(groups) ? groups : [];
  if (!opts.unifyRan) return list;
  const unifyKeys = unifyClusterHangulKeys(clusters);
  if (unifyKeys.size === 0) return list;
  return list.filter((group) => {
    if (!isUnlistedCompoundCautionGroup(group)) return true;
    return !unlistedGroupOverlapsUnify(group, unifyKeys);
  });
}
