/**
 * 같은 항목(작품명·매체명 등)의 기호 모양이 한 책에서 섞이면 적게 쓴 쪽을 잡는다. 책 단위 판정(findBookHits).
 * ① 반각 <> 와 〈〉 가 한 책에 섞이면 더 적게 쓴 모양을 잡는다.
 * ② 같은 글자가 <> 〈〉 《》 「」 『』 중 둘 이상의 모양으로 감싸이면 적게 쓴 모양을 잡는다.
 *    (「」·『』 는 글마다 다르게 쓰는 게 정상이라 ①에는 넣지 않고, 같은 글자일 때만 본다)
 */

export const TITLE_BRACKET_MIX_LABEL = '같은 항목 기호 모양';
export const TITLE_BRACKET_MIX_TIP =
  '같은 항목(작품명·매체명 등)을 감싸는 기호는 한 책 안에서 같은 모양으로 쓴다';

/** ② 에서 보는 기호 쌍 */
const SHAPES = [
  ['<', '>'],
  ['〈', '〉'],
  ['《', '》'],
  ['「', '」'],
  ['『', '』'],
];
const SHAPE_RES = SHAPES.map(([o, c]) => ({
  open: o,
  close: c,
  re: new RegExp(`${o}([^${o}${c}\\r\\n]{1,40})${c}`, 'g'),
}));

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
 * ② 같은 글자가 둘 이상의 기호 모양으로 감싸인 곳.
 * @param {{ pageNum?: number, text?: string }[]} pageTexts
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string }[]}
 */
function findSameInnerShapeHits(pageTexts) {
  /** @type {Map<string, { shapeIdx: number, pageNum: number, index: number, matchedText: string }[]>} */
  const byInner = new Map();
  const shapeTotal = SHAPES.map(() => 0);
  for (const page of pageTexts ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    SHAPE_RES.forEach(({ re }, shapeIdx) => {
      for (const h of collectShapeHits(text, pageNum, re)) {
        shapeTotal[shapeIdx] += 1;
        const arr = byInner.get(h.inner) ?? [];
        arr.push({ shapeIdx, pageNum, index: h.index, matchedText: h.matchedText });
        byInner.set(h.inner, arr);
      }
    });
  }
  const out = [];
  for (const [inner, arr] of byInner) {
    const cnt = SHAPES.map(() => 0);
    for (const a of arr) cnt[a.shapeIdx] += 1;
    const used = cnt.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
    if (used.length < 2) continue;
    const top = Math.max(...used.map((i) => cnt[i]));
    let cands = used.filter((i) => cnt[i] === top);
    if (cands.length > 1) {
      const topTotal = Math.max(...cands.map((i) => shapeTotal[i]));
      cands = cands.filter((i) => shapeTotal[i] === topTotal);
    }
    if (cands.length !== 1) continue;
    const [open, close] = SHAPES[cands[0]];
    for (const a of arr) {
      if (a.shapeIdx === cands[0]) continue;
      out.push({
        pageNum: a.pageNum,
        index: a.index,
        matchedText: a.matchedText,
        suggestedText: `${open}${inner}${close}`,
      });
    }
  }
  return out;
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
  const sameInner = findSameInnerShapeHits(pageTexts);
  const key = (h) => `${h.pageNum}:${h.index}`;
  const taken = new Set(sameInner.map(key));
  if (!half.length || !full.length) return sameInner;
  const minority = half.length <= full.length ? half : full;
  const majorityOpen = minority === half ? FULL_OPEN : HALF_OPEN;
  const majorityClose = minority === half ? FULL_CLOSE : HALF_CLOSE;
  const mixHits = minority
    .filter((hit) => !taken.has(key(hit)))
    .map((hit) => ({
      pageNum: hit.pageNum,
      index: hit.index,
      matchedText: hit.matchedText,
      suggestedText: `${majorityOpen}${hit.inner}${majorityClose}`,
    }));
  return [...sameInner, ...mixHits];
}
