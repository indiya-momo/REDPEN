/**
 * ⑤ 외래어 이름 표기 통일 — 앱에서 쓰는 실제 의존(형태소·사전·규칙 엔진)을 붙여 돌린다.
 */
import { analyzeLine } from '../kiwiMorph/analyze.js';
import { fillMorphRemoteCache } from '../kiwiMorph/fillRemoteCache.js';
import { runRuleCheckAsync } from '../ruleEngine.js';
import { ensureStdictPosIndexLoaded, lookupStdictPosHits } from '../stdictPosIndex.js';
import { findLoanNameVariantUnifyGroups, loanNameVariantLines } from './index.js';

/**
 * @param {{ pageNum?: number, text?: string }[]} pageTexts
 * @param {{ globalExcludePhrases?: string[] }} [opts]
 */
export async function runLoanNameVariantUnifyInApp(pageTexts, opts = {}) {
  await ensureStdictPosIndexLoaded();
  // 로컬 Kiwi가 비면 서버·바른 분석으로 채워 둔다(맞춤법 검수와 같은 방식).
  await fillMorphRemoteCache(loanNameVariantLines(pageTexts));
  return findLoanNameVariantUnifyGroups(pageTexts, {
    analyze: (line) => analyzeLine(line),
    isDictWord: (word) => lookupStdictPosHits(word).length > 0,
    runRuleCheck: (pages, rules) =>
      runRuleCheckAsync(pages, rules, {
        globalExcludePhrases: opts.globalExcludePhrases ?? [],
      }),
  });
}
