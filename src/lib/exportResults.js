import { buildInstancePills } from '../components/ResultPageSummary.jsx';
import { getBuiltInTip } from './builtInRules.js';
import { cautionResultChipLabel } from './cautionRules.js';
import {
  formatAllCheckSheetSummaryLine,
  formatConsistencyExcelSummaryLine,
  formatSpellingExcelSummaryLine,
} from './checkResultSummaryFormat.js';
import { ALL_CHECK_EXPORT_SHEET_NAMES } from './allCheckEstimate.js';
import { orderSpellingEntriesLikeResultsPanel } from './checkResultsAccordion.js';
import {
  LITERAL_FIND_FEATURE_LABEL,
  UNIFY_FEATURE_LABEL,
} from './consistencyRuleLimit.js';
import {
  getConsistencyUnifyPinnedTailWord,
  isConsistencyUnifyResultGroup,
  resolveConsistencyGroupTailWord,
} from './consistencyUnifyRegister.js';
import { isAuxiliaryResultPatternKind } from './auxiliaryVerbPairUnify.js';
import {
  auxiliaryDictEntryLemma,
  isAuxiliaryDictSolidInstance,
  isAuxiliaryGluedDictSolidInstance,
} from './auxiliaryDictSolid.js';
import { formatAuxiliaryVerbResultLabel } from './patternDisplayLabels.js';
import { groupPhraseSlotInstancesByFill } from './phraseSlotResultGroups.js';
import { encodeSpacesVisible } from './spaceVisibleText.js';
import {
  EXCEL_ROUNDTRIP_EDIT_GUIDE,
  MACHINE_COL_HEADERS,
  buildMachineExportFields,
  buildPageFingerprintMap,
  setExcelTextCell,
} from './exportExcelRoundtrip.js';
import {
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  UNLISTED_COMPOUND_NOUN_CAUTION_TIP,
  pickUnlistedCompoundSplit,
  unlistedCompoundStemOf,
} from './unlistedCompoundNounCaution.js';

/** 구분 열 — 시트·결과 화면 묶음 이름(번호 없음). */
const EXPORT_CATEGORY_CAUTION = '편집자 검토';
/** ③ 동음어 주의 — 엑셀만 같은 발견·기준을 한 행으로 합침 */
const HOMOPHONE_CAUTION_EXPORT_FOLDER = '헷갈리기 쉬운 경우';
const EXPORT_CATEGORY_AUXILIARY = '본용언·보조용언';
const EXPORT_CATEGORY_UNIFY = '표기 통일';
const AUXILIARY_EXPORT_CATEGORY = EXPORT_CATEGORY_AUXILIARY;
const UNIFY_CANDIDATE_EXPORT_CATEGORY = '표기 통일 추천';
const UNIFY_PINNED_EXPORT_TIP = '통일형 📌';
const UNIFY_NEED_EXPORT_TIP = '통일 필요 항목';

const HEADER_BG = 'FF3E2723';
const HEADER_FG = 'FFFFFFFF';
const CAUTION_BG = 'FFD7CCC8';
const BUILTIN_BG = 'FFEFEBE9';
const MACHINE_HEADER_BG = 'FF5D4037';
const THIN_BORDER_COLOR = 'FFBBBBBB';
/** 기준이 바뀌는 행 위 — 묶음 구분 가로선 */
const DARK_HLINE_COLOR = 'FF4E342E';
/** 같은 기준 안 발견·수정안·페이지 가로선 */
const LIGHT_HLINE_COLOR = 'FFA1887F';

const THIN = { style: 'thin', color: { argb: THIN_BORDER_COLOR } };
const VERT = THIN;
const DARK_HLINE = { style: 'medium', color: { argb: DARK_HLINE_COLOR } };
const LIGHT_HLINE = { style: 'thin', color: { argb: LIGHT_HLINE_COLOR } };
const CELL_BORDER = { top: THIN, bottom: THIN, left: THIN, right: THIN };

const EXCEL_GUIDE_FONT = { name: 'Arial', size: 9, color: { argb: 'FF555555' } };

/** 엑셀 1행 안내 — roundtrip + 잘림 시 행·열 자동 맞춤 */
const EXCEL_CLIP_GUIDE_RICHTEXT = [
  {
    text: `${EXCEL_ROUNDTRIP_EDIT_GUIDE} `,
    font: { ...EXCEL_GUIDE_FONT, bold: true },
  },
  {
    text: '내용이 잘려 보이면 ',
    font: { ...EXCEL_GUIDE_FONT, bold: false },
  },
  {
    text: 'Ctrl+A→홈 탭→ 서식 → 행 높이 자동 맞춤, 열 너비 자동 맞춤',
    font: { ...EXCEL_GUIDE_FONT, bold: true },
  },
  {
    text: ' 이용하세요',
    font: { ...EXCEL_GUIDE_FONT, bold: false },
  },
];

const SPELLING_HUMAN_HEADERS = [
  '구분',
  '묶음',
  '기준',
  '설명',
  '발견 문구',
  '수정안',
  '페이지',
  '앞뒤 문맥',
];
const CONSISTENCY_HUMAN_HEADERS = [
  '구분',
  '기준',
  '설명',
  '발견 문구',
  '수정안',
  '페이지',
  '앞뒤 문맥',
];
/** ④만 — 발견 문구 다음 */
const AUXILIARY_HUMAN_HEADERS = [
  '구분',
  '기준',
  '설명',
  '발견 문구',
  '용언 + 용언',
  '수정안',
  '페이지',
  '앞뒤 문맥',
];

/** ①②③ 구분·묶음·기준·설명·발견 문구·수정안·페이지·앞뒤 문맥 */
const SPELLING_HUMAN_COL_WIDTHS = [14, 26, 30, 46, 22, 22, 10, 32];
/** ④⑤ 묶음 열 없이 같은 비율 */
const CONSISTENCY_HUMAN_COL_WIDTHS = [14, 30, 46, 22, 22, 10, 32];
/** ④ — 용언 + 용언 열 포함 */
const AUXILIARY_HUMAN_COL_WIDTHS = [14, 30, 46, 22, 18, 22, 10, 32];
const MACHINE_COL_WIDTHS = [22, 10, 10, 10, 18, 10, 12];

/** ①~⑤ 엑셀 시트. 옛 이름(맞춤법 확인·표기 통일 추천·표기 통일 확인)은 스냅숏 읽기용. */
export const ALL_CHECK_EXPORT_SHEET_DEFS = [
  { id: 'spelling', name: ALL_CHECK_EXPORT_SHEET_NAMES.spelling, kind: 'spelling' },
  { id: 'loanword', name: ALL_CHECK_EXPORT_SHEET_NAMES.loanword, kind: 'spelling' },
  { id: 'caution', name: ALL_CHECK_EXPORT_SHEET_NAMES.caution, kind: 'spelling' },
  { id: 'auxiliary', name: ALL_CHECK_EXPORT_SHEET_NAMES.auxiliary, kind: 'consistency' },
  { id: 'unify', name: ALL_CHECK_EXPORT_SHEET_NAMES.unify, kind: 'consistency' },
];

export const EMPTY_EXPORT_FINDING_LABEL = '발견 없음';

/**
 * @param {import('exceljs').Worksheet} ws
 * @param {number} humanColCount
 * @param {number} lastDataRow
 */
function applyHumanAutoFilter(ws, humanColCount, lastDataRow) {
  const endRow = Math.max(Number(lastDataRow) || 3, 3);
  ws.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: endRow, column: humanColCount },
  };
}

/** 맞춤법 시트 — 구분·묶음·기준·설명 */
const SPELLING_REPEAT_HIDE_COLS = ['A', 'B', 'C', 'D'];
/** 표기 통일 시트 — 구분·기준·설명 */
const CONSISTENCY_REPEAT_HIDE_COLS = ['A', 'B', 'C'];

/**
 * 바로 윗행과 값이 같으면 글자색을 배경색과 같게(값은 그대로, 병합 없음).
 * 필터·정렬·행별 수정안·다시 올리기는 칸 값이 있어 그대로 동작한다.
 * @param {import('exceljs').Worksheet} ws
 * @param {string[]} cols
 * @param {number} startRow
 * @param {number} endRow
 * @param {string} hideArgb
 */
function applySameAsAboveHideFont(ws, cols, startRow, endRow, hideArgb) {
  if (endRow < startRow) return;
  cols.forEach((col, i) => {
    ws.addConditionalFormatting({
      ref: `${col}${startRow}:${col}${endRow}`,
      rules: [
        {
          type: 'expression',
          priority: i + 1,
          formulae: [
            `AND(${col}${startRow}=${col}${startRow - 1},SUBTOTAL(103,${col}${startRow - 1})=1)`,
          ],
          style: {
            font: { color: { argb: hideArgb } },
          },
        },
      ],
    });
  });
}

