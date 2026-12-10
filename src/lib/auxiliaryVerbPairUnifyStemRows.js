/**
 * ④ 세트 카드 아래 — 본용언(어간) 이형태 트리 줄.
 * 통일 묶음 데이터는 그대로 두고, 화면용 행만 만든다.
 */

import {
  auxiliaryLemmaFromGroup,
  formatAuxVerbPairCell,
} from './auxiliaryMorphFilter.js';
import {
  AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE,
  AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
  auxVerbPairUnifiesToSpace,
} from './auxiliaryVerbPairUnify.js';
import { isAuxiliaryGluedDictSolidInstance } from './auxiliaryDictSolid.js';

/** 뱃지 — 방향 글자 없음 */
export const AUX_VERB_PAIR_STEM_MIXED_BADGE = '섞임';

/**
 * @param {{ patternKind?: string, label?: string, auxPairUnifyDirection?: string, instances?: object[] } | null | undefined} group
 */
export function isAuxVerbPairUnifyGroup(group) {
  return group?.patternKind === AUX_VERB_PAIR_UNIFY_PATTERN_KIND;
}

/**
 * 세트 카드 보조용언 → 「 + 가다」 접미.
 * @param {{ bonBojoItemId?: string, label?: string, groupDisplayLabel?: string } | null | undefined} setGroup
 */
export function auxPairSuffixForSetGroup(setGroup) {
  const stem = auxiliaryLemmaFromGroup(setGroup);
  if (!stem) return '';
  const lemma = /다$/u.test(stem) ? stem : `${stem}다`;
  return ` + ${lemma}`;
}

/**
 * @param {{ label?: string } | null | undefined} setGroup
 * @param {readonly { label?: string, patternKind?: string }[] | null | undefined} unifyGroups
 */
export function unifyGroupsForSetGroup(setGroup, unifyGroups) {
  const suffix = auxPairSuffixForSetGroup(setGroup);
  if (!suffix) return [];
  return (unifyGroups ?? []).filter(
    (g) =>
      isAuxVerbPairUnifyGroup(g) &&
      String(g.label ?? '').trim().endsWith(suffix),
  );
}

/** @param {string} text */
function isGluedSurface(text) {
  return !/\s/.test(String(text ?? '').trim());
}

/** 쪽:위치:원문 — 통일 묶음·트리 건 중복 키 */
export function auxVerbPairUnifyInstanceKey(inst) {
  const page = Number(inst?.pageNum) || 0;
  const index = Number(inst?.index) || 0;
  const text = String(inst?.matchedText ?? '').trim();
  return `${page}:${index}:${text}`;
}

/**
 * 같은 label 통일 묶음을 하나로 합치고, 건은 쪽:위치:원문으로 중복 제거.
 * @param {readonly object[] | null | undefined} groups
 */
export function mergeUnifyGroupsByLabel(groups) {
  /** @type {Map<string, object>} */
  const byLabel = new Map();
  for (const group of groups ?? []) {
    const label = String(group?.label ?? '').trim();
    if (!label) continue;
    const existing = byLabel.get(label);
    if (!existing) {
      byLabel.set(label, {
        ...group,
        instances: [...(group.instances ?? [])],
      });
      continue;
    }
    const seen = new Set(
      (existing.instances ?? []).map((inst) => auxVerbPairUnifyInstanceKey(inst)),
    );
    for (const inst of group.instances ?? []) {
      const key = auxVerbPairUnifyInstanceKey(inst);
      if (seen.has(key)) continue;
      seen.add(key);
      existing.instances.push(inst);
    }
  }
  return [...byLabel.values()];
}

/**
 * 세트 안 확인된 본용언 원형 집합.
 * @param {{ instances?: object[], auxSplitLongCompound?: boolean } | null | undefined} setGroup
 */
