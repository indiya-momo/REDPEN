/**
 * ④ 본용언·보조용언 결과에서 줄바꿈으로 끊긴 조각을 뺀다.
 * 찾은 말 바로 앞이 「한글+줄바꿈」이거나 바로 뒤가 「줄바꿈+한글」이면 뺀다.
 * 쪽 첫머리이고 앞 쪽 끝이 한글이면 같이 뺀다.
 * page.text·① mid-eojeol 필터와 별개.
 */

const HANGUL = /[\uAC00-\uD7A3]/u;

/**
 * @param {object} inst
 * @param {string} pageText
 * @param {string} [prevPageText]
 */
export function cutsAtLinebreakBoundary(inst, pageText, prevPageText = '') {
  if (inst?.pageBoundaryJoin) return false;
  const start = Number(inst?.index);
  const matched = String(inst?.matchedText ?? '');
  if (!Number.isFinite(start) || start < 0 || !matched) return false;
  const src = String(pageText ?? '');
  const end = start + matched.length;

  if (start === 0) {
    const prev = String(prevPageText ?? '');
    let i = prev.length - 1;
    while (i >= 0 && /[\s\n\r]/u.test(prev[i])) i -= 1;
    if (i >= 0 && HANGUL.test(prev[i])) return true;
  } else {
    let i = start - 1;
    let sawBreak = false;
    while (i >= 0 && /[\n\r]/u.test(src[i])) {
      sawBreak = true;
      i -= 1;
    }
    if (sawBreak && i >= 0 && HANGUL.test(src[i])) return true;
  }

  if (end < src.length) {
    let j = end;
    let sawBreak = false;
    while (j < src.length && /[\n\r]/u.test(src[j])) {
      sawBreak = true;
      j += 1;
    }
    if (sawBreak && j < src.length && HANGUL.test(src[j])) return true;
  }
  return false;
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./pdfService.js').PageData[]} pages
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function pruneConsistencyHitsCutAtLinebreak(groups, pages) {
  const list = Array.isArray(groups) ? groups : [];
  if (!list.some((g) => g?.instances?.length)) return list;
  const pageByNum = new Map((pages ?? []).map((p) => [p.pageNum, p]));
  const sortedNums = [...pageByNum.keys()].sort((a, b) => a - b);
  /** @type {Map<number, string>} */
  const prevTextByNum = new Map();
  for (let i = 0; i < sortedNums.length; i += 1) {
    const n = sortedNums[i];
    const prevN = i > 0 ? sortedNums[i - 1] : null;
    prevTextByNum.set(
      n,
      prevN != null ? String(pageByNum.get(prevN)?.text ?? '') : '',
    );
  }
  return list.flatMap((g) => {
    const instances = g?.instances ?? [];
    if (!instances.length) return [g];
    const kept = instances.filter((inst) => {
      const page = pageByNum.get(inst.pageNum);
      return !cutsAtLinebreakBoundary(
        inst,
        page?.text ?? '',
        prevTextByNum.get(inst.pageNum) ?? '',
      );
    });
    if (kept.length === instances.length) return [g];
    return kept.length ? [{ ...g, instances: kept }] : [];
  });
}
