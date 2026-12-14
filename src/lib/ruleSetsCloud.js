import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { firebaseApp, isFirebaseAuthConfigured } from './firebaseAuth.js';
import { omitUndefinedDeep } from './sharePackage.js';
import { compactRuleSetForStorage } from './ruleSetNormalize.js';

const COLLECTION = 'userCriteria';

/** @returns {boolean} */
export function isRuleSetsCloudEnabled() {
  return isFirebaseAuthConfigured && Boolean(firebaseApp);
}

/**
 * @param {string | null | undefined} activeSetId
 * @param {{ id: string }[]} sets
 * @returns {string | null}
 */
export function resolveCloudActiveSetId(activeSetId, sets) {
  const id = String(activeSetId ?? '').trim();
  if (id && sets.some((s) => s.id === id)) return id;
  return sets[0]?.id ?? null;
}

function idInSets(id, sets) {
  const value = String(id ?? '').trim();
  if (!value) return null;
  return sets.some((set) => set.id === value) ? value : null;
}

/**
 * hydrate 후 활성 세트 — 고른 id를 유지한다.
 * 저장 프로젝트를 자동으로 열지 않는다(로그인 초안·불러오기 선택을 덮지 않음).
 * @param {import('./ruleSetsStorage.js').RuleSet[]} sets
 * @param {string | null | undefined} localActiveId
 * @param {string | null | undefined} cloudActiveId
 * @returns {string | null}
 */
export function resolveHydratedActiveSetId(sets, localActiveId, cloudActiveId) {
  if (!sets.length) return null;

  const localId = idInSets(localActiveId, sets);
  if (localId) return localId;

  const cloudId = idInSets(cloudActiveId, sets);
  if (cloudId) return cloudId;

  const draft = sets.find(
    (set) => !set.savedAt && !(String(set.name ?? '').trim()),
  );
  if (draft) return draft.id;

  return sets[0]?.id ?? null;
}

/**
 * 로그인 직후 작업창 — 이름 없는 초안을 기본 설정으로 활성화한다.
 * 저장 프로젝트는 목록에 남기고, 불러오기 전에는 열지 않는다.
 * @param {import('./ruleSetsStorage.js').RuleSet[]} sets
 * @param {() => import('./ruleSetsStorage.js').RuleSet} createDefault
 * @returns {{ sets: import('./ruleSetsStorage.js').RuleSet[], activeId: string }}
 */
export function openFreshDefaultWorkspace(sets, createDefault) {
  const list = [...(sets ?? [])];
  const fresh = createDefault();
  const draftIndex = list.findIndex(
    (set) => !set.savedAt && !(String(set.name ?? '').trim()),
  );
  if (draftIndex >= 0) {
    const id = list[draftIndex].id;
    list[draftIndex] = { ...fresh, id };
    return { sets: list, activeId: id };
  }
  list.push(fresh);
  return { sets: list, activeId: fresh.id };
}

/**
 * @param {string} uid
 */
function criteriaDocRef(uid) {
  return doc(getFirestore(firebaseApp), COLLECTION, uid.trim());
}

/**
 * @param {string} uid
 * @returns {Promise<{
 *   ruleSets: import('./ruleSetsStorage.js').RuleSet[],
 *   activeSetId: string | null,
 * } | null>}
 */
export async function loadRuleSetsCloud(uid) {
  const id = String(uid ?? '').trim();
  if (!isRuleSetsCloudEnabled() || !id) return null;

  const snap = await getDoc(criteriaDocRef(id));
  if (!snap.exists()) return null;

  const data = snap.data();
  if (!Array.isArray(data.ruleSets) || !data.ruleSets.length) return null;

  return {
    ruleSets: data.ruleSets.map((set) => ({ ...(set ?? {}) })),
    activeSetId:
      typeof data.activeSetId === 'string' ? data.activeSetId.trim() : null,
    deletedIds: Array.isArray(data.deletedIds)
      ? data.deletedIds
          .filter((row) => row && typeof row.id === 'string' && row.id.trim())
          .map((row) => ({
            id: row.id.trim(),
            deletedAt:
              typeof row.deletedAt === 'string' ? row.deletedAt : '',
          }))
      : [],
  };
}

/**
 * @param {string} uid
 * @param {import('./ruleSetsStorage.js').RuleSet[]} ruleSets
 * @param {string | null | undefined} activeSetId
 * @param {{ id: string, deletedAt: string }[]} [deletedIds]
 *   전달하면 삭제 기록(툼스톤)도 갱신한다. 생략하면 기존 값을 그대로 둔다(merge).
 */
export async function saveRuleSetsCloud(uid, ruleSets, activeSetId, deletedIds) {
  const id = String(uid ?? '').trim();
  if (!isRuleSetsCloudEnabled() || !id) return false;

  const payload = {
    ruleSets: omitUndefinedDeep(
      (ruleSets ?? []).map((set) => compactRuleSetForStorage(set)),
    ),
    activeSetId: activeSetId ?? null,
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(deletedIds)) {
    payload.deletedIds = deletedIds;
  }

  await setDoc(criteriaDocRef(id), payload, { merge: true });
  return true;
}
