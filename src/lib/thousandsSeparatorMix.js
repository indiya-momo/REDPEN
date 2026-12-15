/**
 * 편집자 검토 — 같은 수의 천 단위 쉼표 있는 꼴·없는 꼴이 한 문서에 섞이면 검토.
 * 토글 없이 항상 돌린다.
 */

export const THOUSANDS_SEPARATOR_CAUTION_ID = 'thousands-separator-mix';
export const THOUSANDS_SEPARATOR_DIVIDER_GROUP = 'thousands-separator';
export const THOUSANDS_SEPARATOR_DIVIDER_LABEL = '천 단위 쉼표';
export const THOUSANDS_SEPARATOR_TIP = '같은 수는 천 단위 쉼표를 같게 쓴다';

const NUMBER_PATTERN =
  String.raw`(?<![\d,.])(\d{1,3}(?:,\d{3})+|\d{4,})(?![\d,]|\.\d)`;
const EXCLUDE_SUFFIX_RE = /^(년|쪽|호)/;

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, value: string, withComma: boolean }[]}
 */
function findThousandsNumberHits(text) {
  const src = String(text ?? '');
  const re = new RegExp(NUMBER_PATTERN, 'g');
  /** @type {{ index: number, matchedText: string, value: string, withComma: boolean }[]} */
  const hits = [];
  let m;
  while ((m = re.exec(src))) {
    const matchedText = m[1];
    const after = src.slice(m.index + matchedText.length);
    if (EXCLUDE_SUFFIX_RE.test(after)) continue;
    const value = matchedText.replace(/,/g, '');
    if (value.length < 4) continue;
    hits.push({
      index: m.index,
      matchedText,
      value,
      withComma: matchedText.includes(','),
    });
  }
  return hits;
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pages
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function buildThousandsSeparatorCautionGroups(pages) {
  /** @type {Map<string, { withComma: object[], withoutComma: object[] }>} */
  const byValue = new Map();
  for (const page of pages ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    for (const hit of findThousandsNumberHits(text)) {
      let bucket = byValue.get(hit.value);
      if (!bucket) {
        bucket = { withComma: [], withoutComma: [] };
        byValue.set(hit.value, bucket);
      }
      const rec = { ...hit, pageNum };
      if (hit.withComma) bucket.withComma.push(rec);
      else bucket.withoutComma.push(rec);
    }
  }

  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const groups = [];
  for (const [value, bucket] of byValue) {
    if (!bucket.withComma.length || !bucket.withoutComma.length) continue;
    const commaForm = String(bucket.withComma[0].matchedText);
    const noCommaForm = value;
    const minority =
      bucket.withComma.length < bucket.withoutComma.length
        ? bucket.withComma
        : bucket.withComma.length > bucket.withoutComma.length
          ? bucket.withoutComma
          : bucket.withoutComma;
    const majorityForm =
      minority === bucket.withComma ? noCommaForm : commaForm;
    const instances = minority.map((hit) => ({
      dest: 'caution',
      find: commaForm,
      replace: '(검토)',
      matchedText: hit.matchedText,
      suggestedText: majorityForm,
      pageNum: hit.pageNum,
      index: hit.index,
      highlightText: hit.matchedText,
      highlightIndex: hit.index,
    }));
    groups.push({
      find: commaForm,
      replace: '(검토)',
      label: `${commaForm}, ${noCommaForm}`,
      category: 'caution',
      cautionId: `${THOUSANDS_SEPARATOR_CAUTION_ID}:${value}`,
      dividerGroup: THOUSANDS_SEPARATOR_DIVIDER_GROUP,
      dividerLabel: THOUSANDS_SEPARATOR_DIVIDER_LABEL,
      tip: THOUSANDS_SEPARATOR_TIP,
      instances,
    });
  }
  return groups;
}