/**
 * 기준이 바뀌는 행 위에만 진한 가로선.
 * 같은 기준 안: 구분·묶음·기준·설명은 가로선 없음, 발견 문구·수정안·페이지는 옅은 가로선.
 * @param {import('exceljs').Worksheet} ws
 * @param {{
 *   startRow: number,
 *   endRow: number,
 *   criterionCol: number,
 *   hideCols: number[],
 *   findingCols: number[],
 * }} spec
 */
function applyCriterionGroupBorders(ws, spec) {
  const { startRow, endRow, criterionCol, hideCols, findingCols } = spec;
  if (endRow < startRow) return;
  const finding = new Set(findingCols);
  const lastCol = Math.max(0, ...hideCols, ...findingCols);
  for (let r = startRow; r <= endRow; r++) {
    const prev =
      r === startRow ? null : String(ws.getCell(r - 1, criterionCol).value ?? '');
    const cur = String(ws.getCell(r, criterionCol).value ?? '');
    const criterionChanged = prev === null || prev !== cur;
    const isLast = r === endRow;
    for (let c = 1; c <= lastCol; c++) {
      const inFinding = finding.has(c);
      const top = criterionChanged ? DARK_HLINE : inFinding ? LIGHT_HLINE : undefined;
      const bottom = isLast ? DARK_HLINE : undefined;
      ws.getCell(r, c).border = {
        top,
        bottom,
        left: VERT,
        right: VERT,
      };
    }
  }
}

/**
 * @param {import('exceljs').Worksheet} ws
 * @param {number} colCount
 * @param {number} excelRowNum
 * @param {string} bg
 */
function writeEmptyFindingRow(ws, colCount, excelRowNum, bg, humanColCount) {
  const row = ws.getRow(excelRowNum);
  const label = row.getCell(1);
  label.value = EMPTY_EXPORT_FINDING_LABEL;
  for (let i = 1; i <= colCount; i++) {
    applyStyle(row.getCell(i), {
      bg,
      hAlign: 'left',
      vAlign: 'top',
      wrap: i <= humanColCount,
    });
  }
}

/**
 * @param {SpellingExportRow[] | null | undefined} rows
 */
function partitionSpellingRowsForAllCheck(rows) {
  /** @type {SpellingExportRow[]} */
  const spelling = [];
  /** @type {SpellingExportRow[]} */
  const loanword = [];
  /** @type {SpellingExportRow[]} */
  const caution = [];
  for (const row of rows ?? []) {
    if (
      row.category === EXPORT_CATEGORY_CAUTION ||
      row.category === '편집자 검토 필요'
    ) {
      caution.push(row);
    }
    else if (row.category === '외래어 표기') loanword.push(row);
    else spelling.push(row);
  }
  return { spelling, loanword, caution };
}

/**
 * 시트 2행 N기준 — 기준 열(label) 고유 수.
 * @param {Array<{ label?: string }> | null | undefined} rows
 */
function uniqueCriteriaCount(rows) {
  const keys = new Set();
  for (const row of rows ?? []) {
    const key = String(row.label ?? '').trim();
    if (key) keys.add(key);
  }
  return keys.size;
}

/**
 * @param {ConsistencyExportModel | null | undefined} model
 */
function partitionConsistencyRowsForAllCheck(model) {
  /** @type {ConsistencyExportRow[]} */
  const auxiliary = [];
  /** @type {ConsistencyExportRow[]} */
  const unify = [...(model?.recommend?.rows ?? [])];
  for (const row of model?.rows ?? []) {
    if (
      row.isAuxiliary ||
      row.category === AUXILIARY_EXPORT_CATEGORY ||
      row.category === '본용언+보조용언'
    ) {
      auxiliary.push(row);
    } else if (
      row.category === EXPORT_CATEGORY_UNIFY ||
      row.category === UNIFY_FEATURE_LABEL ||
      row.category === UNIFY_CANDIDATE_EXPORT_CATEGORY
    ) {
      unify.push(row);
    }
  }
  return { auxiliary, unify };
}

// ── 셀 스타일·레이블 ──────────────────────────────────────────────

function applyStyle(cell, {
  bg,
  fg = 'FF000000',
  bold = false,
  size = 10,
  hAlign = 'left',
  vAlign = 'center',
  wrap = false,
  border = CELL_BORDER,
}) {
  cell.font = { name: 'Arial', size, bold, color: { argb: fg } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.alignment = { horizontal: hAlign, vertical: vAlign, wrapText: wrap };
  if (border) cell.border = border;
}

function getEntryLabel(group, source) {
  if (source === 'spelling') {
    if (group.category === 'caution') return cautionResultChipLabel(group);
    if (group.label) return group.label;
    const first = group.instances?.[0];
    return first ? `${first.matchedText} → ${first.suggestedText}` : '';
  }
  return group.label;
}

function isHomophoneCautionExportGroup(group) {
  return (
    group?.category === 'caution' &&
    String(group.dividerLabel ?? '').trim() === HOMOPHONE_CAUTION_EXPORT_FOLDER
  );
}

function isUnlistedCompoundCautionExportGroup(group) {
  if (group?.category !== 'caution') return false;
  if (group.unlistedCompoundNoun === true) return true;
  if (String(group.dividerGroup ?? '') === 'unlisted-compound') return true;
  const id = String(group.cautionId ?? '');
  if (
    id === UNLISTED_COMPOUND_NOUN_CAUTION_ID ||
    id.startsWith(`${UNLISTED_COMPOUND_NOUN_CAUTION_ID}:`)
  ) {
    return true;
  }
  return String(group.tip ?? '').trim() === UNLISTED_COMPOUND_NOUN_CAUTION_TIP;
}

function unlistedCompoundExportSuggestion(inst, group, stem) {
  const pairFind = String(inst?.pairFind ?? '').trim();
  if (pairFind) return pairFind;
  const find = String(group?.find ?? '').trim();
  if (/\s/.test(find)) return find;
  const label = String(group?.label ?? '');
  const comma = label.lastIndexOf(', ');
  if (comma > 0) {
    const head = label.slice(0, comma).trim();
    if (/\s/.test(head)) return head;
  }
  const split = pickUnlistedCompoundSplit(stem);
  return split ? `${split.left} ${split.right}` : '';
}

/**
 * @param {unknown[]} pageNums
 * @param {number} count
 * @param {(systemPage: number) => string} [formatPageLabel]
 */
function formatHomophoneCautionPageText(pageNums, count, formatPageLabel) {
  const seen = new Set();
  const unique = [];
  for (const raw of pageNums) {
    const n = Number(raw);
    if (!Number.isFinite(n) || seen.has(n)) continue;
    seen.add(n);
    unique.push(n);
  }
  unique.sort((a, b) => a - b);
  const labels = unique.map((n) => {
    let label = formatPageLabel
      ? String(formatPageLabel(n) ?? '').trim()
      : String(n);
    if (!label) label = String(n);
    return label.replace(/P$/i, '');
  });
  const pages = labels.join(', ');
  return pages ? `${pages} (${count}건)` : `(${count}건)`;
}

/**
 * @param {{ text: string, strike?: boolean }[]} pageRuns
 * @returns {string}
 */
function pageRunsToPlainText(pageRuns) {
  return pageRuns.map((r) => r.text).join('');
}

/**
 * @param {{ text: string, strike?: boolean }[]} pageRuns
 */
function pageRunsToExcelRichText(pageRuns) {
  return pageRuns.map((run) => {
    if (run.strike == null) {
      return { text: run.text };
    }
    return {
      text: run.text,
      font: {
        name: 'Arial',
        size: 10,
        strike: Boolean(run.strike),
        color: { argb: run.strike ? 'FF999999' : 'FF000000' },
      },
    };
  });
}

/**
 * 기준란에 적힌 표면형(한 번, 한번 / 같이 …) — 페이지 열에 문구를 붙일지 판단용.
 * @param {object} group
 * @returns {Set<string>}
 */
function spellingCriteriaSurfaceForms(group) {
  /** @type {Set<string>} */
  const forms = new Set();
  const add = (raw) => {
    const n = String(raw ?? '')
      .replace(/\s+/g, '')
      .trim();
    if (n.length >= 1) forms.add(n);
  };
  const pushParts = (raw) => {
    const base = String(raw ?? '')
      .replace(/→.*$/u, '')
      .replace(/（[^）]*）|\([^)]*\)/gu, ' ');
    for (const part of base.split(/[,|·/]/u)) {
      const cleaned = part.replace(/[\\^$*+?()[\]{}|]/g, '').trim();
      if (cleaned) add(cleaned);
    }
  };
  pushParts(group?.find);
  pushParts(group?.replace);
  pushParts(group?.label);
  return forms;
}

