import { isAuxiliaryResultGroup } from './auxiliaryVerbPairUnify.js';

/** 이번 검수에서 이미 화면에 올린 본보조. 나중 빈 결과로 0이 되지 않게 둔다. */
let shownAuxiliaryGroups = null;

/**
 * @param {readonly { instances?: readonly unknown[] }[] | null | undefined} groups
 */
function countInstances(groups) {
  let n = 0;
  for (const group of groups ?? []) {
    n += group?.instances?.length ?? 0;
  }
  return n;
}

/**
 * @param {readonly object[] | null | undefined} groups
 */
function cloneGroups(groups) {
  return (groups ?? []).map((group) => ({
    ...group,
    instances: [...(group.instances ?? [])],
  }));
}

export function clearShownAuxiliaryGroups() {
  shownAuxiliaryGroups = null;
}

/**
 * 본보조만 갈아끼운다.
 * 이미 건수가 보였는데 들어오는 본보조가 0이면, 보였던 묶음을 유지한다.
 * @param {readonly object[] | null | undefined} prev
 * @param {readonly object[] | null | undefined} incoming
 * @param {boolean} [keepShownIfEmpty]
 */
export function mergeKeptAuxiliaryGroups(prev, incoming, keepShownIfEmpty = false) {
  const incomingAux = (incoming ?? []).filter((group) =>
    isAuxiliaryResultGroup(group),
  );
  const rest = (prev ?? []).filter((group) => !isAuxiliaryResultGroup(group));
  if (countInstances(incomingAux) > 0) {
    shownAuxiliaryGroups = cloneGroups(incomingAux);
    return [...rest, ...incomingAux];
  }
  if (keepShownIfEmpty && countInstances(shownAuxiliaryGroups) > 0) {
    return [...rest, ...cloneGroups(shownAuxiliaryGroups)];
  }
  return [...rest, ...incomingAux];
}
