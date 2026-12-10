/**
 * 확정된 쪽 넘김 이음을 맞춤법 결과에 붙인다. 1차 찾기 핫패스는 그대로 두고
 * 합친 말 짧은 문자열만 규칙에 넣는다.
 */
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { runRuleCheck } from './ruleEngine.js';
import {
  collectPageBoundaryJoinCandidates,
  confirmPageBoundaryJoins,
} from './pageBoundaryWordJoin.js';

/**
 * @param {import('./ruleEngine.js').MatchInstance} inst
 * @param {import('./pageBoundaryWordJoin.js').PageBoundaryJoin} join
 * @param {'head' | 'tail'} role
 */
function remapJoinInstance(inst, join, role) {
  const range = role === 'head' ? join.leftRange : join.rightRange;
  const frag = role === 'head' ? join.leftFrag : join.rightFrag;
  return {
    ...inst,
    pageNum: role === 'head' ? join.leftPageNum : join.rightPageNum,
    index: range.start,
    matchedText: join.joinedText,
    highlightText: frag,
    highlightIndex: range.start,
    pageBoundaryJoin: {
      pairId: join.pairId,
      role,
      otherPageNum: role === 'head' ? join.rightPageNum : join.leftPageNum,
    },
  };
}

function groupIdentity(group) {
  return [
    group?.category ?? '',
    group?.spellingRuleId ?? '',
    group?.cautionId ?? '',
    group?.find ?? '',
    group?.replace ?? '',
    group?.label ?? '',
  ].join('\0');
}

/**
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {import('./ruleEngine.js').GroupedResult[]} grouped
 * @param {import('./ruleEngine.js').Rule[]} rules
 * @param {{
 *   globalExcludePhrases?: string[],
 *   confirm?: { analyze?: Function, ready?: () => boolean },
 * }} [opts]
 */
export async function mergePageBoundaryJoinsIntoSpellingResults(
  pageTexts,
  grouped,
  rules,
  opts = {},
) {
  const candidates = collectPageBoundaryJoinCandidates(pageTexts);
  if (typeof opts.confirm?.analyze !== 'function') {
    await fillMorphRemoteCache(candidates.map((c) => c.joinedText)).catch(
      () => 0,
    );
  }
  const joins = confirmPageBoundaryJoins(candidates, opts.confirm).filter(
    (j) => j?.status === 'confirmed',
  );
  if (!joins.length || !Array.isArray(rules) || !rules.length) {
    return grouped ?? [];
  }

  /** @type {Map<string, import('./ruleEngine.js').GroupedResult>} */
  const byId = new Map();
  const next = (grouped ?? []).map((g) => {
    const copy = { ...g, instances: [...(g.instances ?? [])] };
    byId.set(groupIdentity(copy), copy);
    return copy;
  });

  for (const join of joins) {
    // 이은 짧은 말만 본다. runRuleCheckAsync morph 게이트(원고 전체 prefetch)는 타지 않는다.
    const { results } = runRuleCheck(
      [{ pageNum: join.leftPageNum, text: join.joinedText }],
      rules,
      { globalExcludePhrases: opts.globalExcludePhrases },
    );
    for (const g of results ?? []) {
      const extras = [];
      for (const inst of g.instances ?? []) {
        extras.push(remapJoinInstance(inst, join, 'head'));
        extras.push(remapJoinInstance(inst, join, 'tail'));
      }
      if (!extras.length) continue;
      const id = groupIdentity(g);
      const existing = byId.get(id);
      if (existing) {
        existing.instances.push(...extras);
      } else {
        const copy = { ...g, instances: extras };
        byId.set(id, copy);
        next.push(copy);
      }
    }
  }
  return next;
}