/**
 * @param {string} matchedText
 * @param {Set<string>} forms
 */
function matchedTextNeedsPageAnnotation(matchedText, forms) {
  const mt = String(matchedText ?? '').trim();
  if (!mt) return false;
  const n = mt.replace(/\s+/g, '');
  if (!n) return false;
  if (forms.has(n)) return false;
  return true;
}

/**
 * @param {ReturnType<typeof buildInstancePills>} pills
 * @param {(systemPage: number) => string} formatPageLabel
 * @param {string} source
 * @param {object} group
 * @param {(source: string, group: object, inst: object) => boolean} [isInstanceVisible]
 * @param {{ annotateDistinctMatchedText?: boolean }} [options]
 * @returns {{ text: string, strike?: boolean }[]}
 */
function buildPageRuns(
  pills,
  formatPageLabel,
  source,
  group,
  isInstanceVisible,
  options = {},
) {
  const annotate = Boolean(options.annotateDistinctMatchedText);
  const forms = annotate ? spellingCriteriaSurfaceForms(group) : null;

  /** @type {{ label: string, strike: boolean, annotated: boolean }[]} */
  const items = [];
  for (const { inst, indexOnPage, totalOnPage } of pills) {
    const pageLabel = formatPageLabel(inst.pageNum);
    const fragment = totalOnPage > 1 ? ` ${indexOnPage}/${totalOnPage}` : '';
    const pagePart = `${pageLabel}${fragment}`;
    const mt = String(inst.matchedText ?? '').trim();
    const annotated =
      annotate && forms != null && matchedTextNeedsPageAnnotation(mt, forms);
    const label = annotated ? `${mt} ${pagePart}` : pagePart;
    const hidden = isInstanceVisible ? !isInstanceVisible(source, group, inst) : false;
    items.push({ label, strike: hidden, annotated });
  }

  const sep = items.some((it) => it.annotated) ? ', ' : '  ';
  /** @type {{ text: string, strike?: boolean }[]} */
  const runs = [];
  for (let i = 0; i < items.length; i++) {
    if (i > 0) runs.push({ text: sep });
    runs.push({ text: items[i].label, strike: items[i].strike });
  }
  return runs;
}


/**
 * @param {BlobPart} buffer
 * @param {string} filename
 */
export function downloadXlsxBuffer(buffer, filename) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // 클릭 직후 즉시 revoke하면 큰 xlsx에서 브라우저가 다운로드를 취소하는 경우가 있음
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ── 맞춤법 조판 ───────────────────────────────────────────────────

/**
 * @typedef {{
 *   category: string,
 *   groupLabel: string,
 *   dividerGroupKey: string,
 *   label: string,
 *   tip: string,
 *   matchedText: string,
 *   suggestedText: string,
 *   pageText: string,
 *   pageStrike: boolean,
 *   isCaution: boolean,
 *   pagesHidden: boolean,
 *   rowId?: string,
 *   pageNum?: number | '',
 *   start?: number | '',
 *   end?: number | '',
 *   pdfName?: string,
 *   pdfPages?: number | '',
 *   pageFp?: string,
 * }} SpellingExportRow
 */

/**
 * @param {object} options
 * @returns {{
 *   pdfName: string,
 *   pdfPages: number | '',
 *   pageFpByNum: Map<number, string>,
 * }}
 */
function exportPdfMetaFromOptions(options = {}) {
  const pdfName = String(options.pdfFileName ?? options.pdfName ?? '').trim();
  const pagesRaw = options.pdfPages ?? options.numPages;
  const pdfPages =
    pagesRaw === '' || pagesRaw == null || !Number.isFinite(Number(pagesRaw))
      ? ''
      : Number(pagesRaw);
  const pageFpByNum =
    options.pageFpByNum instanceof Map
      ? options.pageFpByNum
      : buildPageFingerprintMap(options.pageTexts);
  return { pdfName, pdfPages, pageFpByNum };
}

/**
 * @param {SpellingExportRow | object} row
 * @param {ReturnType<typeof buildMachineExportFields>} machine
 */
function withMachineFields(row, machine) {
  return {
    ...row,
    rowId: machine.rowId,
    pageNum: machine.pageNum,
    start: machine.start,
    end: machine.end,
    pdfName: machine.pdfName,
    pdfPages: machine.pdfPages,
    pageFp: machine.pageFp,
  };
}

/**
 * @param {import('../lib/ruleEngine.js').MatchInstance} inst
 * @param {number} indexOnPage
 * @param {number} totalOnPage
 * @param {(systemPage: number) => string} formatPageLabel
 */
function formatInstancePageText(inst, indexOnPage, totalOnPage, formatPageLabel) {
  let pageLabel = formatPageLabel
    ? String(formatPageLabel(inst.pageNum) ?? '').trim()
    : `${inst.pageNum}P`;
  if (!pageLabel) pageLabel = `${inst.pageNum}P`;
  else if (!/P$/i.test(pageLabel)) pageLabel = `${pageLabel}P`;
  const fragment = totalOnPage > 1 ? ` ${indexOnPage}/${totalOnPage}` : '';
  return `${pageLabel}${fragment}`;
}

/**
 * @typedef {{
 *   kind: 'spelling',
 *   sheetName: string,
 *   filename: string,
 *   summaryLine: string,
 *   summary: {
 *     cautionCriteriaCount: number,
 *     cautionFindingsCount: number,
 *     builtinCriteriaCount: number,
 *     builtinFindingsCount: number,
 *     totalFindings: number,
 *     cautionSelected: boolean,
 *     builtinSelected: boolean,
 *   },
 *   rows: SpellingExportRow[],
 * }} SpellingExportModel
 */

/**
 * 화면/세션 → 순수 JSON 조판 (ExcelJS 없음).
 * @param {{
 *   entries: {group: import('../lib/ruleEngine.js').GroupedResult, source: string}[],
 *   formatPageLabel: (systemPage: number) => string,
 *   isInstanceVisible: (source: string, group: object, inst: object) => boolean,
 *   groupVisibilityMode: (source: string, group: object) => 'visible' | 'partial' | 'hidden',
 *   visibleInstanceCount: (source: string, group: object) => number,
 *   cautionCriteriaCount: number,
 *   cautionFindingsCount: number,
 *   builtinCriteriaCount: number,
 *   builtinFindingsCount: number,
 *   totalFindings: number,
 *   cautionSelected?: boolean,
 *   builtinSelected?: boolean,
 *   filename?: string,
 * }} options
 * @returns {SpellingExportModel}
 */
/**
 * 발견 앞뒤 10자 문맥. 줄바꿈은 ⏎로 표시.
 * @param {string | undefined} pageText
 * @param {unknown} index
 * @param {string} matchedText
 */
export function buildExportContextSnippet(pageText, index, matchedText) {
  const text = String(pageText ?? '');
  const start = Number(index);
  if (!text || !Number.isFinite(start) || start < 0 || start >= text.length) {
    return '';
  }
  const len = Math.max(String(matchedText ?? '').length, 1);
  let rawEnd = start;
  let seen = 0;
  while (rawEnd < text.length && seen < len) {
    if (text[rawEnd] !== '\n' && text[rawEnd] !== '\r') seen += 1;
    rawEnd += 1;
  }
  const from = Math.max(0, start - 10);
  const to = Math.min(text.length, rawEnd + 10);
  return text.slice(from, to).replace(/\r\n|\r|\n/g, '⏎');
}

/** @param {Array<{ pageNum?: number, text?: string }> | undefined} pageTexts */
function buildPageTextMap(pageTexts) {
  const map = new Map();
  for (const p of pageTexts ?? []) {
    if (p && p.pageNum != null) map.set(p.pageNum, String(p.text ?? ''));
  }
  return map;
}

/**
 * @param {Parameters<typeof buildSpellingExportModel>[0]} options
 */
