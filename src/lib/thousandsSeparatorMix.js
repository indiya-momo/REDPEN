/**
 * 같은 수의 천 단위 쉼표 있는 꼴·없는 꼴이 한 문서에 섞이면 더 적게 쓴 꼴을 잡는다.
 * 책 단위 판정(findBookHits).
 */

export const THOUSANDS_SEPARATOR_LABEL = '천 단위 쉼표';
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
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string, tip: string }[]}
 */
export function findThousandsSeparatorBookHits(pages) {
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

  /** @type {{ pageNum: number, index: number, matchedText: string, suggestedText: string, tip: string }[]} */
  const out = [];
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
    for (const hit of minority) {
      out.push({
        pageNum: hit.pageNum,
        index: hit.index,
        matchedText: hit.matchedText,
        suggestedText: majorityForm,
        tip: THOUSANDS_SEPARATOR_TIP,
      });
    }
  }
  return out;
}
