/**
 * 작품명·매체명 괄호 반각 <> 와 〈〉 가 한 책에 섞이면 더 적게 쓴 모양을 잡는다.
 * 책 단위 판정(findBookHits).
 */

export const TITLE_BRACKET_MIX_LABEL = '작품명 괄호 모양';
export const TITLE_BRACKET_MIX_TIP =
  '작품명·매체명 괄호는 한 책 안에서 같은 모양으로 쓴다';

const FIRST_OK = /^[가-힣A-Za-z]/;
const HALF_OPEN = '<';
const HALF_CLOSE = '>';
const FULL_OPEN = '〈';
const FULL_CLOSE = '〉';
const HALF_RE = /<([^<>\r\n]{1,40})>/g;
const FULL_RE = /〈([^〈〉\r\n]{1,40})〉/g;

/**
 * @param {string} text
 * @param {number} pageNum
 * @param {RegExp} re
 * @returns {{ pageNum: number, index: number, matchedText: string, inner: string }[]}
 */
function collectShapeHits(text, pageNum, re) {
  re.lastIndex = 0;
  /** @type {{ pageNum: number, index: number, matchedText: string, inner: string }[]} */
  const hits = [];
  let m;
  while ((m = re.exec(text))) {
    const inner = m[1];
    if (!FIRST_OK.test(inner)) continue;
    hits.push({
      pageNum,
      index: m.index,
      matchedText: m[0],
      inner,
    });
  }
  return hits;
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pageTexts
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string }[]}
 */
export function findTitleBracketMixBookHits(pageTexts) {
  /** @type {{ pageNum: number, index: number, matchedText: string, inner: string }[]} */
  const half = [];
  /** @type {{ pageNum: number, index: number, matchedText: string, inner: string }[]} */
  const full = [];
  for (const page of pageTexts ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    half.push(...collectShapeHits(text, pageNum, HALF_RE));
    full.push(...collectShapeHits(text, pageNum, FULL_RE));
  }
  if (!half.length || !full.length) return [];
  const minority = half.length <= full.length ? half : full;
  const majorityOpen = minority === half ? FULL_OPEN : HALF_OPEN;
  const majorityClose = minority === half ? FULL_CLOSE : HALF_CLOSE;
  return minority.map((hit) => ({
    pageNum: hit.pageNum,
    index: hit.index,
    matchedText: hit.matchedText,
    suggestedText: `${majorityOpen}${hit.inner}${majorityClose}`,
  }));
}
