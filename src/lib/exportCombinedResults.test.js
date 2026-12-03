import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildConsistencyExportModel,
  buildSpellingExportModel,
  writeCombinedWorkbook,
} from './exportResults.js';
import { proofreadExportLabelForKind } from './proofreadExportFilename.js';

const formatPageLabel = (n) => `${n}P`;
const alwaysVisible = () => true;
const allVisibleMode = () => 'visible';
const visibleCount = (_s, g) => g.instances.length;

function spellingModel() {
  const group = {
    category: 'builtin',
    find: '되요',
    replace: '돼요',
    label: '되요 → 돼요',
    tip: '',
    dividerGroup: 'g1',
    dividerLabel: '묶음A',
    instances: [{ pageNum: 1, matchedText: '되요', suggestedText: '돼요', start: 0, end: 2 }],
  };
  return buildSpellingExportModel({
    entries: [{ group, source: 'spelling' }],
    formatPageLabel,
    isInstanceVisible: alwaysVisible,
    groupVisibilityMode: allVisibleMode,
    visibleInstanceCount: visibleCount,
    builtinCriteriaCount: 1,
    builtinFindingsCount: 1,
    totalFindings: 1,
  });
}

function consistencyModel() {
  const group = {
    patternKind: 'literal',
    label: '컴퓨터',
    find: '컴퓨터',
    tip: '통일',
    instances: [{ pageNum: 3, matchedText: '컴퓨터', start: 0, end: 3 }],
  };
  return buildConsistencyExportModel({
    entries: [{ group, source: 'consistency' }],
    formatPageLabel,
    isInstanceVisible: alwaysVisible,
    groupVisibilityMode: allVisibleMode,
    visibleInstanceCount: visibleCount,
    literalCriteriaCount: 1,
    literalFindingsCount: 1,
    totalFindings: 1,
  });
}

async function sheetNamesOf(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb.worksheets.map((ws) => ws.name);
}

describe('맞춤법·표기 통일 합본 xlsx', () => {
  it('한 워크북에 맞춤법 시트를 먼저, 표기 통일 시트를 뒤에 둔다', async () => {
    const buffer = await writeCombinedWorkbook({
      spelling: spellingModel(),
      consistency: consistencyModel(),
    });
    expect(await sheetNamesOf(buffer)).toEqual(['맞춤법 확인', '표기 통일 확인']);
  });

  it('표기 통일 결과가 없으면 맞춤법 시트만 담는다', async () => {
    const buffer = await writeCombinedWorkbook({
      spelling: spellingModel(),
      consistency: null,
    });
    expect(await sheetNamesOf(buffer)).toEqual(['맞춤법 확인']);
  });

  it('합본 파일명 라벨은 검수결과다', () => {
    expect(proofreadExportLabelForKind('combined')).toBe('검수결과');
    expect(proofreadExportLabelForKind('spelling')).toBe('맞춤법검수');
    expect(proofreadExportLabelForKind('consistency')).toBe('표기통일검수');
  });

  it('instances가 없는 맞춤법 그룹도 엑셀 조판이 깨지지 않는다', () => {
    const model = buildSpellingExportModel({
      entries: [
        {
          group: {
            category: 'builtin',
            find: '되요',
            replace: '돼요',
          },
          source: 'spelling',
        },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      builtinCriteriaCount: 1,
      builtinFindingsCount: 0,
      totalFindings: 0,
    });
    expect(model.rows).toEqual([]);
  });
});
