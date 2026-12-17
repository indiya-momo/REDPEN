import { consistencyGroupScope } from './consistencyCheckScopes.js';
import { isConsistencyUnifyResultGroup } from './consistencyUnifyRegister.js';
import { isLoanwordSpellingRule } from './loanwordCheckRules.js';

/**
 * 맞춤법 검수 결과를 1단 카테고리(편집자 검토 / 맞춤법 규칙 / 외래어)로 나눈다.
 * `spacing:*` 는 별도 배열로 두되 1단 칸이 아니라 「맞춤법 규칙」 안의 하위 폴더 「띄어쓰기」에 들어간다
 * (`builtinFolderEntries`로 맞춤법 규칙 합계에 합친다).
 * @param {Array<{ group: { category?: string }, source: string }>} entries
 * @returns {{
 *   caution: typeof entries,
 *   builtin: typeof entries,
 *   loanword: typeof entries,
 *   spacing: typeof entries,
 *   manual: typeof entries,
 *   search: typeof entries,
 * }}
 */
export function partitionSpellingResultEntries(entries) {
  /** @type {typeof entries} */
  const caution = [];
  /** @type {typeof entries} */
  const builtin = [];
  /** @type {typeof entries} */
  const loanword = [];
  /** @type {typeof entries} */
  const spacing = [];
  /** @type {typeof entries} */
  const manual = [];
  /** @type {typeof entries} */
  const search = [];

  for (const entry of entries ?? []) {
    if (entry?.source !== 'spelling') continue;
    const cat = entry.group?.category;
    if (cat === 'caution') caution.push(entry);
    else if (cat === 'loanword' || isLoanwordSpellingRule(entry.group)) {
      loanword.push(entry);
    }
    else if (typeof cat === 'string' && cat.startsWith('spacing:')) spacing.push(entry);
    else if (cat === 'manual') manual.push(entry);
    else if (cat === 'manuscript-search') search.push(entry);
    else builtin.push(entry);
  }

  return { caution, builtin, loanword, spacing, manual, search };
}

/**
 * 「맞춤법 규칙」 칸에 들어가는 결과 — 일반 규칙 + 하위 폴더 「띄어쓰기」.
 * 칸 건수·합계는 이 목록 기준이다.
 * @template T
 * @param {{ builtin: T[], spacing?: T[] }} parts
 * @returns {T[]}
 */
export function builtinFolderEntries(parts) {
  return [...parts.builtin, ...(parts.spacing ?? [])];
}

/** 결과 칸 id → 이번 자동 검수에 넣었는지(`lastAllCheckRan`) */
export const SPELLING_SECTION_RAN_KEY = {
  builtin: 'spelling',
  loanword: 'loanword',
  caution: 'caution',
  auxiliary: 'auxiliary',
};

/**
 * 결과 칸 헤더 체크 — 발견 PDF 표시.
 * 이번 검수에 넣었는데 0건이면 기준이 빠진 것처럼 보이지 않게 켠다.
 * @param {Array<{ source: string, group: unknown }>} entries
 * @param {(source: string, group: unknown) => boolean} isGroupVisible
 * @param {boolean} includedInRun
 */
export function resultsCategoryHeaderChecked(
  entries,
  isGroupVisible,
  includedInRun = false,
) {
  const list = entries ?? [];
  if (list.length === 0) return Boolean(includedInRun);
  return list.every((entry) => isGroupVisible(entry.source, entry.group));
}

/**
 * 이번 검수에 넣은 ①~④는 발견 0이어도 칸을 둔다. ⑤와 같다.
 * @param {{ id?: string, entries?: unknown[] }} section
 * @param {Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null | undefined} ran
 */
export function keepSpellingResultSection(section, ran) {
  if ((section?.entries?.length ?? 0) > 0) return true;
  if (!ran || typeof ran !== 'object') return false;
  const key = SPELLING_SECTION_RAN_KEY[section?.id];
  return Boolean(key && ran[key] === true);
}

/**
 * @template {{ id?: string, entries?: unknown[] }} T
 * @param {T[] | null | undefined} sections
 * @param {Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null | undefined} ran
 * @returns {T[]}
 */
export function filterSpellingResultSections(sections, ran) {
  return (sections ?? []).filter((section) =>
    keepSpellingResultSection(section, ran),
  );
}

/**
 * 결과 화면 맞춤법 칸과 같은 항목 순서.
 * 검색 → 수정 추가 → ① 맞춤법 규칙(일반 규칙 다음 띄어쓰기) → ② 외래어 → ③ 편집자 검토.
 * 엑셀·PDF는 이 함수만 쓴다(따로 정렬하지 않는다).
 * @template {{ group?: { category?: string }, source?: string }} T
 * @param {T[] | null | undefined} entries
 * @returns {T[]}
 */
