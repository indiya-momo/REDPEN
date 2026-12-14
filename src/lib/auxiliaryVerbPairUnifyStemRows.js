/**
 * ④ 세트 카드 아래 — 본용언(어간) 이형태 트리 줄.
 * 엑셀 ④ 「용언 + 용언」과 같이 확인된 어간을 모두 두고,
 * 섞인 어간만 「섞임」·고칠 쪽 노란 칩을 붙인다.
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
import {
  auxiliaryDictEntryLemma,
  isAuxiliaryGluedDictSolidInstance,
} from './auxiliaryDictSolid.js';
import {
  BON_BOJO_DIRECTION,
  BON_BOJO_UI_GROUP,
  bonBojoDirectionForItemId,
  bonBojoUiGroupForItemId,
} from './bonBojoRules.js';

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
      (existing.instances ?? []).map((inst) =>
        auxVerbPairUnifyInstanceKey(inst),
      ),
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
 * 세트 안 확인된 「용언 + 용언」 → 인스턴스 목록.
 * @param {{ instances?: object[], auxSplitLongCompound?: boolean } | null | undefined} setGroup
 * @returns {Map<string, object[]>}
 */
export function confirmedPairInstancesInSetGroup(setGroup) {
  /** @type {Map<string, object[]>} */
  const byPair = new Map();
  for (const inst of setGroup?.instances ?? []) {
    const label = formatAuxVerbPairCell(inst);
    if (!label) continue;
    const list = byPair.get(label);
    if (list) list.push(inst);
    else byPair.set(label, [inst]);
  }
  return byPair;
}

/**
 * 형태소 쌍이 없을 때 표면으로 트리 키를 만든다. ④ 그리드 CSS를 연다.
 * @param {{ instances?: object[] } | null | undefined} setGroup
 */
function instancesByMatchedText(setGroup) {
  /** @type {Map<string, object[]>} */
  const byText = new Map();
  for (const inst of setGroup?.instances ?? []) {
    const text = String(inst?.matchedText ?? '').trim();
    if (!text) continue;
    const list = byText.get(text);
    if (list) list.push(inst);
    else byText.set(text, [inst]);
  }
  return byText;
}

/**
 * 세트 안 확인된 본용언 원형 집합.
 * @param {{ instances?: object[], auxSplitLongCompound?: boolean } | null | undefined} setGroup
 */
export function confirmedMainLemmasInSetGroup(setGroup) {
  /** @type {Set<string>} */
  const mains = new Set();
  for (const label of confirmedPairInstancesInSetGroup(setGroup).keys()) {
    const main = label.split(' + ')[0]?.trim();
    if (main) mains.add(main);
  }
  return mains;
}

/**
 * 세트 건에 통일 묶음 대치를 쪽:위치:원문으로 덮어쓴다.
 * @param {object[]} setInstances
 * @param {object | null | undefined} unifyGroup
 */
