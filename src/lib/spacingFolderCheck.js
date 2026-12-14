/**
 * 맞춤법 「띄어쓰기」 폴더 — 모듈 hit 수집·시트/loanword 필터·모듈 순차 드롭.
 * @see docs/superpowers/specs/2026-11-19-spacing-folder-in-spelling-tab-design.md
 */

import { collectAdnominalMorphSurfaces } from './adnominalDependentNoun.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { collectPunctMorphWindows } from './punctSpacing.js';
import { JOSA_ATTACH_MODULE_ID } from './josaAttachSpacing.js';
import { MOT_GAT_MODULE_ID } from './motGatSpacing.js';
import { SPACING_CATEGORY_DEFS } from './spacingCategoryRegistry.js';
import {
  isAnySpacingFolderEnabled,
  listEnabledSpacingModuleRefs,
  normalizeSpacingFolderEnabled,
  spacingCategoryForBundle,
} from './spacingFolderBundles.js';

const SPACING_SOURCE_TIP = '띄어쓰기 · 앱 내장';

/**
 * 띄어쓰기 폴더 중 형태소가 필요한 모듈만 바른 폴백까지 채운다.
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {Record<string, boolean> | null | undefined} spacingFolderEnabled
 */
export async function prepareSpacingFolderMorphCache(
  pageTexts,
  spacingFolderEnabled,
) {
  const enabled = normalizeSpacingFolderEnabled(spacingFolderEnabled);
  /** @type {string[]} */
  const texts = [];
  for (const page of pageTexts ?? []) {
    const text = String(page?.text ?? '');
    if (enabled.dependentRieulKka) {
      texts.push(...collectAdnominalMorphSurfaces(text));
    }
    if (enabled.punct) {
      texts.push(...collectPunctMorphWindows(text));
    }
  }
  if (!texts.length) return 0;
  return fillMorphRemoteCache(texts);
}

/**
 * @param {number} a0
 * @param {number} a1
 * @param {number} b0
 * @param {number} b1
 */
export function charRangesOverlap(a0, a1, b0, b1) {
  return a0 < b1 && b0 < a1;
}

/**
 * @param {{ pageNum?: number, index?: number, matchedText?: string }} inst
 */
function instanceEnd(inst) {
  const start = Number(inst?.index) || 0;
  const len = String(inst?.matchedText ?? '').length;
  return start + len;
}

/**
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 * @returns {{ pageNum: number, start: number, end: number }[]}
 */
export function collectSheetLoanwordRanges(sheetGroups) {
  /** @type {{ pageNum: number, start: number, end: number }[]} */
  const ranges = [];
  for (const group of sheetGroups ?? []) {
    if (group?.category === 'caution') continue;
    for (const inst of group?.instances ?? []) {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const end = instanceEnd(inst);
      if (end <= start) continue;
      ranges.push({ pageNum, start, end });
    }
  }
  return ranges;
}

/**
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {Record<string, boolean> | null | undefined} spacingFolderEnabled
 * @returns {import('./ruleEngine.js').RuleResultGroup[]}
 */
export function collectSpacingFolderGroups(pageTexts, spacingFolderEnabled) {
  const enabled = normalizeSpacingFolderEnabled(spacingFolderEnabled);
  if (!isAnySpacingFolderEnabled(enabled)) return [];

  const defById = new Map(SPACING_CATEGORY_DEFS.map((d) => [d.id, d]));
  /** @type {import('./ruleEngine.js').RuleResultGroup[]} */
  const groups = [];
  /** 묶음·모듈당 결과 그룹 1개 — 발견은 instances로 모은다(시트 규칙 결과와 같은 모양). */
  /** @type {Map<string, import('./ruleEngine.js').RuleResultGroup>} */
  const groupByKey = new Map();
  const manuscriptText = (pageTexts ?? [])
    .map((page) => String(page?.text ?? ''))
    .join('\n');

  for (const ref of listEnabledSpacingModuleRefs(enabled)) {
    const def = defById.get(ref.moduleId);
    if (!def?.findHits && !def?.findBookHits) continue;
    const category = spacingCategoryForBundle(ref.bundleId);

    for (const row of spacingHitRows(def, pageTexts, manuscriptText)) {
      const { pageNum, hit } = row;
      const matchedText = String(hit?.matchedText ?? '');
      const suggestedText = String(hit?.suggestedText ?? '');
      const index = Number(hit?.index);
      if (!matchedText || !Number.isFinite(index)) continue;

      const hitTip = String(hit?.tip ?? '').trim();
      const hitLabel = String(hit?.label ?? '').trim();
      const instance = {
        find: matchedText,
        replace: suggestedText,
        matchedText,
        suggestedText,
        pageNum,
        index,
        moduleId: ref.moduleId,
        ...(hitTip ? { tip: hitTip } : {}),
        ...(hitLabel ? { label: hitLabel } : {}),
      };
      const groupTip = hitTip || String(def.tip ?? '').trim() || SPACING_SOURCE_TIP;
      const groupLabel = hitLabel || def.label;
      const key = `${ref.bundleId}:${ref.moduleId}:${groupLabel}:${groupTip}`;
      const existing = groupByKey.get(key);
      if (existing) {
        existing.instances.push(instance);
        continue;
      }
      const group = {
        find: matchedText,
        replace: suggestedText,
        label: groupLabel,
        category,
        tip: groupTip,
        moduleId: ref.moduleId,
        instances: [instance],
      };
      groupByKey.set(key, group);
      groups.push(group);
    }
  }

  return groups;
}

