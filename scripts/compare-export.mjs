#!/usr/bin/env node
/**
 * 두 검수 결과 엑셀(.xlsx)을 비교해 탭·기준별 건수 변화와 빠진·새 발견 문구를 출력한다.
 * 사용법: node scripts/compare-export.mjs <이전.xlsx> <새.xlsx>
 */
import ExcelJS from 'exceljs';

function cellText(cell) {
  const v = cell?.value;
  if (v == null) return '';
  if (typeof v === 'object' && Array.isArray(v.richText)) {
    return v.richText.map((r) => r.text ?? '').join('').trim();
  }
  return String(v).trim();
}

async function readWorkbook(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  /** @type {Map<string, Array<{ label: string, matched: string, page: string, context: string }>>} */
  const sheets = new Map();
  for (const ws of wb.worksheets) {
    const headerRow = ws.getRow(3);
    const colByName = new Map();
    headerRow.eachCell((cell, colNumber) => {
      const name = cellText(cell);
      if (name) colByName.set(name, colNumber);
    });
    const labelCol = colByName.get('기준');
    const matchedCol = colByName.get('발견 문구');
    const pageCol = colByName.get('페이지');
    const contextCol = colByName.get('앞뒤 문맥');
    if (!labelCol || !matchedCol) continue;

    const rows = [];
    for (let r = 4; r <= ws.rowCount; r += 1) {
      const row = ws.getRow(r);
      const label = cellText(row.getCell(labelCol));
      const matched = cellText(row.getCell(matchedCol));
      const page = pageCol ? cellText(row.getCell(pageCol)) : '';
      const context = contextCol ? cellText(row.getCell(contextCol)) : '';
      if (!label && !matched) continue;
      if (matched === '발견 없음' || label === '발견 없음') continue;
      rows.push({ label, matched, page, context });
    }
    sheets.set(ws.name, rows);
  }
  return sheets;
}

function countBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const k = keyFn(item);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

function diffMultiset(prevItems, nextItems, keyFn) {
  const prev = countBy(prevItems, keyFn);
  const next = countBy(nextItems, keyFn);
  const removed = [];
  const added = [];
  for (const [k, n] of prev) {
    const diff = n - (next.get(k) ?? 0);
    if (diff > 0) removed.push({ key: k, count: diff });
  }
  for (const [k, n] of next) {
    const diff = n - (prev.get(k) ?? 0);
    if (diff > 0) added.push({ key: k, count: diff });
  }
  return { removed, added };
}

const [, , prevPath, nextPath] = process.argv;
if (!prevPath || !nextPath) {
  console.error('사용법: node scripts/compare-export.mjs <이전.xlsx> <새.xlsx>');
  process.exit(1);
}

const [prevSheets, nextSheets] = await Promise.all([
  readWorkbook(prevPath),
  readWorkbook(nextPath),
]);

const sheetNames = [...new Set([...prevSheets.keys(), ...nextSheets.keys()])];
let prevTotal = 0;
let nextTotal = 0;

for (const name of sheetNames) {
  const prevRows = prevSheets.get(name) ?? [];
  const nextRows = nextSheets.get(name) ?? [];
  prevTotal += prevRows.length;
  nextTotal += nextRows.length;
  const delta = nextRows.length - prevRows.length;
  const sign = delta > 0 ? `+${delta}` : `${delta}`;
  console.log(`\n=== ${name}: ${prevRows.length} → ${nextRows.length} (${sign}) ===`);

  const prevLabels = countBy(prevRows, (r) => r.label);
  const nextLabels = countBy(nextRows, (r) => r.label);
  const allLabels = [...new Set([...prevLabels.keys(), ...nextLabels.keys()])];
  const changedLabels = allLabels
    .map((label) => ({
      label,
      prev: prevLabels.get(label) ?? 0,
      next: nextLabels.get(label) ?? 0,
    }))
    .filter((x) => x.prev !== x.next)
    .sort((a, b) => Math.abs(b.next - b.prev) - Math.abs(a.next - a.prev));

  if (changedLabels.length) {
    console.log('  [기준별 변화]');
    for (const c of changedLabels) {
      const d = c.next - c.prev;
      console.log(`    ${c.label}: ${c.prev} → ${c.next} (${d > 0 ? `+${d}` : d})`);
    }
  }

  const { removed, added } = diffMultiset(
    prevRows,
    nextRows,
    (r) => `${r.matched}${r.page ? ` (${r.page})` : ''}`,
  );
  if (removed.length) {
    console.log(`  [사라짐 ${removed.reduce((s, x) => s + x.count, 0)}건]`);
    for (const r of removed.slice(0, 30)) {
      console.log(`    - ${r.key}${r.count > 1 ? ` ×${r.count}` : ''}`);
    }
    if (removed.length > 30) console.log(`    … 외 ${removed.length - 30}종`);
  }
  if (added.length) {
    console.log(`  [새로 잡힘 ${added.reduce((s, x) => s + x.count, 0)}건]`);
    for (const a of added.slice(0, 30)) {
      console.log(`    + ${a.key}${a.count > 1 ? ` ×${a.count}` : ''}`);
    }
    if (added.length > 30) console.log(`    … 외 ${added.length - 30}종`);
  }
}

const totalDelta = nextTotal - prevTotal;
console.log(
  `\n합계: ${prevTotal} → ${nextTotal} (${totalDelta > 0 ? `+${totalDelta}` : totalDelta})`,
);
