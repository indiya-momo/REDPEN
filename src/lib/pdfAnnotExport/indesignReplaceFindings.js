/**
 * 인디자인용 Acrobat Replace 내보내기 — finding 선별·겹침·원문 자체 점검.
 * @see docs/superpowers/specs/2026-11-19-indesign-replace-export-design.md
 */

import {
  dropIncompletePageBoundaryPairs,
  selectIndesignPageBoundaryPairs,
} from '../pageBoundaryJoinExport.js';
import {
  filterLayoutFindingsAgainstTextReplaces,
  layoutMarksToAnnotFindings,
} from '../layoutMark/layoutMarkAnnotFindings.js';

/**
 * @typedef {import('./collectAnnotFindings.js').AnnotFinding} AnnotFinding
 * @typedef {{
 *   included: AnnotFinding[],
 *   excluded: { noReplacement: number, textMismatch: number, overlap: number, reviewOnly: number, incompleteJoin: number },
 * }} IndesignReplacePrepareResult
 */

/**
 * slice와 found 비교 — 줄바꿈·연속 공백만 느슨히.
 * @param {string} a
 * @param {string} b
 */
export function normalizeFindingText(a, b) {
  const norm = (s) =>
    String(s ?? '')
      .replace(/\s*\n\s*/g, '\n')
      .replace(/[ \t]+/g, ' ');
  return norm(a) === norm(b);
}

/**
 * 구간 [start,end)가 page.text에서 기대 원문과 같은지.
 * QuadPoints·글리프 좌표를 읽지 않는다 — finding 인덱스↔문자열 매핑만 본다.
 * Tw 등 좌표 모델 오차는 이 점검으로 걸리지 않는다.
 * @param {import('../pdfService.js').PageData | undefined} page
 * @param {AnnotFinding} f
 */
export function findingTextMatchesPage(page, f) {
  if (!page?.text) return false;
  const sliced = page.text.slice(f.start, f.end);
  const expect = String(f.found ?? f.matchedText ?? '');
  if (!expect) return false;
  if (sliced === expect) return true;
  return normalizeFindingText(sliced, expect);
}

/**
 * @param {AnnotFinding} a
 * @param {AnnotFinding} b
 */
function rangesOverlap(a, b) {
  if (a.pageNum !== b.pageNum) return false;
  return a.start < b.end && b.start < a.end;
}

/**
 * 겹치면 더 긴 구간 우선, 동길이면 앞선(수집 순·start) 유지.
 * @param {AnnotFinding[]} items
 * @returns {{ kept: AnnotFinding[], dropped: number }}
 */
export function resolveOverlappingFindings(items) {
  const sorted = [...items].sort((a, b) => {
    if (a.pageNum !== b.pageNum) return a.pageNum - b.pageNum;
    const la = a.end - a.start;
    const lb = b.end - b.start;
    if (la !== lb) return lb - la;
    return a.start - b.start;
  });
  /** @type {AnnotFinding[]} */
  const kept = [];
  /** @type {AnnotFinding[]} */
  const droppedItems = [];
  for (const f of sorted) {
    if (kept.some((k) => rangesOverlap(k, f))) {
      droppedItems.push(f);
      continue;
    }
    kept.push(f);
  }
  kept.sort((a, b) =>
    a.pageNum !== b.pageNum ? a.pageNum - b.pageNum : a.start - b.start,
  );
  return { kept, dropped: droppedItems.length, droppedItems };
}

/**
 * 디자인용 PDF — 수정 리스트(수동 교체)만. 검수 엔진·검토는 넣지 않는다.
 * @param {AnnotFinding[] | null | undefined} findings
 * @returns {AnnotFinding[]}
 */
export function selectManualAnnotFindings(findings) {
  return (findings ?? []).filter((f) => f.fromManual);
}

/**
 * @param {AnnotFinding[]} findings
 * @param {import('../pdfService.js').PageData[]} pageTexts
 * @returns {IndesignReplacePrepareResult}
 */
export function prepareIndesignReplaceFindings(findings, pageTexts) {
  const pageByNum = new Map((pageTexts ?? []).map((p) => [p.pageNum, p]));
  /** @type {AnnotFinding[]} */
  const withRep = [];
  /** @type {AnnotFinding[]} */
  const joinPending = [];
  let noReplacement = 0;
  let textMismatch = 0;
  let reviewOnly = 0;

  for (const f of findings ?? []) {
    if (f.style === 'review') {
      reviewOnly += 1;
      continue;
    }
    if (f.pageBoundaryJoin?.pairId) {
      joinPending.push(f);
      continue;
    }
    const rep = String(f.replacement ?? '').trim();
    if (!rep) {
      noReplacement += 1;
      continue;
    }
    const page = pageByNum.get(f.pageNum);
    if (!findingTextMatchesPage(page, f)) {
      textMismatch += 1;
      continue;
    }
    withRep.push(f);
  }

  const joinMatched = selectIndesignPageBoundaryPairs(
    joinPending,
    pageTexts,
    findingTextMatchesPage,
  );
  const incompleteBefore = joinPending.length - joinMatched.length;

  const { kept: overlapped, dropped, droppedItems } = resolveOverlappingFindings([
    ...withRep,
    ...joinMatched,
  ]);
  const { kept, incompleteJoin: incompleteAfter } =
    dropIncompletePageBoundaryPairs(overlapped);
  const includedManual = kept.filter((f) => f.fromManual).length;
  const overlapManual = (droppedItems ?? []).filter((f) => f.fromManual).length;
  return {
    included: kept,
    includedManual,
    overlapManual,
    overlapEngine: dropped - overlapManual,
    excluded: {
      noReplacement,
      textMismatch,
      overlap: dropped,
      reviewOnly,
      incompleteJoin: incompleteBefore + incompleteAfter,
    },
  };
}

