/**
 * MainScreen 전용 순수 UI 연산 — React state·훅에 의존하지 않음.
 */

import {
  buildPageByNum,
  compareInstancesReadingOrder,
} from '../lib/matchReadingOrder.js';
import { isAuxiliaryResultGroup } from '../lib/auxiliaryVerbPairUnify.js';

/** @typedef {'spelling' | 'consistency'} WorkTab */
/** @typedef {import('../lib/ruleEngine.js').GroupedResult} GroupedResult */
/** @typedef {{ group: GroupedResult, source: 'spelling' | 'consistency' }} TabEntry */

/**
 * @param {GroupedResult} a
 * @param {GroupedResult} b
 * @param {Map<number, import('../lib/pdfService.js').PageData>} pageByNum
 */
function compareGroupsByReadingOrder(a, b, pageByNum) {
  const ia = a.instances[0];
  const ib = b.instances[0];
  if (!ia && !ib) {
    return String(a.label ?? '').localeCompare(String(b.label ?? ''), 'ko');
  }
  if (!ia) return 1;
  if (!ib) return -1;
  const byRead = compareInstancesReadingOrder(ia, ib, pageByNum);
  if (byRead !== 0) return byRead;
  return String(a.label ?? '').localeCompare(String(b.label ?? ''), 'ko');
}

/**
 * 맞춤법 탭 결과 목록 — 편집자 검토 필요 기준 먼저, 맞춤법 기준 다음
 * (각 묶음 안은 본문 읽는 순: 쪽 → 위치 → 라벨)
 * @param {GroupedResult[]} groups
 * @param {import('../lib/pdfService.js').PageData[] | Map<number, import('../lib/pdfService.js').PageData>} [pagesOrByNum]
 * @returns {GroupedResult[]}
 */
export function sortSpellingResultsForDisplay(groups, pagesOrByNum) {
  /** @type {GroupedResult[]} */
  const builtin = [];
  /** @type {GroupedResult[]} */
  const caution = [];
  /** @type {GroupedResult[]} */
  const loanword = [];
  /** @type {GroupedResult[]} */
  const manual = [];
  /** @type {GroupedResult[]} */
  const search = [];
  for (const g of groups) {
    if (g.category === 'caution') caution.push(g);
    else if (g.category === 'loanword') loanword.push(g);
    else if (g.category === 'manual') manual.push(g);
    else if (g.category === 'manuscript-search') search.push(g);
    else builtin.push(g);
  }
  const pageByNum =
    pagesOrByNum instanceof Map
      ? pagesOrByNum
      : buildPageByNum(pagesOrByNum ?? []);
  const cmp = (a, b) => compareGroupsByReadingOrder(a, b, pageByNum);
  builtin.sort(cmp);
  caution.sort(cmp);
  loanword.sort(cmp);
  manual.sort(cmp);
  search.sort(cmp);
  return [...search, ...caution, ...builtin, ...loanword, ...manual];
}

/**
 * 맞춤법·일관성 규칙 검사 결과 패널용 엔트리 (목차 검사는 TocBodyResultsPanel 전용)
 * @param {WorkTab} workTab
 * @param {GroupedResult[]} spellingResults
 * @param {GroupedResult[]} consistencyResults
 * @param {import('../lib/pdfService.js').PageData[]} [pageTexts]
 * @returns {TabEntry[]}
 */
export function buildTabEntries(
  workTab,
  spellingResults,
  consistencyResults,
  pageTexts,
) {
  /** @type {TabEntry[]} */
  const entries = [];
  const results =
    workTab === 'spelling'
      ? sortSpellingResultsForDisplay(spellingResults, pageTexts)
      : consistencyResults;
  const source = workTab === 'spelling' ? 'spelling' : 'consistency';
  for (const group of results) {
    if (group.patternKind === 'toc-body') continue;
    // 본+보: 발견 있는 항목만 (문자열 찾기 0건 줄과 구분)
    if (
      isAuxiliaryResultGroup(group) &&
      group.instances.length === 0
    ) {
      continue;
    }
    // 편집자 검토는 발견이 있을 때만. 형태소로 다 걸러지면 0건 카드를 두지 않는다.
    if (
      source === 'spelling' &&
      group.category === 'caution' &&
      (group.instances?.length ?? 0) === 0
    ) {
      continue;
    }
    entries.push({ group, source });
  }
  return entries;
}

/**
 * 탭 엔트리 목록의 발견 건수(instances) 합계.
 * @param {TabEntry[]} tabEntries
 * @returns {number}
 */
