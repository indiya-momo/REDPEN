/**
 * 쪽 넘김 이음 내려받기 — 인디자인 Replace는 앞쪽 교체+뒤쪽 삭제가 둘 다 맞을 때만.
 */

/**
 * @param {import('./pdfAnnotExport/collectAnnotFindings.js').AnnotFinding} f
 */
export function isPageBoundaryJoinFinding(f) {
  return Boolean(f?.pageBoundaryJoin?.pairId);
}

/**
 * @param {import('./pdfAnnotExport/collectAnnotFindings.js').AnnotFinding[]} findings
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {(page: object, f: object) => boolean} textMatches
 * @returns {import('./pdfAnnotExport/collectAnnotFindings.js').AnnotFinding[]}
 */
export function selectIndesignPageBoundaryPairs(findings, pageTexts, textMatches) {
  const pageByNum = new Map((pageTexts ?? []).map((p) => [p.pageNum, p]));
  /** @type {Map<string, { head?: object, tail?: object }>} */
  const pairs = new Map();
  /** @type {object[]} */
  const rest = [];
  for (const f of findings ?? []) {
    const pairId = f?.pageBoundaryJoin?.pairId;
    if (!pairId) {
      rest.push(f);
      continue;
    }
    const slot = pairs.get(pairId) ?? {};
    if (f.pageBoundaryJoin.role === 'tail') slot.tail = f;
    else slot.head = f;
    pairs.set(pairId, slot);
  }
  const kept = [...rest];
  for (const { head, tail } of pairs.values()) {
    if (!head || !tail) continue;
    const headPage = pageByNum.get(head.pageNum);
    const tailPage = pageByNum.get(tail.pageNum);
    const headOk = textMatches(headPage, head) && String(head.replacement ?? '').trim();
    const tailOk = textMatches(tailPage, tail) && tail.pageBoundaryJoin?.role === 'tail';
    if (headOk && tailOk) {
      kept.push(head, tail);
    }
  }
  return kept;
}

/**
 * 겹침 제거 뒤 한쪽만 남은 짝은 둘 다 뺀다.
 * @param {import('./pdfAnnotExport/collectAnnotFindings.js').AnnotFinding[]} findings
 * @returns {{ kept: object[], incompleteJoin: number }}
 */
export function dropIncompletePageBoundaryPairs(findings) {
  /** @type {Map<string, { head?: object, tail?: object }>} */
  const pairs = new Map();
  /** @type {object[]} */
  const rest = [];
  for (const f of findings ?? []) {
    const pairId = f?.pageBoundaryJoin?.pairId;
    if (!pairId) {
      rest.push(f);
      continue;
    }
    const slot = pairs.get(pairId) ?? {};
    if (f.pageBoundaryJoin.role === 'tail') slot.tail = f;
    else slot.head = f;
    pairs.set(pairId, slot);
  }
  const kept = [...rest];
  let incompleteJoin = 0;
  for (const { head, tail } of pairs.values()) {
    if (head && tail) {
      kept.push(head, tail);
    } else {
      incompleteJoin += (head ? 1 : 0) + (tail ? 1 : 0);
    }
  }
  kept.sort((a, b) =>
    a.pageNum !== b.pageNum ? a.pageNum - b.pageNum : a.start - b.start,
  );
  return { kept, incompleteJoin };
}