export function orderSpellingEntriesLikeResultsPanel(entries) {
  const parts = partitionSpellingResultEntries(entries ?? []);
  return [
    ...parts.search,
    ...parts.manual,
    ...builtinFolderEntries(parts),
    ...parts.loanword,
    ...parts.caution,
  ];
}

/**
 * 기본으로 펼칠 카테고리 — 검색·수정 추가 다음 ① 맞춤법 규칙 → ② 외래어 → ③ 편집자 검토.
 * 띄어쓰기만 있어도 「맞춤법 규칙」 칸을 연다(띄어쓰기는 그 안의 하위 폴더).
 * @param {{ caution: unknown[], builtin: unknown[], loanword: unknown[], spacing?: unknown[], manual?: unknown[], search?: unknown[] }} parts
 * @returns {'caution' | 'builtin' | 'loanword' | 'manual' | 'search' | null}
 */
export function defaultOpenSpellingCategory(parts) {
  if (parts.search?.length) return 'search';
  if (parts.manual?.length) return 'manual';
  if (builtinFolderEntries(parts).length) return 'builtin';
  if (parts.loanword.length) return 'loanword';
  if (parts.caution.length) return 'caution';
  return null;
}

/**
 * 표기 통일 결과를 1단 카테고리로 나눈다.
 * 집계(`countConsistencyGroupsWithFindings`)와 동일한 분류.
 * @param {Array<{ group: { patternKind?: string, instances?: unknown[] }, source: string }>} entries
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 * @returns {{
 *   literal: typeof entries,
 *   unify: typeof entries,
 *   common: typeof entries,
 *   auxiliary: typeof entries,
 * }}
 */
export function partitionConsistencyResultEntries(entries, customRules = []) {
  /** @type {typeof entries} */
  const literal = [];
  /** @type {typeof entries} */
  const unify = [];
  /** @type {typeof entries} */
  const common = [];
  /** @type {typeof entries} */
  const auxiliary = [];

  for (const entry of entries ?? []) {
    if (entry?.source !== 'consistency') continue;
    const group = entry.group;
    if (!group) continue;
    if (group.patternKind === 'phrase-slot-find') {
      common.push(entry);
      continue;
    }
    const scope = consistencyGroupScope(group);
    if (scope === 'literal-slot') {
      if (isConsistencyUnifyResultGroup(customRules, group)) {
        unify.push(entry);
      } else {
        literal.push(entry);
      }
    } else if (scope === 'auxiliary') {
      auxiliary.push(entry);
    } else if (scope === 'unify') {
      // ⑤ 외래어 이름 표기 통일 권고
      unify.push(entry);
    }
  }

  return { literal, unify, common, auxiliary };
}

/**
 * 기본으로 펼칠 표기 통일 카테고리 — 표기 통일하기 우선.
 * @param {{
 *   literal: unknown[],
 *   unify: unknown[],
 *   common: unknown[],
 *   auxiliary: unknown[],
 * }} parts
 * @returns {'literal' | 'unify' | 'common' | 'auxiliary' | null}
 */
export function defaultOpenConsistencyCategory(parts) {
  if (parts.unify.length) return 'unify';
  if (parts.literal.length) return 'literal';
  if (parts.common.length) return 'common';
  if (parts.auxiliary.length) return 'auxiliary';
  return null;
}

/**
 * PDF 표시 중인 발견 건수 합.
 * @param {Array<{ source: string, group: { instances?: unknown[] } }>} entries
 * @param {(source: string, group: object) => number} [visibleInstanceCount]
 */
export function sumVisibleFindings(entries, visibleInstanceCount) {
  let sum = 0;
  for (const { source, group } of entries ?? []) {
    if (visibleInstanceCount) {
      sum += visibleInstanceCount(source, group);
    } else {
      sum += group?.instances?.length ?? 0;
    }
  }
  return sum;
}

/**
 * PDF 표시 중인 발견이 1건 이상인 기준(그룹) 수.
 * @param {Array<{ source: string, group: { instances?: unknown[] } }>} entries
 * @param {(source: string, group: object) => number} [visibleInstanceCount]
 */
export function countGroupsWithVisibleFindings(entries, visibleInstanceCount) {
  let n = 0;
  for (const { source, group } of entries ?? []) {
    const shown = visibleInstanceCount
      ? visibleInstanceCount(source, group)
      : (group?.instances?.length ?? 0);
    if (shown > 0) n += 1;
  }
  return n;
}