export function buildSpellingExportModel(options) {
  const pageTextByNum = buildPageTextMap(options?.pageTexts);
  const {
    entries,
    formatPageLabel,
    isInstanceVisible,
    groupVisibilityMode,
    visibleInstanceCount,
    cautionCriteriaCount,
    cautionFindingsCount,
    builtinCriteriaCount,
    builtinFindingsCount,
    totalFindings,
    cautionSelected = true,
    builtinSelected = true,
    filename = '맞춤법_검사결과.xlsx',
  } = options;
  const { pdfName, pdfPages, pageFpByNum } = exportPdfMetaFromOptions(options);
  const summary = {
    cautionCriteriaCount,
    cautionFindingsCount,
    builtinCriteriaCount,
    builtinFindingsCount,
    totalFindings,
    cautionSelected,
    builtinSelected,
  };
  const orderedEntries = orderSpellingEntriesLikeResultsPanel(entries ?? []);
  /** @type {SpellingExportRow[]} */
  const rows = [];
  // visibleInstanceCount는 요약 줄용으로 호출부에서 이미 집계됨 — 건별 행에서는 pills만 씀
  void visibleInstanceCount;

  for (const { group, source } of orderedEntries) {
    if (group.category === 'manuscript-search') {
      const hasReplace = (group.instances ?? []).some((inst) =>
        String(inst.suggestedText ?? inst.replace ?? group.replace ?? '').trim(),
      );
      if (!hasReplace) continue;
    }
    const isCaution = group.category === 'caution';
    const isLoanword = group.category === 'loanword';
    const isManual = group.category === 'manual';
    const isSpacing = String(group.category ?? '').startsWith('spacing:');
    const category = isCaution
      ? EXPORT_CATEGORY_CAUTION
      : isLoanword
        ? '외래어 표기'
        : isManual
          ? '텍스트 수정'
          : isSpacing
            ? '띄어쓰기'
            : '맞춤법 규칙';
    const tipText =
      (group.tip || '').trim() ||
      (source === 'spelling' && !isCaution && !isSpacing && !isManual
        ? getBuiltInTip(group.find, group.replace, group.spellingRuleId) || ''
        : '');
    const visMode = groupVisibilityMode ? groupVisibilityMode(source, group) : 'visible';
    if (visMode === 'hidden') continue;
    const criteriaLabel = getEntryLabel(group, source);
    const pills = buildInstancePills(group.instances ?? []);
    const fallbackSuggested = String(group.replace ?? '').trim();
    const sourceKey = `${category}|${criteriaLabel}|${group.cautionId ?? group.find ?? ''}`;
    const pushInstanceRow = (inst, pageText, overrides = {}) => {
      const matchedText =
        overrides.matchedText ?? String(inst.matchedText ?? '').trim();
      const suggestedText =
        overrides.suggestedText !== undefined
          ? overrides.suggestedText
          : isCaution
            ? ''
            : String(inst.suggestedText ?? fallbackSuggested).trim();
      const contextMatched = String(inst.matchedText ?? '').trim() || matchedText;
      const machine = buildMachineExportFields({
        inst,
        sourceKey,
        pdfName,
        pdfPages,
        pageFpByNum,
      });
      rows.push(
        withMachineFields(
          {
            category,
            groupLabel: group.dividerLabel || '-',
            dividerGroupKey: String(group.dividerGroup ?? ''),
            label: criteriaLabel,
            tip: tipText,
            matchedText,
            suggestedText,
            pageText,
            contextText: buildExportContextSnippet(
              pageTextByNum.get(inst.pageNum),
              inst.index,
              contextMatched,
            ),
            pageStrike: false,
            isCaution,
            pagesHidden: false,
          },
          machine,
        ),
      );
    };

    if (isHomophoneCautionExportGroup(group)) {
      /** @type {Map<string, { inst: object, pageNums: unknown[] }>} */
      const buckets = new Map();
      for (const { inst } of pills) {
        if (isInstanceVisible && !isInstanceVisible(source, group, inst)) continue;
        const matchedText = String(inst.matchedText ?? '').trim();
        const key = `${criteriaLabel}\0${matchedText}`;
        const bucket = buckets.get(key);
        if (!bucket) {
          buckets.set(key, { inst, pageNums: [inst.pageNum] });
        } else {
          bucket.pageNums.push(inst.pageNum);
        }
      }
      for (const bucket of buckets.values()) {
        pushInstanceRow(
          bucket.inst,
          formatHomophoneCautionPageText(
            bucket.pageNums,
            bucket.pageNums.length,
            formatPageLabel,
          ),
        );
      }
      continue;
    }

    if (isUnlistedCompoundCautionExportGroup(group)) {
      /** @type {Map<string, { inst: object, pageNums: unknown[], suggestedText: string }>} */
      const buckets = new Map();
      for (const { inst } of pills) {
        if (isInstanceVisible && !isInstanceVisible(source, group, inst)) continue;
        const stem =
          String(inst.pairReplace ?? '').trim() ||
          unlistedCompoundStemOf(inst.matchedText);
        if (!stem) continue;
        const bucket = buckets.get(stem);
        if (!bucket) {
          buckets.set(stem, {
            inst,
            pageNums: [inst.pageNum],
            suggestedText: unlistedCompoundExportSuggestion(inst, group, stem),
          });
        } else {
          bucket.pageNums.push(inst.pageNum);
        }
      }
      for (const [stem, bucket] of buckets) {
        pushInstanceRow(
          bucket.inst,
          formatHomophoneCautionPageText(
            bucket.pageNums,
            bucket.pageNums.length,
            formatPageLabel,
          ),
          { matchedText: stem, suggestedText: bucket.suggestedText },
        );
      }
      continue;
    }

    for (const { inst, indexOnPage, totalOnPage } of pills) {
      if (isInstanceVisible && !isInstanceVisible(source, group, inst)) continue;
      pushInstanceRow(
        inst,
        formatInstancePageText(inst, indexOnPage, totalOnPage, formatPageLabel),
      );
    }
  }

  return {
    kind: 'spelling',
    sheetName: '맞춤법 확인',
    filename,
    summaryLine: formatSpellingExcelSummaryLine(summary),
    summary,
    rows,
  };
}

/**
 * 허브에 저장된 옛 집계형 행도 건별 스키마로 맞춰 다시 내려받게 한다.
 * @param {object} row
 * @returns {SpellingExportRow}
 */
function emptyMachineFields() {
  return {
    rowId: '',
    pageNum: /** @type {number | ''} */ (''),
    start: /** @type {number | ''} */ (''),
    end: /** @type {number | ''} */ (''),
    pdfName: '',
    pdfPages: /** @type {number | ''} */ (''),
    pageFp: '',
  };
}

function normalizeSpellingExportRow(row) {
  if (row && typeof row.matchedText === 'string' && 'pageText' in row) {
    return /** @type {SpellingExportRow} */ ({
      ...emptyMachineFields(),
      ...row,
      rowId: String(row.rowId ?? ''),
      pageNum: row.pageNum ?? '',
      start: row.start ?? '',
      end: row.end ?? '',
      pdfName: String(row.pdfName ?? ''),
      pdfPages: row.pdfPages ?? '',
      pageFp: String(row.pageFp ?? ''),
    });
  }
  const pageRuns = Array.isArray(row?.pageRuns) ? row.pageRuns : [];
  return {
    category: String(row?.category ?? ''),
    groupLabel: String(row?.groupLabel ?? '-'),
    dividerGroupKey: String(row?.dividerGroupKey ?? ''),
    label: String(row?.label ?? ''),
    tip: String(row?.tip ?? ''),
    matchedText: String(row?.label ?? ''),
    suggestedText: '',
    pageText: pageRunsToPlainText(pageRuns),
    pageStrike: false,
    isCaution: Boolean(row?.isCaution),
    pagesHidden: Boolean(row?.pagesHidden),
    ...emptyMachineFields(),
  };
}

/**
 * @param {import('exceljs').Worksheet} ws
 * @param {number} colCount
 * @param {string} summaryLine
 * @param {number} humanColCount ①~③=7(A:G), ④·⑤=6(A:F)
 */
function writeExportGuideRows(ws, colCount, summaryLine, humanColCount) {
  const lastCol = colCount;
  const guideFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF9C4' } };
  const summaryFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFFFF' },
  };
  const mergeEnd = humanColCount;
  ws.mergeCells(1, 1, 1, mergeEnd);
  ws.mergeCells(2, 1, 2, mergeEnd);

  const guideCell = ws.getCell('A1');
  guideCell.value = { richText: EXCEL_CLIP_GUIDE_RICHTEXT };
  guideCell.fill = guideFill;
  guideCell.alignment = { horizontal: 'left', vertical: 'center', wrapText: false };
  guideCell.border = CELL_BORDER;
  for (let c = mergeEnd + 1; c <= lastCol; c++) {
    const cell = ws.getCell(1, c);
    cell.fill = guideFill;
    cell.border = CELL_BORDER;
  }

  const summaryCell = ws.getCell('A2');
  summaryCell.value = summaryLine;
  summaryCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF000000' } };
  summaryCell.fill = summaryFill;
  summaryCell.alignment = { horizontal: 'left', vertical: 'center', indent: 1, wrapText: false };
  summaryCell.border = CELL_BORDER;
  for (let c = mergeEnd + 1; c <= lastCol; c++) {
    const cell = ws.getCell(2, c);
    cell.fill = summaryFill;
    cell.border = CELL_BORDER;
  }
}