/**
 * 같은 찾은 말→고침 묶음. 공백·줄바꿈만 다른 원문은 한 묶음.
 * @param {AnnotFinding} f
 */
export function unifyGroupKey(f) {
  const found = String(f.found ?? '').replace(/\s+/g, '');
  const rep = String(f.replacement ?? '').trim();
  return `${found}\0${rep}`;
}

/**
 * 디자이너는 같은 말을 한 번에 일괄한다.
 * 읽기 순 첫 등장만 Replace 주석 + 메모 「표기 통일 N개」, 나머지는 표기만.
 * 조판 기호는 묶지 않는다.
 * @param {AnnotFinding[]} findings
 * @returns {AnnotFinding[]}
 */
export function applyUnifyGroupAnnotPolicy(findings) {
  const list = findings ?? [];
  const counts = new Map();
  const firstReplaceIndex = new Map();
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].fromLayoutMark) continue;
    const k = unifyGroupKey(list[i]);
    counts.set(k, (counts.get(k) ?? 0) + 1);
    const found = String(list[i].found ?? '');
    const replacement = String(list[i].replacement ?? '');
    if (found !== replacement && !firstReplaceIndex.has(k)) {
      firstReplaceIndex.set(k, i);
    }
  }
  return list.map((f, i) => {
    if (f.fromLayoutMark) return f;
    const k = unifyGroupKey(f);
    const n = counts.get(k) ?? 1;
    const memo = `표기 통일 ${n}개`;
    const found = String(f.found ?? '');
    const replacement = String(f.replacement ?? '');
    if (found === replacement || firstReplaceIndex.get(k) !== i) {
      return { ...f, markOnly: true, unifyGroupCount: n };
    }
    return { ...f, unifyGroupMemo: memo, unifyGroupCount: n };
  });
}

/**
 * 디자인용 PDF에 실제로 넣을 목록·안내창 문구.
 * exportProofreadPdf와 안내 테스트를 같은 경로로 쓴다.
 * @param {AnnotFinding[] | null | undefined} rawFindings
 * @param {import('../pdfService.js').PageData[]} pageTexts
 * @param {import('../layoutMark/layoutMarkTypes.js').LayoutMark[] | null | undefined} layoutMarks
 */
export function planIndesignReplaceExport(
  rawFindings,
  pageTexts,
  layoutMarks = [],
) {
  const prepared = prepareIndesignReplaceFindings(
    selectManualAnnotFindings(rawFindings),
    pageTexts,
  );
  const tagged = applyUnifyGroupAnnotPolicy(prepared.included);
  const layoutRaw = layoutMarksToAnnotFindings(layoutMarks, pageTexts);
  const { kept: layoutKept, excludedOverlap } =
    filterLayoutFindingsAgainstTextReplaces(layoutRaw, tagged);
  const findings = [...tagged, ...layoutKept];
  const reviewExcluded = countReviewFindings(rawFindings);
  const notice = formatIndesignReplaceNotice({
    listCount: findings.length,
    reviewExcluded,
  });
  return {
    findings,
    prepared,
    notice,
    reviewExcluded,
    layoutExcludedOverlap: excludedOverlap,
  };
}

/** @param {AnnotFinding[] | null | undefined} findings */
export function countReviewFindings(findings) {
  return (findings ?? []).filter((f) => f.style === 'review').length;
}

/** @param {IndesignReplacePrepareResult['excluded']} excluded */
export function countExcluded(excluded) {
  return (
    (excluded?.noReplacement ?? 0) +
    (excluded?.textMismatch ?? 0) +
    (excluded?.overlap ?? 0) +
    (excluded?.reviewOnly ?? 0) +
    (excluded?.incompleteJoin ?? 0)
  );
}

/**
 * 인디자인용 내려받기 안내 (기술 용어·Accept 약속 없음).
 * @param {{
 *   listCount?: number,
 *   reviewExcluded?: number,
 * }} counts
 */
export function formatIndesignReplaceNotice({
  listCount = 0,
  reviewExcluded = 0,
} = {}) {
  const countsLine = `리스트 ${listCount}건 · 제외(검토) ${reviewExcluded}건`;
  if (listCount === 0) {
    return (
      `${countsLine}\n\n` +
      '수정 리스트에 담은 항목이 없어 PDF를 만들지 않았습니다. 결과 카드에서 \'수정 리스트에 담기\'를 누른 뒤 다시 받아 주세요.'
    );
  }
  return (
    `${countsLine}\n\n` +
    'PDF를 다운로드한 뒤에는 가급적 주석을 수정하지 마세요.\n' +
    '위치가 변경되어 인디자인 적용 시 어긋날 수 있습니다.\n' +
    'PDF 주석 가져오기를 통한 자동 반영은 인디자인·원본 PDF에 따라 정확도가 달라질 수 있습니다.'
  );
}
