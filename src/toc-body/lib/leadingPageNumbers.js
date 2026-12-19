/**
 * 맞춘 곳 앞 쪽 번호 잇기 — 쪽 맞추기는 맞춘 장보다 앞에 있는 장에
 * 파일 번호를 그대로 붙인다(「1P로 시작」). 그러면 앞부분 번호가 뒤와
 * 겹친다(파일 7장 「7」, 파일 9장도 「7」). 편집배열표에서는 겹칠 때만
 * 앞부분을 뒤와 같은 간격으로 이어 매긴다. 0쪽은 없으니 건너뛴다.
 *
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */

/** @typedef {import('./printPageIndex.js').PrintPageIndex} PrintPageIndex */

/**
 * 인쇄 쪽 → 한 줄로 센 자리 (…, -2, -1, 1, 2, … 를 0 없이 잇는다)
 * @param {number} print
 */
function printToLine(print) {
  return print > 0 ? print : print + 1;
}

/** @param {number} line */
function lineToPrint(line) {
  return line > 0 ? line : line - 1;
}

/**
 * @param {PrintPageIndex | null | undefined} index
 * @returns {PrintPageIndex | null | undefined}
 */
export function continueLeadingPageNumbers(index) {
  if (!index?.size) return index;
  const stamps = [...index.values()].sort((a, b) => a.pageNum - b.pageNum);
  // 펼침면(한 장에 두 쪽)은 간격이 장마다 달라서 손대지 않는다
  if (stamps.some((s) => s.printStart !== s.printEnd)) return index;
  const gaps = stamps.map((s) => s.pageNum - printToLine(s.printStart));
  const last = gaps[gaps.length - 1];
  // 맨 끝에서 거슬러 같은 간격이 이어지는 데까지가 맞춘 구간
  let from = gaps.length - 1;
  while (from > 0 && gaps[from - 1] === last) from -= 1;
  if (from === 0) return index;
  // 앞부분 번호가 뒤 번호와 겹칠 때만 고친다
  const later = new Set(stamps.slice(from).map((s) => s.printStart));
  if (!stamps.slice(0, from).some((s) => later.has(s.printStart))) return index;
  /** @type {PrintPageIndex} */
  const out = new Map(index);
  for (const s of stamps.slice(0, from)) {
    const print = lineToPrint(s.pageNum - last);
    out.set(s.pageNum, { ...s, printStart: print, printEnd: print });
  }
  return out;
}