export function countTabTotalFindings(tabEntries) {
  return tabEntries.reduce((n, { group }) => n + group.instances.length, 0);
}

/**
 * 현재 탭에서 검사가 완료되었는지 여부.
 * @param {WorkTab} workTab
 * @param {boolean} spellingCheckDone
 * @param {boolean} consistencyWorkDone 목차 또는 표기 일관성 검사 완료
 * @returns {boolean}
 */
export function isTabCheckDone(workTab, spellingCheckDone, consistencyWorkDone) {
  return workTab === 'spelling' ? spellingCheckDone : consistencyWorkDone;
}

/**
 * 맞춤법 탭에서 결과 칸을 열지.
 * 검수 중에는 열지 않는다 — 시작 때 lastAllCheckRan만 켜 두면 ①~④가 빈 결과 칸이 되고
 * ⑤만 검수전 체크처럼 남는다.
 * @param {{
 *   spellingCheckDone?: boolean,
 *   allCheckRanAny?: boolean,
 *   isChecking?: boolean,
 * }} [input]
 */
export function isSpellingResultsSlotOpen({
  spellingCheckDone = false,
  allCheckRanAny = false,
  isChecking = false,
} = {}) {
  if (isChecking) return false;
  return Boolean(spellingCheckDone || allCheckRanAny);
}

/**
 * 자동 검수 결과 칸에서 ⑤를 ①~④와 같이 결과 헤더로 둘지.
 * 검수 전 대기 문구(명사 · 단위명사)는 기준 칸일 때만 쓴다.
 * @param {{
 *   tabCheckDone?: boolean,
 *   lastRunIncludesUnify?: boolean,
 * }} [input]
 */
export function isUnifyAllCheckResultOpen({
  tabCheckDone = false,
  lastRunIncludesUnify = false,
} = {}) {
  return Boolean(tabCheckDone && lastRunIncludesUnify);
}

/**
 * 이번 자동 검수에서 ①~⑤ 중 하나라도 돌렸는지.
 * @param {Partial<Record<string, boolean>> | null | undefined} ran
 */
export function lastAllCheckRanAny(ran) {
  if (!ran || typeof ran !== 'object') return false;
  return Object.values(ran).some(Boolean);
}

/** 왼쪽 검수 버튼 2개(다시 검수·기준 검수) 진행 중 표시 */
export const CHECK_BUSY_ELLIPSIS = '....';

/**
 * PDF 중앙 스테이지 실행 버튼 라벨(검수 중 / 검수 실행).
 * @param {boolean} isProcessing
 * @param {{ phase?: string } | null | undefined} progress
 * @returns {string}
 */
export function getCenterRunLabel(isProcessing, progress) {
  return isProcessing && progress?.phase === 'check' ? '검수 중…' : '검수 실행';
}

/**
 * 맞춤법 탭 레이아웃 루트 className (결과 패널 유무).
 * @param {boolean} tabCheckDone
 * @returns {string}
 */
export function getSpellingTabLayoutClassName(tabCheckDone) {
  return `spelling-tab-layout ${tabCheckDone ? 'spelling-tab-layout--with-results' : 'spelling-tab-layout--rules-only'}`;
}

/**
 * PDF 뷰어 영역 표시 여부 (맞춤법·일관성 탭 공통 — 업로드만 되면 펼침).
 * @param {boolean} hasPdf
 * @returns {boolean}
 */
export function shouldShowPdfViewer(hasPdf) {
  return Boolean(hasPdf);
}

/**
 * 시스템 페이지 번호를 문서 페이지 범위 안으로 고정.
 * @param {number} pageNum
 * @param {number} numPages
 * @returns {number}
 */
export function clampPageNumber(pageNum, numPages) {
  if (!Number.isFinite(numPages) || numPages < 1) return 1;
  const n = Number(pageNum);
  if (!Number.isFinite(n)) return 1;
  return Math.min(numPages, Math.max(1, Math.round(n)));
}

/**
 * localStorage에 저장된 썸네일 스트립 펼침 상태.
 * @returns {boolean}
 */
export function readThumbStripOpenPreference() {
  try {
    return localStorage.getItem('pdf-proofread-thumb-strip-open') === '1';
  } catch {
    return false;
  }
}

/**
 * 썸네일 스트립 펼침 상태를 localStorage에 기록.
 * @param {boolean} open
 */
export function persistThumbStripOpenPreference(open) {
  try {
    localStorage.setItem('pdf-proofread-thumb-strip-open', open ? '1' : '0');
  } catch {
    /* ignore */
  }
}
