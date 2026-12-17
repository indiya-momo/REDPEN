/**
 * 숫자+시간 단위 뒤 의존명사 「만」(시간 경과) 띄어쓰기.
 * 40분만에 → 40분 만에, 3년만이다 → 3년 만이다.
 * 「10분만 기다려」처럼 「만」 다음이 조사 「에」·서술격 「이다」 꼴이 아니면 한정 조사로 보고 건드리지 않는다.
 * ruleEngine 비부착.
 */

export const DIGIT_MAN_ELAPSED_LABEL = '숫자+단위 뒤 「만」 띄어쓰기';
export const DIGIT_MAN_ELAPSED_TIP =
  '시간이 지났음을 나타내는 의존명사 「만」은 앞말과 띄어 씁니다(사흘 만에, 40분 만에).';

const UNITS = '초|분|시간|일|주일|주|개월|달|년|번|차례|회';
const DIGIT_MAN_RE = new RegExp(
  String.raw`(?<![0-9A-Za-z.,])([0-9]+(?:[.,][0-9]+)?\s?(?:${UNITS}))만(?=에|이다|이야|이에요|이었|입니다|의)`,
  'g',
);

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string }[]}
 */
export function findDigitManElapsedHits(text) {
  if (!text) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string, kind: string }[]} */
  const hits = [];
  const re = new RegExp(DIGIT_MAN_RE.source, DIGIT_MAN_RE.flags);
  let m;
  while ((m = re.exec(text)) !== null) {
    hits.push({
      index: m.index,
      matchedText: `${m[1]}만`,
      suggestedText: `${m[1].replace(/\s/g, '')} 만`,
      kind: 'digit-man',
    });
  }
  return hits;
}
