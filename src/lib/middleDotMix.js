/**
 * 가운뎃점 모양이 한 책에서 섞이면 적게 쓴 모양을 잡는다. 책 단위 판정(findBookHits).
 * 「같은 항목 기호 모양」 묶음의 한 모듈 (titleBracketMix·thousandsSeparatorMix와 같은 다수결 방식).
 *
 * - 보는 점: · (U+00B7 가운뎃점), ㆍ (U+318D 한글 아래아), ・ (U+30FB 가타카나 가운뎃점),
 *   ‧ (U+2027 하이픈 점). 넷 다 편집 현장에서 가운뎃점 자리에 섞여 들어오는 모양이다.
 * - 앞뒤가 한글 음절이나 아라비아 숫자이고 공백 없이 붙은 점만 센다(「정서적ㆍ사회적」 「1ㆍ2권」 「3·1절」).
 *   숫자 사이 점도 세는 것은, 시리즈 권수(「1ㆍ2권」 vs 「1·2》」)처럼 숫자 사이에서도 같은 혼용이 나오기 때문이다.
 *   영문 사이(「A·B」), 가나 사이(「ジョン・スミス」), 띄운 점은 세지도 잡지도 않는다.
 * - 가장 많이 쓴 모양이 하나로 정해질 때만, 나머지 모양을 그 모양으로 바꾸라고 제안한다.
 *   최다 모양이 동률이면 잡지 않는다.
 */

export const MIDDLE_DOT_MIX_LABEL = '가운뎃점 모양';
export const MIDDLE_DOT_MIX_TIP =
  '가운뎃점은 한 책 안에서 같은 모양(· 또는 ㆍ)으로 쓴다';

/** 가운뎃점 자리에 쓰이는 모양들 */
const DOT_SHAPES = Object.freeze(['\u00B7', '\u318D', '\u30FB', '\u2027']);

/** 점 앞 한글·숫자(최대 10자) + 점 + 뒤 한글·숫자 한 자(소비하지 않음) */
const DOT_RE = /([가-힣0-9]{1,10})([\u00B7\u318D\u30FB\u2027])(?=[가-힣0-9])/g;

/**
 * @param {string} text
 * @returns {{ index: number, prefix: string, dot: string }[]}
 */
function collectDotHits(text) {
  DOT_RE.lastIndex = 0;
  /** @type {{ index: number, prefix: string, dot: string }[]} */
  const hits = [];
  let m;
  while ((m = DOT_RE.exec(text))) {
    hits.push({ index: m.index, prefix: m[1], dot: m[2] });
  }
  return hits;
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pageTexts
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string, tip: string }[]}
 */
export function findMiddleDotMixBookHits(pageTexts) {
  /** @type {{ pageNum: number, index: number, prefix: string, dot: string }[]} */
  const all = [];
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const page of pageTexts ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    for (const hit of collectDotHits(text)) {
      all.push({ ...hit, pageNum });
      count.set(hit.dot, (count.get(hit.dot) ?? 0) + 1);
    }
  }
  const used = DOT_SHAPES.filter((d) => count.get(d));
  if (used.length < 2) return [];
  const top = Math.max(...used.map((d) => count.get(d) ?? 0));
  const leaders = used.filter((d) => count.get(d) === top);
  if (leaders.length !== 1) return [];
  const majority = leaders[0];
  return all
    .filter((hit) => hit.dot !== majority)
    .map((hit) => ({
      pageNum: hit.pageNum,
      index: hit.index,
      matchedText: `${hit.prefix}${hit.dot}`,
      suggestedText: `${hit.prefix}${majority}`,
      tip: MIDDLE_DOT_MIX_TIP,
    }));
}
