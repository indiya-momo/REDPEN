/**
 * ⑤ 외래어 이름 표기 통일 — 줄마다 형태소 분석해 명사(NNG·NNP)를 센다.
 * 분석 함수는 주입받는다(앱: analyzeLine, 테스트: 가짜).
 */

/**
 * @param {string[]} lines
 * @param {(line: string) => { tokens?: { str: string, tag: string }[] } | null} analyze
 * @returns {Map<string, import('./pairs.js').NounStat>}
 */
export function collectKiwiNouns(lines, analyze) {
  /** @type {Map<string, import('./pairs.js').NounStat>} */
  const nouns = new Map();
  for (const line of lines) {
    const result = analyze(line);
    for (const token of result?.tokens ?? []) {
      if (token.tag !== 'NNG' && token.tag !== 'NNP') continue;
      const word = String(token.str ?? '');
      if (!/^[가-힣]{2,}$/.test(word)) continue;
      const stat = nouns.get(word) ?? { count: 0, tags: new Set() };
      stat.count += 1;
      stat.tags.add(token.tag);
      nouns.set(word, stat);
    }
  }
  return nouns;
}
