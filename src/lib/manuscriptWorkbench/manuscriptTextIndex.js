/**
 * 원고 본문 검색 인덱스. pageTexts만 본다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {number} [radius]
 */
function snippetAround(text, start, end, radius = 18) {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  const head = from > 0 ? '…' : '';
  const tail = to < text.length ? '…' : '';
  return `${head}${text.slice(from, to)}${tail}`.replace(/\s+/g, ' ');
}

/**
 * @param {import('../pdfService.js').PageData[]} pageTexts
 * @param {string} query
 * @param {{ maxHits?: number }} [opts]
 * @returns {import('./types.js').TextHit[]}
 */
/**
 * 띄움·줄바꿈을 건너뛰고 붙임 표기도 같은 말로 찾는다.
 * @param {string} text
 * @param {string} compact
 * @returns {{ start: number, end: number }[]}
 */
function findCompactSpans(text, compact) {
  /** @type {{ start: number, end: number }[]} */
  const spans = [];
  if (!compact) return spans;
  const n = text.length;
  const m = compact.length;
  let i = 0;
  while (i < n) {
    while (i < n && /\s/.test(text[i])) i += 1;
    if (i >= n) break;
    let ti = i;
    let ci = 0;
    while (ti < n && ci < m) {
      const ch = text[ti];
      if (/\s/.test(ch)) {
        ti += 1;
        continue;
      }
      if (ch !== compact[ci]) break;
      ti += 1;
      ci += 1;
    }
    if (ci === m) {
      spans.push({ start: i, end: ti });
      i += 1;
    } else {
      i += 1;
    }
  }
  return spans;
}

/**
 * @param {import('../pdfService.js').PageData[]} pageTexts
 * @param {string} query
 * @param {{ maxHits?: number }} [opts]
 * @returns {import('./types.js').TextHit[]}
 */
export function searchManuscriptText(pageTexts, query, opts = {}) {
  const needle = String(query ?? '');
  if (!needle) return [];
  const compact = needle.replace(/\s+/g, '');
  if (!compact) return [];
  const maxHits = Number.isFinite(opts.maxHits) ? opts.maxHits : 200;
  /** @type {import('./types.js').TextHit[]} */
  const hits = [];

  for (const page of pageTexts ?? []) {
    const text = String(page.visualText ?? page.text ?? '');
    if (!text) continue;
    for (const span of findCompactSpans(text, compact)) {
      if (hits.length >= maxHits) break;
      hits.push({
        pageNum: page.pageNum,
        start: span.start,
        end: span.end,
        matchedText: text.slice(span.start, span.end),
        snippet: snippetAround(text, span.start, span.end),
      });
    }
    if (hits.length >= maxHits) break;
  }

  return hits;
}
