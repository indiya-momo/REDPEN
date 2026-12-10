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

function topStyle(cell) {
  return cell.border?.top?.style ?? '';
}

function topArgb(cell) {
  return String(cell.border?.top?.color?.argb ?? '');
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

  it('ran이면 ①~⑤ 중 돌린 시트만 두고 0건은 발견 없음, 3행 필터는 ※수정하지 마세요 앞까지', async () => {
    const buffer = await writeCombinedWorkbook({
      spelling: spellingModel(),
      consistency: consistencyModel(),
      ran: {
        spelling: true,
        loanword: true,
        caution: true,
        auxiliary: false,
        unify: true,
      },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      '① 맞춤법 규칙',
      '② 외래어 표기',
      '③ 편집자 검토',
      '⑤ 표기 통일',
    ]);
    const loan = wb.getWorksheet('② 외래어 표기');
    expect(loan.getCell('A4').value).toBe('발견 없음');
    expect(loan.getCell('A2').value).toBe('0기준 0건');
    expect(String(loan.autoFilter)).toMatch(/^A3:H/);
    const spelling = wb.getWorksheet('① 맞춤법 규칙');
    expect(spelling.getCell('A4').value).not.toBe('발견 없음');
    expect(spelling.getCell('A2').value).toBe('1기준 1건');
    expect(String(spelling.autoFilter)).toMatch(/^A3:H/);
    const caution = wb.getWorksheet('③ 편집자 검토');
    expect(caution.getCell('A2').value).toBe('0기준 0건');
    const unify = wb.getWorksheet('⑤ 표기 통일');
    expect(unify.getCell('A4').value).toBe('발견 없음');
    expect(unify.getCell('A2').value).toBe('0기준 0건');
    expect(String(unify.autoFilter)).toMatch(/^A3:G/);
    expect(wb.getWorksheet('④ 본용언·보조용언')).toBeUndefined();
  });

  it('데이터 행은 병합하지 않고 구분~설명만 윗행과 같으면 글자색=배경색', async () => {
    const jali = {
      category: 'builtin',
      find: '자리잡',
      replace: '자리 잡',
      label: '자리잡 → 자리 잡',
      tip: '자리를 잡는다는 뜻으로 붙여 쓰지 않고 띄어 쓴다. 자리를 잡는다는 뜻으로 붙여 쓰지 않고 띄어 쓴다.',
      dividerGroup: 'g0',
      dividerLabel: '묶음0',
      instances: [
        { pageNum: 12, matchedText: '자리잡', suggestedText: '자리 잡', start: 0, end: 3 },
      ],
    };
    const group = {
      category: 'builtin',
      find: '월 말',
      replace: '월말',
      label: '월 말 → 월말',
      tip: '설명',
      dividerGroup: 'g1',
      dividerLabel: '묶음A',
      instances: [
        { pageNum: 51, matchedText: '월 말', suggestedText: '월말', start: 0, end: 3 },
        { pageNum: 82, matchedText: '월 말', suggestedText: '월말', start: 10, end: 13 },
        { pageNum: 87, matchedText: '월 말', suggestedText: '월말', start: 20, end: 23 },
      ],
    };
    const spelling = buildSpellingExportModel({
      entries: [
        { group: jali, source: 'spelling' },
        { group, source: 'spelling' },
      ],
      formatPageLabel,
      isInstanceVisible: alwaysVisible,
      groupVisibilityMode: allVisibleMode,
      visibleInstanceCount: visibleCount,
      builtinCriteriaCount: 2,
      builtinFindingsCount: 4,
      totalFindings: 4,
    });
    const buffer = await writeCombinedWorkbook({
      spelling,
      ran: {
        spelling: true,
        loanword: false,
        caution: false,
        auxiliary: false,
        unify: false,
      },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.getWorksheet('① 맞춤법 규칙');
    expect(ws.model.merges ?? []).toEqual(['A1:H1', 'A2:H2']);
    expect(ws.getCell('C4').value).toBe('자리잡 → 자리 잡');
    expect([ws.getCell('C5').value, ws.getCell('C6').value, ws.getCell('C7').value]).toEqual([
      '월 말 → 월말',
      '월 말 → 월말',
      '월 말 → 월말',
    ]);
    expect([ws.getCell('F5').value, ws.getCell('F6').value, ws.getCell('F7').value]).toEqual([
      '월말',
      '월말',
      '월말',
    ]);
    expect([ws.getCell('G5').value, ws.getCell('G6').value, ws.getCell('G7').value]).toEqual([
      '51P',
      '82P',
      '87P',
    ]);
    const cfRefs = (ws.conditionalFormattings ?? []).flatMap((cf) =>
      String(cf.ref ?? '').split(/\s+/),
    );
    expect(cfRefs).toEqual(expect.arrayContaining(['A4:A7', 'B4:B7', 'C4:C7', 'D4:D7']));
    expect(cfRefs.join(' ')).not.toMatch(/E4:E7|F4:F7|G4:G7/);
    const hideRule = ws.conditionalFormattings[0].rules[0];
    expect(hideRule.type).toBe('expression');
    expect(hideRule.formulae[0]).toBe(
      'AND(A4=A3,SUBTOTAL(103,A3)=1)',
    );
    expect(hideRule.style.font.color.argb).toBe('FFEFEBE9');
    expect(ws.getCell('D4').alignment.wrapText).toBe(true);
    expect(ws.getCell('D4').alignment.vertical).toBe('top');
    expect(ws.getCell('D5').alignment.wrapText).toBe(true);
    expect(topStyle(ws.getCell('A4'))).toBe('medium');
    expect(topArgb(ws.getCell('A4'))).toMatch(/4E342E$/i);
    expect(topStyle(ws.getCell('A5'))).toBe('medium');
    expect(topStyle(ws.getCell('A6'))).toBe('');
    expect(topStyle(ws.getCell('E6'))).toBe('thin');
    expect(topArgb(ws.getCell('E6'))).toMatch(/A1887F$/i);
    expect(ws.getRow(4).height).toBeUndefined();
    expect(ws.getRow(6).height).toBeUndefined();
  });

  it('모든 시트 A~G 너비·줄바꿈·1~2행 병합, ※열은 줄바꿈 끔', async () => {
    const buffer = await writeCombinedWorkbook({
      spelling: spellingModel(),
      consistency: consistencyModel(),
      ran: {
        spelling: true,
        loanword: true,
        caution: true,
        auxiliary: true,
        unify: true,
      },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const spelling = wb.getWorksheet('① 맞춤법 규칙');
    expect(spelling.model.merges ?? []).toEqual(['A1:H1', 'A2:H2']);
    expect(spelling.columns.slice(0, 8).map((c) => c.width)).toEqual([
      14, 26, 30, 46, 22, 22, 10, 32,
    ]);
    expect(spelling.getColumn(6).width).toBe(22);
    expect(spelling.getCell('A1').alignment.wrapText).not.toBe(true);
    expect(spelling.getCell('A4').alignment.wrapText).toBe(true);
    expect(spelling.getCell('B4').alignment.wrapText).toBe(true);
    expect(spelling.getCell('H4').alignment.wrapText).toBe(true);
    expect(spelling.getCell('I4').alignment.wrapText).not.toBe(true);
    expect(spelling.getRow(4).height).toBeUndefined();

    const aux = wb.getWorksheet('④ 본용언·보조용언');
    expect(aux.model.merges ?? []).toEqual(['A1:H1', 'A2:H2']);
    expect(aux.columns.slice(0, 8).map((c) => c.width)).toEqual([
      14, 30, 46, 22, 18, 22, 10, 32,
    ]);
    expect(aux.getColumn(6).width).toBe(22);
    const unify = wb.getWorksheet('⑤ 표기 통일');
    expect(unify.model.merges ?? []).toEqual(['A1:G1', 'A2:G2']);
    expect(unify.getColumn(5).width).toBe(22);
    expect(aux.getCell('A4').alignment.wrapText).toBe(true);
    expect(aux.getCell('H4').alignment.wrapText).toBe(true);
    expect(aux.getCell('I4').alignment.wrapText).not.toBe(true);
  });

  it('ran.unify가 아니면 ⑤ 시트를 만들지 않는다', async () => {
    const buffer = await writeCombinedWorkbook({
      spelling: spellingModel(),
      consistency: consistencyModel(),
      ran: {
        spelling: true,
        loanword: true,
        caution: true,
        auxiliary: true,
        unify: false,
      },
    });
    expect(await sheetNamesOf(buffer)).toEqual([
      '① 맞춤법 규칙',
      '② 외래어 표기',
      '③ 편집자 검토',
      '④ 본용언·보조용언',
    ]);
  });

  it('합본 파일명 라벨은 인디야다', () => {
    expect(proofreadExportLabelForKind('combined')).toBe('인디야');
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
