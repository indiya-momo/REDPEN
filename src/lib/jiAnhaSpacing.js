/**
 * 본용언이 -지로 끝나고 보조용언 「않다」가 공백 없이 붙은 자리 (제47항).
 * 「못지않다」「머지않다」는 사전 등재 한 단어라 KEEP.
 * ruleEngine·시트 핫패스에 붙이지 않는다.
 */

export const JI_ANHA_SPACING_LABEL = '-지 않다(47항)';
export const JI_ANHA_SPACING_TIP =
  "본용언이 -지로 끝나고 보조용언 '않다'가 올 때는 반드시 띄어 쓴다('못지않다', '머지않다'는 한 단어라 예외)";

const JI_ANHA_RE = /([가-힣])지(않)/g;
const KEEP = new Set(['못지않', '머지않']);

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string }[]}
 */
export function findJiAnhaSpacingHits(text) {
  if (!text) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string, kind: string }[]} */
  const hits = [];
  const re = new RegExp(JI_ANHA_RE.source, JI_ANHA_RE.flags);
  let m;
  while ((m = re.exec(text)) !== null) {
    if (KEEP.has(m[0])) continue;
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${m[1]}지 않`,
      kind: 'ji-anha',
    });
  }
  return hits;
}