function instancesWithUnifySuggestions(setInstances, unifyGroup) {
  /** @type {Map<string, object>} */
  const unifyByKey = new Map();
  for (const inst of unifyGroup?.instances ?? []) {
    unifyByKey.set(auxVerbPairUnifyInstanceKey(inst), inst);
  }
  /** @type {object[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const inst of setInstances) {
    const key = auxVerbPairUnifyInstanceKey(inst);
    if (seen.has(key)) continue;
    seen.add(key);
    const unifyInst = unifyByKey.get(key);
    if (!unifyInst) {
      out.push(inst);
      continue;
    }
    const suggested = String(unifyInst.suggestedText ?? '').trim();
    out.push(
      suggested && suggested !== String(inst.suggestedText ?? '').trim()
        ? { ...inst, suggestedText: suggested }
        : inst,
    );
  }
  return out;
}

/**
 * @typedef {{
 *   mark: '띄움' | '붙임' | '합성',
 *   fix: boolean,
 *   instances: object[],
 * }} AuxVerbPairUnifyStemMarkRow
 *
 * @typedef {{
 *   label: string,
 *   badge: string,
 *   unifyToSpace: boolean,
 *   rows: AuxVerbPairUnifyStemMarkRow[],
 *   unifyGroup: object | null,
 *   hasSolid: boolean,
 *   dictLemma: string,
 * }} AuxVerbPairUnifyStemRow
 *
 * @typedef {{
 *   stems: AuxVerbPairUnifyStemRow[],
 *   collapsedStemCount: number,
 * }} AuxVerbPairUnifyStemTree
 */

/**
 * 노란 칩(fix) — 띄움 필수·붙임 필수 세트만. 붙임 허용은 노란 칩 없음.
 * @param {string | undefined} itemId
 * @param {'띄움' | '붙임' | '합성'} mark
 */
export function auxVerbPairStemMarkNeedsFix(itemId, mark) {
  const direction = bonBojoDirectionForItemId(itemId);
  if (direction === BON_BOJO_DIRECTION.GLUE) return mark === '띄움';
  if (
    direction === BON_BOJO_DIRECTION.SPACE ||
    bonBojoUiGroupForItemId(itemId) === BON_BOJO_UI_GROUP.SPACE_REQUIRED
  ) {
    return mark === '붙임';
  }
  return false;
}

/**
 * 합성 인스턴스 tip에서 사전 표제어. 없으면 빈 문자열.
 * @param {readonly object[] | null | undefined} solid
 */
function dictLemmaFromSolidInstances(solid) {
  for (const inst of solid ?? []) {
    const lemma = auxiliaryDictEntryLemma(inst?.tip);
    if (lemma) return lemma;
  }
  return '';
}

/**
 * 합성어만 있는 어간이면 사전등재형, 아니면 빈 문자열.
 * @param {AuxVerbPairUnifyStemRow | null | undefined} stem
 */
export function auxVerbPairStemDictDisplayLemma(stem) {
  if (!stem?.hasSolid) return '';
  if ((stem.rows?.length ?? 0) !== 1 || stem.rows[0]?.mark !== '합성') {
    return '';
  }
  return String(stem.dictLemma ?? '').trim();
}

/**
 * 트리 줄 사전 링크 — 합성어만이면 등재형 전체, 3음절이면 본용언만.
 * @param {AuxVerbPairUnifyStemRow | null | undefined} stem
 * @param {{ longCompound?: boolean }} [opts]
 * @returns {{ word: string, rest: string } | { plain: string }}
 */
export function auxVerbPairStemLabelLinkParts(stem, opts = {}) {
  const dict = auxVerbPairStemDictDisplayLemma(stem);
  if (dict) return { word: dict, rest: '' };
  if (opts.longCompound) {
    const { main, pair } = auxPairPartsFromLabel(stem?.label ?? '');
    if (main && pair) return { word: main, rest: ` + ${pair}` };
  }
  return { plain: String(stem?.label ?? '') };
}

/**
 * 섞이지 않은 어간 한 줄 요약 — 「붙임 2」, 합성이면 「합성 3」.
 * @param {readonly AuxVerbPairUnifyStemMarkRow[] | null | undefined} rows
 */
export function formatAuxVerbPairStemMarkSummary(rows) {
  const list = rows ?? [];
  if (!list.length) return '';
  const solid = list.find((r) => r.mark === '합성');
  if (solid && list.length === 1) {
    return `합성 ${solid.instances?.length ?? 0}`;
  }
  // 한 가지 표기만 — 그 줄 요약(합성 단독이 아니면 합성보다 띄움·붙임 우선은 없음: 단일행)
  if (list.length === 1) {
    const only = list[0];
    return `${only.mark} ${only.instances?.length ?? 0}`;
  }
  // 섞임이 아닌데 여러 줄이면(이론상 없음) 합성을 우선 표기
  if (solid) return `합성 ${solid.instances?.length ?? 0}`;
  const first = list[0];
  return `${first.mark} ${first.instances?.length ?? 0}`;
}

/**
 * 「본용언 + 보조용언」라벨에서 뒤 보조·앞 본용언.
 * @param {string} label
 * @returns {{ main: string, pair: string }}
 */
function auxPairPartsFromLabel(label) {
  const raw = String(label ?? '');
  const at = raw.lastIndexOf(' + ');
  if (at < 0) return { main: raw, pair: '' };
  return {
    main: raw.slice(0, at).trim(),
    pair: raw.slice(at + 3).trim(),
  };
}

/**
 * 한 세트 카드용 어간 트리 — 엑셀 ④처럼 확인된 어간을 모두 둔다.
 * 띄움·붙임·합성을 나누고, 섞인 어간만 「섞임」. 노란 칩은 필수 방향만.
 * @param {{
 *   setGroup: { instances?: object[], auxSplitLongCompound?: boolean, bonBojoItemId?: string } | null | undefined,
 *   unifyGroups?: readonly object[] | null,
 * }} args
 * @returns {AuxVerbPairUnifyStemTree}
 */
export function buildAuxVerbPairUnifyStemRows({ setGroup, unifyGroups }) {
  let byPair = confirmedPairInstancesInSetGroup(setGroup);
  if (byPair.size === 0) {
    byPair = instancesByMatchedText(setGroup);
  }
  /** @type {Map<string, object>} */
  const unifyByLabel = new Map(
    mergeUnifyGroupsByLabel(unifyGroupsForSetGroup(setGroup, unifyGroups)).map(
      (g) => [String(g.label ?? '').trim(), g],
    ),
  );
  const itemId = setGroup?.bonBojoItemId;

  /** @type {AuxVerbPairUnifyStemRow[]} */
  const stems = [];
  for (const [label, setInstances] of byPair) {
    const unifyGroup = unifyByLabel.get(label) ?? null;
    const instances = instancesWithUnifySuggestions(setInstances, unifyGroup);
    /** @type {object[]} */
    const spaced = [];
    /** @type {object[]} */
    const glued = [];
    /** @type {object[]} */
    const solid = [];
    for (const inst of instances) {
      const text = String(inst?.matchedText ?? '').trim();
      if (!text) continue;
      if (isAuxiliaryGluedDictSolidInstance(inst)) {
        solid.push(inst);
      } else if (isGluedSurface(text)) {
        glued.push(inst);
      } else {
        spaced.push(inst);
      }
    }
    const mixed =
      spaced.length > 0 && (glued.length > 0 || solid.length > 0);
    const unifyToSpace =
      unifyGroup?.auxPairUnifyDirection ===
        AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE ||
      auxVerbPairUnifiesToSpace(label);

    /** @type {AuxVerbPairUnifyStemMarkRow[]} */
    const rows = [];
    if (spaced.length) {
      rows.push({
        mark: '띄움',
        fix: auxVerbPairStemMarkNeedsFix(itemId, '띄움'),
        instances: spaced,
      });
    }
    if (glued.length) {
      rows.push({
        mark: '붙임',
        fix: auxVerbPairStemMarkNeedsFix(itemId, '붙임'),
        instances: glued,
      });
    }
    if (solid.length) {
      rows.push({
        mark: '합성',
        fix: auxVerbPairStemMarkNeedsFix(itemId, '합성'),
        instances: solid,
      });
    }
    if (!rows.length) continue;
    stems.push({
      label,
      badge: mixed ? AUX_VERB_PAIR_STEM_MIXED_BADGE : '',
      unifyToSpace,
      rows,
      unifyGroup,
      hasSolid: solid.length > 0,
      dictLemma: dictLemmaFromSolidInstances(solid),
    });
  }

  // 3음절 복합어: 뒤 보조용언 가나다, 같으면 본용언 가나다.
  // 그 밖: 가나다 · 합성이 있는 어간은 맨 뒤에 다시 가나다
  const byAuxPair = Boolean(setGroup?.auxSplitLongCompound);
  stems.sort((a, b) => {
    if (byAuxPair) {
      const aParts = auxPairPartsFromLabel(a.label);
      const bParts = auxPairPartsFromLabel(b.label);
      const pairCmp = aParts.pair.localeCompare(bParts.pair, 'ko');
      if (pairCmp) return pairCmp;
      return aParts.main.localeCompare(bParts.main, 'ko');
    }
    const aSolid = a.hasSolid ? 1 : 0;
    const bSolid = b.hasSolid ? 1 : 0;
    if (aSolid !== bSolid) return aSolid - bSolid;
    return a.label.localeCompare(b.label, 'ko');
  });
  return { stems, collapsedStemCount: 0 };
}