/** @param {import('exceljs').Worksheet} ws @param {number[]} widths */
function applyExportColumnWidths(ws, widths) {
  for (let i = 0; i < widths.length; i++) {
    ws.getColumn(i + 1).width = widths[i];
  }
}

/**
 * @param {import('exceljs').Row} headerRow
 * @param {string[]} humanHeaders
 */
function writeExportHeaderRow(headerRow, humanHeaders) {
  humanHeaders.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    applyStyle(cell, { bg: HEADER_BG, fg: HEADER_FG, bold: true, hAlign: 'center' });
  });
  MACHINE_COL_HEADERS.forEach((h, i) => {
    const cell = headerRow.getCell(humanHeaders.length + i + 1);
    cell.value = h;
    applyStyle(cell, {
      bg: MACHINE_HEADER_BG,
      fg: HEADER_FG,
      bold: true,
      hAlign: 'center',
      size: 8,
    });
  });
  headerRow.height = 34;
}

/**
 * @param {import('exceljs').Row} row
 * @param {number} startCol
 * @param {object} rowData
 * @param {string} bg
 */
function writeMachineExportCells(row, startCol, rowData, bg) {
  const values = [
    rowData.rowId ?? '',
    rowData.pageNum ?? '',
    rowData.start ?? '',
    rowData.end ?? '',
    rowData.pdfName ?? '',
    rowData.pdfPages ?? '',
    rowData.pageFp ?? '',
  ];
  values.forEach((value, i) => {
    const cell = row.getCell(startCol + i);
    if (typeof value === 'number') {
      cell.value = value;
    } else {
      setExcelTextCell(cell, value);
    }
    applyStyle(cell, { bg, hAlign: 'left', vAlign: 'top', wrap: false, size: 9 });
  });
}

/**
 * @param {object} row
 * @returns {ConsistencyExportRow}
 */
function normalizeConsistencyExportRow(row) {
  if (row && typeof row.matchedText === 'string' && 'pageText' in row) {
    return /** @type {ConsistencyExportRow} */ ({
      ...emptyMachineFields(),
      ...row,
      suggestedText: String(row.suggestedText ?? ''),
      verbPairText: String(row.verbPairText ?? ''),
      rowId: String(row.rowId ?? ''),
      pageNum: row.pageNum ?? '',
      start: row.start ?? '',
      end: row.end ?? '',
      pdfName: String(row.pdfName ?? ''),
      pdfPages: row.pdfPages ?? '',
      pageFp: String(row.pageFp ?? ''),
    });
  }
  const pageRuns = Array.isArray(row?.pageRuns) ? row.pageRuns : [];
  return {
    category: String(row?.category ?? ''),
    label: String(row?.label ?? ''),
    tip: String(row?.tip ?? ''),
    matchedText: String(row?.label ?? ''),
    suggestedText: '',
    verbPairText: '',
    pageText: pageRunsToPlainText(pageRuns),
    pageStrike: false,
    isAuxiliary: Boolean(row?.isAuxiliary),
    pagesHidden: Boolean(row?.pagesHidden),
    ...emptyMachineFields(),
  };
}

/**
 * 조판 모델 → ExcelJS workbook buffer.
 * @param {SpellingExportModel} model
 * @returns {Promise<ArrayBuffer>}
 */
export async function writeSpellingWorkbook(model) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = '인디야';
  addSpellingWorksheet(wb, model);
  return wb.xlsx.writeBuffer();
}

/**
 * 맞춤법 시트 한 장을 워크북에 추가한다.
 * @param {import('exceljs').Workbook} wb
 * @param {SpellingExportModel} model
 */
