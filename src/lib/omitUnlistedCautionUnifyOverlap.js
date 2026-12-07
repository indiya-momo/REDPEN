/**
 * ③ 편집자 검토에서 빼는 말.
 * - 미등재 복합명사 「띄움, 붙임」 이분 카드는 이형태라 ⑤를 돌렸으면 ③에서 빼고 ⑤에만 둔다.
 * - 그 밖 편집자 검토는 ⑤ 세트와 한글만 같을 때만 뺀다.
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
 * @param {object | null | undefined} group
 * @returns {boolean}
 */
export function isEditorReviewGroup(group) {
  if (!group) return false;
  if (group.category === 'caution') return true;
  return isUnlistedCompoundCautionGroup(group);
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
 * @returns {Set<string>}
 */
function cautionHangulKeys(group) {
  const raw = [
    ...(Array.isArray(group?.cautionStems) ? group.cautionStems : []),
    ...(Array.isArray(group?.stems) ? group.stems : []),
    group?.find,
    group?.pairFind,
    group?.pairReplace,
    group?.replace,
    ...String(group?.label ?? '').split(/[,/]/),
    ...(group?.instances ?? []).flatMap((inst) => [
      inst?.matchedText,
      inst?.find,
    ]),
  ];
  const keys = new Set();
  for (const value of raw) {
    const key = hangulOnlyKey(value);
    if (key) keys.add(key);
  }
  return keys;
}

/**
 * @param {object | null | undefined} group
 * @param {Set<string>} unifyKeys
 * @returns {boolean}
 */
function cautionGroupOverlapsUnify(group, unifyKeys) {
  for (const key of cautionHangulKeys(group)) {
    if (unifyKeys.has(key)) return true;
  }
  return false;
}

/**
 * @template {object} T
 * @param {T[] | null | undefined} groups
 * @param {Array<{ variants?: string[] }> | null | undefined} clusters
 * @param {{ unifyRan?: boolean }} [opts]
 * @returns {T[]}
 */
export function omitCautionGroupsOverlappingUnify(
  groups,
  clusters,
  opts = {},
) {
  const list = Array.isArray(groups) ? groups : [];
  if (!opts.unifyRan) return list;
  const unifyKeys = unifyClusterHangulKeys(clusters);
  return list.filter((group) => {
    if (!isEditorReviewGroup(group)) return true;
    if (isUnlistedCompoundCautionGroup(group)) return false;
    if (unifyKeys.size === 0) return true;
    return !cautionGroupOverlapsUnify(group, unifyKeys);
  });
}

/** @deprecated 이름만 옛것. omitCautionGroupsOverlappingUnify와 같다. */
export const omitUnlistedCautionGroupsOverlappingUnify =
  omitCautionGroupsOverlappingUnify;