/**
 * 모듈 하나의 결과를 { pageNum, hit } 행으로 펼친다.
 * - findBookHits: 책 전체 쪽 배열로 한 번에 판정 (짝 맞춤 등 쪽을 넘는 규칙)
 * - findHits: 쪽 텍스트마다 호출 (기존 검출기)
 * @param {import('./spacingCategoryRegistry.js').SpacingCategoryDef | undefined} def
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {string} manuscriptText
 * @returns {{ pageNum: number, hit: { index: number, matchedText: string, suggestedText: string } }[]}
 */
function spacingHitRows(def, pageTexts, manuscriptText) {
  const pages = pageTexts ?? [];
  if (def?.findBookHits) {
    return def.findBookHits(pages).map((hit) => ({ pageNum: hit.pageNum, hit }));
  }
  /** @type {{ pageNum: number, hit: { index: number, matchedText: string, suggestedText: string } }[]} */
  const rows = [];
  for (const page of pages) {
    const text = String(page?.text ?? '');
    if (!text) continue;
    const pageNum = Number(page?.pageNum);
    if (!Number.isFinite(pageNum)) continue;
    for (const hit of def.findHits(text, manuscriptText) ?? []) {
      rows.push({ pageNum, hit });
    }
  }
  return rows;
}

/**
 * caution 시트 카드가 제42항과 같은 어절을 잡을 때, 모듈 hit를 내리는 바늘.
 * 값 = adnominal suggestedText에 들어 있는 「띄운 의존명사」.
 * 대로는 여기 두지 않는다 — ①을 유지하고 ③을 내린다.
 * @type {Readonly<Record<string, string>>}
 */
const ADNOMINAL_CAUTION_NEEDLE = Object.freeze({
  'uinoun-geot': ' 것',
  'josa-uinoun-mankum': ' 만큼',
  'josa-uinoun-ppun': ' 뿐',
  'noun-ttae': ' 때',
});

/** 제42항 관형형+대로는 ① 띄어쓰기가 가져 간다(③과 겹치면 ③을 내린다). */
const ADNOMINAL_DAERO_NEEDLE = ' 대로';
const CAUTION_DAERO_ID = 'josa-uinoun-daero';

/** ① josa-attach가 잡은 「붙여 쓰는 경우」와 겹치는 ③. 밖에(뜻 갈림)는 넣지 않는다. */
const JOSA_ATTACH_CAUTION_IDS = new Set([
  'jubsa-garyang',
  'jubsa-attach-tuseongi',
  'jubsa-attach-eseobuteo',
  'josa-attach-keonyeong',
  'josa-attach-cheoreom',
  // mot-gat(-지 못하다·명사+같다)
  'eogan-katten',
  'eogan-eomi-motd',
  'eogan-eomi-mot',
]);
const JOSA_ATTACH_OWNER_MODULES = new Set([JOSA_ATTACH_MODULE_ID, MOT_GAT_MODULE_ID]);

/**
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 * @returns {Map<string, { pageNum: number, start: number, end: number }[]>}
 */
function collectCautionAdnominalOwnerRanges(sheetGroups) {
  /** @type {Map<string, { pageNum: number, start: number, end: number }[]>} */
  const byId = new Map();
  for (const group of sheetGroups ?? []) {
    if (group?.category !== 'caution') continue;
    const id = String(group.cautionId ?? '');
    if (!ADNOMINAL_CAUTION_NEEDLE[id]) continue;
    for (const inst of group?.instances ?? []) {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const end = instanceEnd(inst);
      if (end <= start) continue;
      const list = byId.get(id) ?? [];
      list.push({ pageNum, start, end });
      byId.set(id, list);
    }
  }
  return byId;
}

/**
 * @param {unknown} group
 * @param {unknown} inst
 * @returns {string} cautionId, 아니면 ''
 */