function addSpellingWorksheet(wb, model) {
  const ws = wb.addWorksheet(model.sheetName || '맞춤법 확인');
  const colCount = SPELLING_HUMAN_HEADERS.length + MACHINE_COL_HEADERS.length;

  ws.columns = [...SPELLING_HUMAN_COL_WIDTHS, ...MACHINE_COL_WIDTHS].map(
    (width) => ({ width }),
  );

  writeExportGuideRows(
    ws,
    colCount,
    model.summaryLine || '',
    SPELLING_HUMAN_HEADERS.length,
  );
  writeExportHeaderRow(ws.getRow(3), SPELLING_HUMAN_HEADERS);

  const rows = (model.rows ?? []).map(normalizeSpellingExportRow);

  for (let i = 0; i < rows.length; i++) {
    const excelRowNum = i + 4;
    const rowData = rows[i];
    const bg = rowData.isCaution ? CAUTION_BG : BUILTIN_BG;
    const row = ws.getRow(excelRowNum);

    const catCell = row.getCell(1);
    catCell.value = rowData.category;
    applyStyle(catCell, { bg, hAlign: 'center', vAlign: 'top', wrap: true, border: null });

    const groupCell = row.getCell(2);
    groupCell.value = rowData.groupLabel;
    applyStyle(groupCell, { bg, hAlign: 'center', vAlign: 'top', wrap: true, border: null });

    const labelCell = row.getCell(3);
    labelCell.value = rowData.label;
    applyStyle(labelCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const tipCell = row.getCell(4);
    tipCell.value = rowData.tip;
    applyStyle(tipCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const matchCell = row.getCell(5);
    setExcelTextCell(matchCell, rowData.matchedText);
    applyStyle(matchCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const suggestCell = row.getCell(6);
    setExcelTextCell(suggestCell, rowData.suggestedText);
    applyStyle(suggestCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const pagesCell = row.getCell(7);
    pagesCell.value = rowData.pageText || '';
    applyStyle(pagesCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const contextCell = row.getCell(8);
    setExcelTextCell(contextCell, rowData.contextText || '');
    applyStyle(contextCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    writeMachineExportCells(row, SPELLING_HUMAN_HEADERS.length + 1, rowData, bg);
  }

  let lastDataRow = 3 + rows.length;
  if (rows.length === 0) {
    writeEmptyFindingRow(
      ws,
      colCount,
      4,
      BUILTIN_BG,
      SPELLING_HUMAN_HEADERS.length,
    );
    lastDataRow = 4;
  }
  applyHumanAutoFilter(ws, SPELLING_HUMAN_HEADERS.length, lastDataRow);
  const hideColor =
    rows.length > 0 && rows.every((r) => r.isCaution) ? CAUTION_BG : BUILTIN_BG;
  applySameAsAboveHideFont(
    ws,
    SPELLING_REPEAT_HIDE_COLS,
    4,
    lastDataRow,
    hideColor,
  );
  applyCriterionGroupBorders(ws, {
    startRow: 4,
    endRow: lastDataRow,
    criterionCol: 3,
    hideCols: [1, 2, 3, 4],
    findingCols: [5, 6, 7],
  });
  applyExportColumnWidths(ws, [...SPELLING_HUMAN_COL_WIDTHS, ...MACHINE_COL_WIDTHS]);
}

/**
 * @param {Parameters<typeof buildSpellingExportModel>[0]} options
 */
export async function exportSpellingResults(options) {
  const model = buildSpellingExportModel(options);
  const buffer = await writeSpellingWorkbook(model);
  downloadXlsxBuffer(buffer, model.filename);
  return model;
}

/**
 * 저장된 조판 모델만으로 엑셀 다운로드 (허브 재다운로드용).
 * @param {SpellingExportModel} model
 * @param {string} [filename]
 */
export async function downloadSpellingExportModel(model, filename) {
  const buffer = await writeSpellingWorkbook(model);
  downloadXlsxBuffer(buffer, filename || model.filename || '맞춤법_검사결과.xlsx');
}

// ── 일관성 조판 ───────────────────────────────────────────────────

/**
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 */
function consistencyCategoryOf(group, customRules = []) {
  if (isAuxiliaryResultPatternKind(group.patternKind)) {
    return AUXILIARY_EXPORT_CATEGORY;
  }
  if (group.patternKind === 'phrase-slot-find') {
    return '공통 항목 찾기';
  }
  if (isConsistencyUnifyResultGroup(customRules, group)) {
    return EXPORT_CATEGORY_UNIFY;
  }
  return LITERAL_FIND_FEATURE_LABEL;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {import('./ruleTypes.js').Rule[]} [customRules]
 */
function consistencyExportTip(group, customRules = []) {
  if (isConsistencyUnifyResultGroup(customRules, group)) {
    const pinned = getConsistencyUnifyPinnedTailWord(customRules);
    const tail = resolveConsistencyGroupTailWord(group);
    if (pinned && tail === pinned) {
      return UNIFY_PINNED_EXPORT_TIP;
    }
    return UNIFY_NEED_EXPORT_TIP;
  }
  return (group.tip || '').trim();
}

/**
 * 본용언+보조용언 설명란 — 발견 문구(쪽).
 * 예: 쉬어 가라고(1P), 되어 간다는(19P)
 * @param {import('./ruleEngine.js').GroupedResult} group
 * @param {string} source
 * @param {(systemPage: number) => string} formatPageLabel
 * @param {(source: string, group: object, inst: object) => boolean} [isInstanceVisible]
 * @returns {string}
 */
export function formatAuxiliaryExportExamples(
  group,
  source,
  formatPageLabel,
  isInstanceVisible,
) {
  /** @type {string[]} */
  const parts = [];
  for (const inst of group?.instances ?? []) {
    if (
      isInstanceVisible &&
      !isInstanceVisible(source, group, inst)
    ) {
      continue;
    }
    const text = String(inst.matchedText ?? '').trim();
    if (!text) continue;
    let page = formatPageLabel
      ? String(formatPageLabel(inst.pageNum) ?? '').trim()
      : `${inst.pageNum}P`;
    if (!page) page = `${inst.pageNum}P`;
    else if (!/P$/i.test(page)) page = `${page}P`;
    parts.push(`${text}(${page})`);
  }
  return parts.join(', ');
}

/**
 * @param {import('./ruleEngine.js').GroupedResult} group
 */
function consistencyEntryLabel(group) {
  if (isAuxiliaryResultPatternKind(group.patternKind)) {
    return group.tailWord
      ? formatAuxiliaryVerbResultLabel(group.tailWord, group.groupDisplayLabel)
      : group.groupDisplayLabel?.trim() || group.label || '';
  }
  return group.label || group.find || '';
}

/**
 * @typedef {{
 *   category: string,
 *   label: string,
 *   tip: string,
 *   matchedText: string,
 *   suggestedText: string,
 *   pageText: string,
 *   pageStrike: boolean,
 *   isAuxiliary: boolean,
 *   pagesHidden: boolean,
 *   verbPairText?: string,
 *   rowId?: string,
 *   pageNum?: number | '',
 *   start?: number | '',
 *   end?: number | '',
 *   pdfName?: string,
 *   pdfPages?: number | '',
 *   pageFp?: string,
 * }} ConsistencyExportRow
 */

/**
 * 합성어 표제어와 뜻이 갈려, 띄어 쓴 형태에 붙임 수정안을 채우지 않는 것.
 * 해보다는 사전에 「맞서 대들다」로만 올라 있어 「해 보다(시도)」와 다르다.
 */
const SPACED_COMPOUND_MEANING_CHECK = new Set(['해보다']);

/**
 * ④ 사전 등재 합성어 행의 엑셀 칸. 합성어가 아니면 null.
 * - 붙여 쓴 합성어: 기준 「합성어(붙여 씀)」, 수정안 없음.
 * - 띄어 쓴 합성어: 기준 「합성어일 수 있음(띄어 씀)」, 수정안은 붙인 꼴(뜻이 갈리는 표제어는 비움).
 * @param {object} inst
 * @returns {{ lemma: string, tip: string, suggested: string } | null}
 */
export function auxDictSolidExportFields(inst) {
  if (!isAuxiliaryDictSolidInstance(inst)) return null;
  const lemma = auxiliaryDictEntryLemma(inst?.tip);
  const dictTip = String(inst?.tip ?? '').trim();
  if (isAuxiliaryGluedDictSolidInstance(inst)) {
    return {
      lemma,
      tip: ['합성어(붙여 씀)', dictTip].filter(Boolean).join(' · '),
      suggested: '',
    };
  }
  const check = SPACED_COMPOUND_MEANING_CHECK.has(lemma);
  return {
    lemma,
    tip: [
      check ? '합성어일 수 있음(띄어 씀 · 뜻 확인)' : '합성어일 수 있음(띄어 씀)',
      dictTip,
      '보조용언 뜻이면 띄어 쓴 그대로 둠',
    ]
      .filter(Boolean)
      .join(' · '),
    suggested: check ? '' : String(inst?.suggestedText ?? '').trim(),
  };
}

/**
 * @param {object} inst
 */
function auxVerbPairTextForExport(inst) {
  const solid = auxDictSolidExportFields(inst);
  if (solid?.lemma) return solid.lemma;
  if (String(inst?.auxPairStatus ?? '') !== '확인') return '';
  const main = String(inst?.auxMainLemma ?? '').trim();
  const pair = String(inst?.auxPairLemma ?? '').trim();
  if (!main || !pair) return '';
  return `${main} + ${pair}`;
}

/**
 * 표기 통일 수정안 — 📌통일형만 채움. 나머지는 빈 칸.
 * @param {string} tipText
 * @param {object} group
 * @param {object} inst
 * @param {import('./ruleTypes.js').Rule[]} customRules
 */
function consistencySuggestedForExport(tipText, group, inst, customRules) {
  if (tipText !== UNIFY_PINNED_EXPORT_TIP) return '';
  const pinned = getConsistencyUnifyPinnedTailWord(customRules);
  return String(inst.suggestedText ?? pinned ?? group.replace ?? '').trim();
}

/**
 * @typedef {{
 *   sheetName: string,
 *   summaryLine: string,
 *   rows: ConsistencyExportRow[],
 * }} ConsistencyExportSheet
 */

/**
 * @typedef {{
 *   kind: 'consistency',
 *   sheetName: string,
 *   filename: string,
 *   summaryLine: string,
 *   summary: {
 *     literalCriteriaCount: number,
 *     literalFindingsCount: number,
 *     unifyCriteriaCount: number,
 *     unifyFindingsCount: number,
 *     commonStringCriteriaCount: number,
 *     commonStringFindingsCount: number,
 *     auxiliaryCriteriaCount: number,
 *     auxiliaryFindingsCount: number,
 *     totalFindings: number,
 *     literalSelected: boolean,
 *     unifySelected: boolean,
 *     commonStringSelected: boolean,
 *     auxiliarySelected: boolean,
 *   },
 *   rows: ConsistencyExportRow[],
 *   recommend: ConsistencyExportSheet | null,
 * }} ConsistencyExportModel
 */

/**
 * @param {number} itemCount
 * @param {number} findingsCount
 */
export function formatUnifyCandidateExcelSummaryLine(itemCount, findingsCount) {
  return `표기 통일 추천 ${itemCount}항목 전체 발견 ${findingsCount}`;
}

/**
 * @param {{
 *   entries: {group: import('./ruleEngine.js').GroupedResult, source: string}[],
 *   formatPageLabel: (systemPage: number) => string,
 *   isInstanceVisible: (source: string, group: object, inst: object) => boolean,
 *   groupVisibilityMode: (source: string, group: object) => 'visible' | 'partial' | 'hidden',
 *   visibleInstanceCount: (source: string, group: object) => number,
 *   literalCriteriaCount: number,
 *   literalFindingsCount: number,
 *   unifyCriteriaCount?: number,
 *   unifyFindingsCount?: number,
 *   commonStringCriteriaCount: number,
 *   commonStringFindingsCount: number,
 *   auxiliaryCriteriaCount: number,
 *   auxiliaryFindingsCount: number,
 *   totalFindings: number,
 *   literalSelected?: boolean,
 *   unifySelected?: boolean,
 *   commonStringSelected?: boolean,
 *   auxiliarySelected?: boolean,
 *   customRules?: import('./ruleTypes.js').Rule[],
 *   recommendEntries?: {group: import('./ruleEngine.js').GroupedResult, source: string}[],
 *   filename?: string,
 * }} options
 * @returns {ConsistencyExportModel}
 */
export function buildConsistencyExportModel(options) {
  const pageTextByNum = buildPageTextMap(options?.pageTexts);
  const {
    entries,
    formatPageLabel,
    isInstanceVisible,
    groupVisibilityMode,
    visibleInstanceCount,
    literalCriteriaCount,
    literalFindingsCount,
    unifyCriteriaCount = 0,
    unifyFindingsCount = 0,
    commonStringCriteriaCount,
    commonStringFindingsCount,
    auxiliaryCriteriaCount,
    auxiliaryFindingsCount,
    totalFindings,
    literalSelected = true,
    unifySelected = true,
    commonStringSelected = true,
    auxiliarySelected = true,
    customRules = [],
    recommendEntries = [],
    filename = '표기통일_검사결과.xlsx',
  } = options;
  const { pdfName, pdfPages, pageFpByNum } = exportPdfMetaFromOptions(options);
  const summary = {
    literalCriteriaCount,
    literalFindingsCount,
    unifyCriteriaCount,
    unifyFindingsCount,
    commonStringCriteriaCount,
    commonStringFindingsCount,
    auxiliaryCriteriaCount,
    auxiliaryFindingsCount,
    totalFindings,
    literalSelected,
    unifySelected,
    commonStringSelected,
    auxiliarySelected,
  };
  /** @type {ConsistencyExportRow[]} */
  const rows = [];
  void visibleInstanceCount;

  for (const { group, source } of entries ?? []) {
    const category = consistencyCategoryOf(group, customRules);
    const isAuxiliary = category === AUXILIARY_EXPORT_CATEGORY;
    const visMode = groupVisibilityMode ? groupVisibilityMode(source, group) : 'visible';
    if (visMode === 'hidden') continue;
    const tipText = consistencyExportTip(group, customRules);

    // 공통 항목 — 채워진 표기별로 기준을 나누고, 발견은 건별 행
    if (group.patternKind === 'phrase-slot-find') {
      const fills = groupPhraseSlotInstancesByFill(group.instances);
      for (const fill of fills) {
        const pills = buildInstancePills(fill.instances);
        const fillLabel = encodeSpacesVisible(fill.text);
        const sourceKey = `${category}|${fillLabel}`;
        for (const { inst, indexOnPage, totalOnPage } of pills) {
          if (isInstanceVisible && !isInstanceVisible(source, group, inst)) {
            continue;
          }
          const machine = buildMachineExportFields({
            inst,
            sourceKey,
            pdfName,
            pdfPages,
            pageFpByNum,
          });
          rows.push(
            withMachineFields(
              {
                category,
                label: fillLabel,
                tip: tipText,
                matchedText: String(inst.matchedText ?? fill.text ?? '').trim(),
                suggestedText: consistencySuggestedForExport(
                  tipText,
                  group,
                  inst,
                  customRules,
                ),
                pageText: formatInstancePageText(
                  inst,
                  indexOnPage,
                  totalOnPage,
                  formatPageLabel,
                ),
                contextText: buildExportContextSnippet(
                  pageTextByNum.get(inst.pageNum),
                  inst.index,
                  String(inst.matchedText ?? fill.text ?? '').trim(),
                ),
                pageStrike: false,
                isAuxiliary: false,
                pagesHidden: false,
              },
              machine,
            ),
          );
        }
      }
      continue;
    }

    const pills = buildInstancePills(group.instances ?? []);
    const criteriaLabel = consistencyEntryLabel(group);
    const sourceKey = `${category}|${criteriaLabel}`;
    const pushConsistencyInstance = (inst, pageText) => {
      const machine = buildMachineExportFields({
        inst,
        sourceKey,
        pdfName,
        pdfPages,
        pageFpByNum,
      });
      const solid = isAuxiliary ? auxDictSolidExportFields(inst) : null;
      rows.push(
        withMachineFields(
          {
            category,
            label: criteriaLabel,
            tip: solid?.tip || tipText,
            matchedText: String(inst.matchedText ?? '').trim(),
            suggestedText: solid
              ? solid.suggested
              : isAuxiliary
                ? String(inst.suggestedText ?? '').trim()
                : consistencySuggestedForExport(
                    tipText,
                    group,
                    inst,
                    customRules,
                  ),
            pageText,
            contextText: buildExportContextSnippet(
              pageTextByNum.get(inst.pageNum),
              inst.index,
              String(inst.matchedText ?? '').trim(),
            ),
            pageStrike: false,
            isAuxiliary,
            pagesHidden: false,
            ...(isAuxiliary
              ? { verbPairText: auxVerbPairTextForExport(inst) }
              : {}),
          },
          machine,
        ),
      );
    };

    if (isAuxiliary) {
      /** @type {Map<string, { inst: object, pageNums: unknown[] }>} */
      const buckets = new Map();
      for (const { inst } of pills) {
        if (isInstanceVisible && !isInstanceVisible(source, group, inst)) {
          continue;
        }
        const matchedText = String(inst.matchedText ?? '').trim();
        const key = `${criteriaLabel}\0${matchedText}`;
        const bucket = buckets.get(key);
        if (!bucket) {
          buckets.set(key, { inst, pageNums: [inst.pageNum] });
        } else {
          bucket.pageNums.push(inst.pageNum);
        }
      }
      for (const bucket of buckets.values()) {
        pushConsistencyInstance(
          bucket.inst,
          formatHomophoneCautionPageText(
            bucket.pageNums,
            bucket.pageNums.length,
            formatPageLabel,
          ),
        );
      }
      continue;
    }

    for (const { inst, indexOnPage, totalOnPage } of pills) {
      if (isInstanceVisible && !isInstanceVisible(source, group, inst)) continue;
      pushConsistencyInstance(
        inst,
        formatInstancePageText(inst, indexOnPage, totalOnPage, formatPageLabel),
      );
    }
  }

  /** @type {ConsistencyExportRow[]} */
  const recommendRows = [];
  let recommendCriteria = 0;
  let recommendFindings = 0;
  for (const { group, source } of recommendEntries ?? []) {
    if (!group?.instances?.length) continue;
    recommendCriteria += 1;
    const criteriaLabel =
      consistencyEntryLabel(group) || group.label || group.find || '';
    const tip = String(group.tip ?? '').trim();
    const pills = buildInstancePills(group.instances);
    const sourceKey = `${UNIFY_CANDIDATE_EXPORT_CATEGORY}|${criteriaLabel}`;
    for (const { inst, indexOnPage, totalOnPage } of pills) {
      recommendFindings += 1;
      const machine = buildMachineExportFields({
        inst,
        sourceKey,
        pdfName,
        pdfPages,
        pageFpByNum,
      });
      recommendRows.push(
        withMachineFields(
          {
            category: EXPORT_CATEGORY_UNIFY,
            label: criteriaLabel,
            tip,
            matchedText: String(inst.matchedText ?? '').trim(),
            suggestedText: '',
            pageText: formatInstancePageText(
              inst,
              indexOnPage,
              totalOnPage,
              formatPageLabel,
            ),
            contextText: buildExportContextSnippet(
              pageTextByNum.get(inst.pageNum),
              inst.index,
              String(inst.matchedText ?? '').trim(),
            ),
            pageStrike: false,
            isAuxiliary: false,
            pagesHidden: false,
          },
          machine,
        ),
      );
    }
  }

  /** @type {ConsistencyExportSheet | null} */
  const recommend =
    recommendRows.length > 0
      ? {
          sheetName: UNIFY_CANDIDATE_EXPORT_CATEGORY,
          summaryLine: formatUnifyCandidateExcelSummaryLine(
            recommendCriteria,
            recommendFindings,
          ),
          rows: recommendRows,
        }
      : null;

  return {
    kind: 'consistency',
    sheetName: '표기 통일 확인',
    filename,
    summaryLine: formatConsistencyExcelSummaryLine(summary),
    summary,
    rows,
    recommend,
  };
}

/**
 * @param {import('exceljs').Workbook} wb
 * @param {{
 *   sheetName: string,
 *   summaryLine: string,
 *   rows: ConsistencyExportRow[],
 *   verbPairColumn?: boolean,
 * }} sheet
 */
function addConsistencyWorksheet(wb, sheet) {
  const verbPair = sheet.verbPairColumn === true;
  const humanHeaders = verbPair
    ? AUXILIARY_HUMAN_HEADERS
    : CONSISTENCY_HUMAN_HEADERS;
  const humanWidths = verbPair
    ? AUXILIARY_HUMAN_COL_WIDTHS
    : CONSISTENCY_HUMAN_COL_WIDTHS;
  const humanCount = humanHeaders.length;
  const ws = wb.addWorksheet(sheet.sheetName || '표기 통일 확인');
  const colCount = humanCount + MACHINE_COL_HEADERS.length;

  ws.columns = [...humanWidths, ...MACHINE_COL_WIDTHS].map((width) => ({
    width,
  }));

  writeExportGuideRows(ws, colCount, sheet.summaryLine || '', humanCount);
  writeExportHeaderRow(ws.getRow(3), humanHeaders);

  const rows = (sheet.rows ?? []).map(normalizeConsistencyExportRow);

  for (let i = 0; i < rows.length; i++) {
    const excelRowNum = i + 4;
    const rowData = rows[i];
    const bg = rowData.isAuxiliary ? CAUTION_BG : BUILTIN_BG;
    const row = ws.getRow(excelRowNum);

    const catCell = row.getCell(1);
    catCell.value = rowData.category;
    applyStyle(catCell, { bg, hAlign: 'center', vAlign: 'top', wrap: true, border: null });

    const labelCell = row.getCell(2);
    labelCell.value = rowData.label;
    applyStyle(labelCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const tipCell = row.getCell(3);
    tipCell.value = rowData.tip;
    applyStyle(tipCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    const matchCell = row.getCell(4);
    setExcelTextCell(matchCell, rowData.matchedText);
    applyStyle(matchCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    let col = 5;
    if (verbPair) {
      const pairCell = row.getCell(col);
      setExcelTextCell(pairCell, rowData.verbPairText || '');
      applyStyle(pairCell, {
        bg,
        hAlign: 'left',
        vAlign: 'top',
        wrap: true,
        border: null,
      });
      col += 1;
    }

    const suggestCell = row.getCell(col);
    setExcelTextCell(suggestCell, rowData.suggestedText);
    applyStyle(suggestCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });
    col += 1;

    const pagesCell = row.getCell(col);
    pagesCell.value = rowData.pageText || '';
    applyStyle(pagesCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });
    col += 1;

    const contextCell = row.getCell(col);
    setExcelTextCell(contextCell, rowData.contextText || '');
    applyStyle(contextCell, { bg, hAlign: 'left', vAlign: 'top', wrap: true, border: null });

    writeMachineExportCells(row, humanCount + 1, rowData, bg);
  }

  let lastDataRow = 3 + rows.length;
  if (rows.length === 0) {
    writeEmptyFindingRow(ws, colCount, 4, BUILTIN_BG, humanCount);
    lastDataRow = 4;
  }
  applyHumanAutoFilter(ws, humanCount, lastDataRow);
  const hideColor =
    rows.length > 0 && rows.every((r) => r.isAuxiliary) ? CAUTION_BG : BUILTIN_BG;
  applySameAsAboveHideFont(
    ws,
    CONSISTENCY_REPEAT_HIDE_COLS,
    4,
    lastDataRow,
    hideColor,
  );
  const findingCols = verbPair ? [4, 5, 6, 7] : [4, 5, 6];
  applyCriterionGroupBorders(ws, {
    startRow: 4,
    endRow: lastDataRow,
    criterionCol: 2,
    hideCols: [1, 2, 3],
    findingCols,
  });
  applyExportColumnWidths(ws, [...humanWidths, ...MACHINE_COL_WIDTHS]);
}

/**
 * @param {ConsistencyExportModel} model
 * @returns {Promise<ArrayBuffer>}
 */
export async function writeConsistencyWorkbook(model) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = '인디야';
  addConsistencySheets(wb, model);
  return wb.xlsx.writeBuffer();
}

/**
 * 표기 통일 시트(추천·확인)를 워크북에 추가한다.
 * @param {import('exceljs').Workbook} wb
 * @param {ConsistencyExportModel} model
 */
function addConsistencySheets(wb, model) {
  const recommend = model.recommend;
  if (recommend?.rows?.length) {
    addConsistencyWorksheet(wb, {
      sheetName: recommend.sheetName || UNIFY_CANDIDATE_EXPORT_CATEGORY,
      summaryLine: recommend.summaryLine || '',
      rows: recommend.rows,
    });
  }

  if ((model.rows ?? []).length > 0) {
    addConsistencyWorksheet(wb, {
      sheetName: model.sheetName || '표기 통일 확인',
      summaryLine: model.summaryLine || '',
      rows: model.rows,
    });
  }

  // 둘 다 비면 빈 등록 시트라도 만들어 기존 호출처·스냅숏 재다운로드가 깨지지 않게 함
  if (wb.worksheets.length === 0) {
    addConsistencyWorksheet(wb, {
      sheetName: model.sheetName || '표기 통일 확인',
      summaryLine: model.summaryLine || '',
      rows: [],
    });
  }
}

/**
 * 맞춤법 시트 + 표기 통일 시트를 한 워크북에 담아 버퍼로 만든다.
 * ran이 있으면 ①~⑤ 중 이번 검수에 돌린 묶음만(0건이면 「발견 없음」).
 * @param {{
 *   spelling: SpellingExportModel,
 *   consistency?: ConsistencyExportModel | null,
 *   ran?: Partial<Record<'spelling' | 'loanword' | 'caution' | 'auxiliary' | 'unify', boolean>> | null,
 * }} parts
 * @returns {Promise<ArrayBuffer>}
 */
export async function writeCombinedWorkbook({
  spelling,
  consistency = null,
  ran = null,
}) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = '인디야';
  if (ran) {
    const spellParts = partitionSpellingRowsForAllCheck(spelling?.rows);
    const consParts = partitionConsistencyRowsForAllCheck(consistency);
    const byId = {
      spelling: spellParts.spelling,
      loanword: spellParts.loanword,
      caution: spellParts.caution,
      auxiliary: consParts.auxiliary,
      unify: consParts.unify,
    };
    for (const def of ALL_CHECK_EXPORT_SHEET_DEFS) {
      if (ran[def.id] !== true) continue;
      const rows = byId[def.id] ?? [];
      const summaryLine = formatAllCheckSheetSummaryLine(
        uniqueCriteriaCount(rows),
        rows.length,
      );
      if (def.kind === 'spelling') {
        addSpellingWorksheet(wb, {
          sheetName: def.name,
          summaryLine,
          rows,
        });
      } else {
        addConsistencyWorksheet(wb, {
          sheetName: def.name,
          summaryLine,
          rows,
          verbPairColumn: def.id === 'auxiliary',
        });
      }
    }
    return wb.xlsx.writeBuffer();
  }
  addSpellingWorksheet(wb, spelling);
  if (consistency) addConsistencySheets(wb, consistency);
  return wb.xlsx.writeBuffer();
}

/**
 * 맞춤법·표기 통일 결과를 한 xlsx로 내려받는다. 표기 통일 결과가 없으면 맞춤법 시트만 담는다.
 * 둘 다 비면 내려받지 않는다.
 * @param {{
 *   spellingOptions: Parameters<typeof buildSpellingExportModel>[0],
 *   consistencyOptions: Parameters<typeof buildConsistencyExportModel>[0],
 *   filename: string,
 * }} args
 * @returns {Promise<{ downloaded: boolean }>}
 */
export async function exportCombinedResults({
  spellingOptions,
  consistencyOptions,
  filename,
  ran,
}) {
  const spelling = buildSpellingExportModel(spellingOptions);
  const consistencyModel = buildConsistencyExportModel(consistencyOptions);
  if (ran) {
    const anyRan = ALL_CHECK_EXPORT_SHEET_DEFS.some((def) => ran[def.id] === true);
    if (!anyRan) return { downloaded: false };
    const buffer = await writeCombinedWorkbook({
      spelling,
      consistency: consistencyModel,
      ran,
    });
    downloadXlsxBuffer(buffer, filename);
    return { downloaded: true };
  }
  const hasConsistency =
    Boolean(consistencyModel.recommend?.rows?.length) ||
    (consistencyModel.rows ?? []).length > 0;
  const hasSpelling = (spelling.rows ?? []).length > 0;
  if (!hasSpelling && !hasConsistency) return { downloaded: false };
  const buffer = await writeCombinedWorkbook({
    spelling,
    consistency: hasConsistency ? consistencyModel : null,
  });
  downloadXlsxBuffer(buffer, filename);
  return { downloaded: true };
}

/**
 * @param {Parameters<typeof buildConsistencyExportModel>[0]} options
 */
export async function exportConsistencyResults(options) {
  const model = buildConsistencyExportModel(options);
  const hasRecommend = Boolean(model.recommend?.rows?.length);
  const hasRegistered = (model.rows ?? []).length > 0;
  if (!hasRecommend && !hasRegistered) {
    return model;
  }
  const buffer = await writeConsistencyWorkbook(model);
  downloadXlsxBuffer(buffer, model.filename);
  return model;
}

/**
 * @param {ConsistencyExportModel} model
 * @param {string} [filename]
 */
export async function downloadConsistencyExportModel(model, filename) {
  const buffer = await writeConsistencyWorkbook(model);
  downloadXlsxBuffer(buffer, filename || model.filename || '표기통일_검사결과.xlsx');
}