export function confirmedMainLemmasInSetGroup(setGroup) {
  /** @type {Set<string>} */
  const mains = new Set();
  if (setGroup?.auxSplitLongCompound) return mains;
  for (const inst of setGroup?.instances ?? []) {
    const cell = formatAuxVerbPairCell(inst);
    if (!cell) continue;
    const main = cell.split(' + ')[0]?.trim();
    if (main) mains.add(main);
  }
  return mains;
}

/**
 * @typedef {{
 *   mark: '띄움' | '붙임',
 *   fix: boolean,
 *   instances: object[],
 * }} AuxVerbPairUnifyStemMarkRow
 *
 * @typedef {{
 *   label: string,
 *   badge: string,
 *   unifyToSpace: boolean,
 *   rows: AuxVerbPairUnifyStemMarkRow[],
 *   unifyGroup: object,
 * }} AuxVerbPairUnifyStemRow
 *
 * @typedef {{
 *   stems: AuxVerbPairUnifyStemRow[],
 *   collapsedStemCount: number,
 * }} AuxVerbPairUnifyStemTree
 */

/**
 * 한 세트 카드용 어간 트리.
 * 합성어 인스턴스는 붙임 줄로 합친다. 고칠 쪽(fix)은 방향에 따라 노란 칩.
 * @param {{
 *   setGroup: { instances?: object[], auxSplitLongCompound?: boolean, bonBojoItemId?: string } | null | undefined,
 *   unifyGroups?: readonly object[] | null,
 * }} args
 * @returns {AuxVerbPairUnifyStemTree}
 */
export function buildAuxVerbPairUnifyStemRows({ setGroup, unifyGroups }) {
  if (setGroup?.auxSplitLongCompound) {
    return { stems: [], collapsedStemCount: 0 };
  }
  const matched = mergeUnifyGroupsByLabel(
    unifyGroupsForSetGroup(setGroup, unifyGroups),
  );
  /** @type {AuxVerbPairUnifyStemRow[]} */
  const stems = [];
  /** @type {Set<string>} */
  const mixedMains = new Set();

  for (const unifyGroup of matched) {
    const label = String(unifyGroup.label ?? '').trim();
    if (!label) continue;
    const main = label.split(' + ')[0]?.trim() ?? '';
    if (main) mixedMains.add(main);
    const unifyToSpace =
      unifyGroup.auxPairUnifyDirection === AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE ||
      auxVerbPairUnifiesToSpace(label);

    /** @type {object[]} */
    const spaced = [];
    /** @type {object[]} */
    const glued = [];
    /** @type {Set<string>} */
    const seen = new Set();
    for (const inst of unifyGroup.instances ?? []) {
      const text = String(inst?.matchedText ?? '').trim();
      if (!text) continue;
      const key = auxVerbPairUnifyInstanceKey(inst);
      if (seen.has(key)) continue;
      seen.add(key);
      // 합성(등재 붙임)도 붙임 쪽으로 셈 — auxDictSolid만(띄움→붙임 제안은 띄움)
      if (isGluedSurface(text) || isAuxiliaryGluedDictSolidInstance(inst)) {
        glued.push(inst);
      } else {
        spaced.push(inst);
      }
    }

    /** @type {AuxVerbPairUnifyStemMarkRow[]} */
    const rows = [];
    if (spaced.length) {
      rows.push({
        mark: '띄움',
        fix: !unifyToSpace,
        instances: spaced,
      });
    }
    if (glued.length) {
      rows.push({
        mark: '붙임',
        fix: unifyToSpace,
        instances: glued,
      });
    }
    if (!rows.length) continue;
    stems.push({
      label,
      badge: AUX_VERB_PAIR_STEM_MIXED_BADGE,
      unifyToSpace,
      rows,
      unifyGroup,
    });
  }

  stems.sort((a, b) => a.label.localeCompare(b.label, 'ko'));

  const allMains = confirmedMainLemmasInSetGroup(setGroup);
  let collapsedStemCount = 0;
  for (const main of allMains) {
    if (!mixedMains.has(main)) collapsedStemCount += 1;
  }

  return { stems, collapsedStemCount };
}