function adnominalCautionOwnerId(group, inst) {
  const moduleId = String(group?.moduleId ?? inst?.moduleId ?? '');
  if (moduleId !== 'adnominal-dep') return '';
  const suggested = String(inst?.suggestedText ?? inst?.replace ?? '');
  for (const [id, needle] of Object.entries(ADNOMINAL_CAUTION_NEEDLE)) {
    if (suggested.includes(needle)) return id;
  }
  return '';
}

/**
 * 시트·built-in·loanword와 겹치는 모듈 hit 제거 (caution은 유지).
 * caution「것」「만큼」「뿐」「때」와 겹치는 제42항 같은 어절만 예외로 모듈 hit를 내린다.
 * 관형형+대로는 제42항 확정이라 ①을 유지하고, 겹치는 ③은
 * {@link dropCautionOwnedByKeptAdnominalDaero}가 내린다.
 * @param {import('./ruleEngine.js').RuleResultGroup[]} spacingGroups
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 */
export function filterSpacingAgainstSheetAndLoanword(
  spacingGroups,
  sheetGroups,
) {
  const ranges = collectSheetLoanwordRanges(sheetGroups);
  const owned = collectCautionAdnominalOwnerRanges(sheetGroups);
  if (!ranges.length && owned.size === 0) return spacingGroups ?? [];

  /** @type {import('./ruleEngine.js').RuleResultGroup[]} */
  const out = [];
  for (const group of spacingGroups ?? []) {
    const instances = (group.instances ?? []).filter((inst) => {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) return false;
      const end = instanceEnd(inst);
      const overlaps = (list) =>
        (list ?? []).some(
          (r) =>
            r.pageNum === pageNum &&
            charRangesOverlap(start, end, r.start, r.end),
        );
      if (overlaps(ranges)) return false;
      const ownerId = adnominalCautionOwnerId(group, inst);
      if (ownerId && overlaps(owned.get(ownerId))) return false;
      return true;
    });
    if (!instances.length) continue;
    out.push({ ...group, instances });
  }
  return out;
}

/**
 * ① adnominal-dep가 잡은 관형형+대로와 같은 어절의 ③ josa-uinoun-daero를 뺀다.
 * 체언 뒤 띄어 쓴 대로(조사)는 ①이 없으므로 ③에 남는다.
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 * @param {import('./ruleEngine.js').RuleResultGroup[]} spacingGroups
 */
export function dropCautionOwnedByKeptAdnominalDaero(
  sheetGroups,
  spacingGroups,
) {
  /** @type {{ pageNum: number, start: number, end: number }[]} */
  const owned = [];
  for (const group of spacingGroups ?? []) {
    if (String(group?.moduleId ?? '') !== 'adnominal-dep') continue;
    for (const inst of group?.instances ?? []) {
      const suggested = String(inst?.suggestedText ?? inst?.replace ?? '');
      if (!suggested.includes(ADNOMINAL_DAERO_NEEDLE)) continue;
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const end = instanceEnd(inst);
      if (end <= start) continue;
      owned.push({ pageNum, start, end });
    }
  }
  if (!owned.length) return sheetGroups ?? [];

  const overlaps = (pageNum, start, end) =>
    owned.some(
      (r) =>
        r.pageNum === pageNum && charRangesOverlap(start, end, r.start, r.end),
    );

  /** @type {import('./ruleEngine.js').RuleResultGroup[]} */
  const out = [];
  for (const group of sheetGroups ?? []) {
    if (
      group?.category !== 'caution' ||
      String(group?.cautionId ?? '') !== CAUTION_DAERO_ID
    ) {
      out.push(group);
      continue;
    }
    const instances = (group.instances ?? []).filter((inst) => {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) return true;
      const end = instanceEnd(inst);
      return !overlaps(pageNum, start, end);
    });
    if (!instances.length) continue;
    out.push({ ...group, instances });
  }
  return out;
}

/**
 * ① josa-attach가 잡은 띄어 쓴 조사·접사와 같은 구간의 ③ 「붙여 쓰는 경우」를 뺀다.
 * 「밖에」는 ①에 없으므로 ③에 남는다.
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 * @param {import('./ruleEngine.js').RuleResultGroup[]} spacingGroups
 */
