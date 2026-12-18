/**
 * ⑤ 외래어 이름 표기 통일 — 앱·스크립트에서 부르는 조립부.
 * 1) 줄마다 Kiwi 명사 세기 → 2) 후보 짝 → 3) 두 표기 위치 찾기 → 4) 통일 권고 묶음.
 * 바깥 의존(형태소 분석·사전·규칙 엔진)은 deps로 받는다.
 */
import { buildCompoundFindRules } from '../compoundFindPattern.js';
import { buildLoanNameVariantGroups } from './buildGroups.js';
import { collectKiwiNouns } from './collectNouns.js';
import { findLoanNameVariantPairs } from './pairs.js';

export {
  isLoanNameVariantGroup,
  LOAN_NAME_VARIANT_GRADE,
  LOAN_NAME_VARIANT_PATTERN_KIND,
} from './buildGroups.js';

/**
 * 쪽 글을 문장 단위로 나눈다. 줄 끝에 공백이 없으면 낱말이 다음 줄로 이어진 것이므로
 * 줄바꿈을 그냥 지우고 잇는다(「어\n려운」이 「려운」 명사로 잡히지 않게).
 * @param {{ text?: string }[]} pages
 * @returns {string[]}
 */
export function loanNameVariantLines(pages) {
  /** @type {string[]} */
  const lines = [];
  for (const page of pages ?? []) {
    const joined = String(page?.text ?? '').replace(/\r?\n/g, '');
    for (const sentence of joined.split(/(?<=[.?!])\s+/)) {
      const t = sentence.trim();
      if (/[가-힣]/.test(t)) lines.push(t);
    }
  }
  return lines;
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pages
 * @param {{
 *   analyze: (line: string) => { tokens?: { str: string, tag: string }[] } | null,
 *   isDictWord: (word: string) => boolean,
 *   runRuleCheck: (pages: any[], rules: any[]) => Promise<{ results: any[] }> | { results: any[] },
 * }} deps
 */
export async function findLoanNameVariantUnifyGroups(pages, deps) {
  const nouns = collectKiwiNouns(loanNameVariantLines(pages), deps.analyze);
  const pairs = findLoanNameVariantPairs(nouns, { isDictWord: deps.isDictWord });
  if (!pairs.length) return [];

  const words = [...new Set(pairs.flatMap((p) => [p.major, p.minor]))];
  const rules = words.flatMap((w) => buildCompoundFindRules(w));
  const { results } = await deps.runRuleCheck(pages, rules);
  /** @type {Map<string, object[]>} */
  const instancesByWord = new Map();
  for (const group of results ?? []) {
    const word = String(group?.tailWord ?? '');
    if (!word) continue;
    instancesByWord.set(word, [
      ...(instancesByWord.get(word) ?? []),
      ...(group.instances ?? []),
    ]);
  }
  // 많이 쓴 쪽은 책에서 실제로 찾은 곳 수로 정한다(Kiwi 명사 수는 품사 판정에 따라 달라짐).
  const oriented = pairs.map((p) => {
    const nMajor = instancesByWord.get(p.major)?.length ?? 0;
    const nMinor = instancesByWord.get(p.minor)?.length ?? 0;
    return nMinor > nMajor
      ? { ...p, major: p.minor, minor: p.major, majorCount: nMinor, minorCount: nMajor }
      : { ...p, majorCount: nMajor, minorCount: nMinor };
  });
  return buildLoanNameVariantGroups(oriented, instancesByWord);
}