export function dropCautionOwnedByKeptJosaAttach(sheetGroups, spacingGroups) {
  /** @type {{ pageNum: number, start: number, end: number }[]} */
  const owned = [];
  for (const group of spacingGroups ?? []) {
    if (!JOSA_ATTACH_OWNER_MODULES.has(String(group?.moduleId ?? ''))) continue;
    for (const inst of group?.instances ?? []) {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
      const end = instanceEnd(inst);
      if (end <= start) continue;
      owned.push({ pageNum, start, end });
    }
  }
  if (!owned.length) return sheetGroups ?? [];

  const overlaps = (pageNum, start, end) =>
    owned.some(
      (r) =>
        r.pageNum === pageNum && charRangesOverlap(start, end, r.start, r.end),
    );

  /** @type {import('./ruleEngine.js').RuleResultGroup[]} */
  const out = [];
  for (const group of sheetGroups ?? []) {
    if (
      group?.category !== 'caution' ||
      !JOSA_ATTACH_CAUTION_IDS.has(String(group?.cautionId ?? ''))
    ) {
      out.push(group);
      continue;
    }
    const instances = (group.instances ?? []).filter((inst) => {
      const pageNum = Number(inst?.pageNum);
      const start = Number(inst?.index);
      if (!Number.isFinite(pageNum) || !Number.isFinite(start)) return true;
      const end = instanceEnd(inst);
      return !overlaps(pageNum, start, end);
    });
    if (!instances.length) continue;
    out.push({ ...group, instances });
  }
  return out;
}

/**
 * 남은 모듈 hit를 묶음·모듈 순서로 순차 드롭 (앞선 hit 유지).
 * @param {import('./ruleEngine.js').RuleResultGroup[]} spacingGroups
 * @param {Record<string, boolean> | null | undefined} spacingFolderEnabled
 */
export function dedupeSpacingModulesSequential(
  spacingGroups,
  spacingFolderEnabled,
) {
  const order = listEnabledSpacingModuleRefs(spacingFolderEnabled);
  const rank = new Map(
    order.map((ref, i) => [`${ref.bundleId}:${ref.moduleId}`, i]),
  );

  /** @type {{ group: import('./ruleEngine.js').RuleResultGroup, inst: object, rank: number }[]} */
  const flat = [];
  for (const group of spacingGroups ?? []) {
    const moduleId = String(group?.moduleId ?? '');
    const category = String(group?.category ?? '');
    const bundleId = category.startsWith('spacing:')
      ? category.slice('spacing:'.length)
      : '';
    const key = `${bundleId}:${moduleId}`;
    const r = rank.has(key) ? rank.get(key) : Number.MAX_SAFE_INTEGER;
    for (const inst of group?.instances ?? []) {
      flat.push({ group, inst, rank: /** @type {number} */ (r) });
    }
  }

  flat.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const ap = Number(a.inst.pageNum) || 0;
    const bp = Number(b.inst.pageNum) || 0;
    if (ap !== bp) return ap - bp;
    return (Number(a.inst.index) || 0) - (Number(b.inst.index) || 0);
  });

  /** @type {{ pageNum: number, start: number, end: number }[]} */
  const keptRanges = [];
  /** @type {Map<import('./ruleEngine.js').RuleResultGroup, object[]>} */
  const keptByGroup = new Map();

  for (const row of flat) {
    const pageNum = Number(row.inst.pageNum);
    const start = Number(row.inst.index);
    if (!Number.isFinite(pageNum) || !Number.isFinite(start)) continue;
    const end = instanceEnd(row.inst);
    const overlaps = keptRanges.some(
      (r) =>
        r.pageNum === pageNum &&
        charRangesOverlap(start, end, r.start, r.end),
    );
    if (overlaps) continue;
    keptRanges.push({ pageNum, start, end });
    const list = keptByGroup.get(row.group) ?? [];
    list.push(row.inst);
    keptByGroup.set(row.group, list);
  }

  /** @type {import('./ruleEngine.js').RuleResultGroup[]} */
  const out = [];
  for (const group of spacingGroups ?? []) {
    const instances = keptByGroup.get(group);
    if (!instances?.length) continue;
    out.push({ ...group, instances });
  }
  return out;
}

/**
 * 시트 결과 이후 모듈 병합 파이프라인.
 * 순서: 수집 → 시트·loanword 필터 → 모듈 순차.
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {import('./ruleEngine.js').RuleResultGroup[]} sheetGroups
 * @param {Record<string, boolean> | null | undefined} spacingFolderEnabled
 */
export function mergeSpacingFolderIntoSpellingResults(
  pageTexts,
  sheetGroups,
  spacingFolderEnabled,
) {
  const enabled = normalizeSpacingFolderEnabled(spacingFolderEnabled);
  if (!isAnySpacingFolderEnabled(enabled)) return [];

  const collected = collectSpacingFolderGroups(pageTexts, enabled);
  const afterSheet = filterSpacingAgainstSheetAndLoanword(
    collected,
    sheetGroups,
  );
  return dedupeSpacingModulesSequential(afterSheet, enabled);
}
