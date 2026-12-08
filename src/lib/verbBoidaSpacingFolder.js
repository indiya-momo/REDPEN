/**
 * (아/어)+보이다는 본조 띄움 필수. 맞춤법 제47항 폴더에는 넣지 않는다.
 */
import { enrichAuxiliaryDictSolid } from './auxiliaryDictSolid.js';
import { enrichAuxiliaryGluedFromSpaced } from './auxiliaryGluedFromSpaced.js';
import { enrichAuxiliaryNonAeoSpace } from './auxiliaryNonAeoSpace.js';
import {
  finalizeConsistencyCheckResults,
} from './checkResultUtils.js';

export const VERB_BOIDA_ITEM_ID = 'verb-boida';

export const VERB_BOIDA_SPACING_CATEGORY = 'spacing:nonAeoAux';

/** @param {{ bonBojoItemId?: string } | null | undefined} ruleOrGroup */
export function isVerbBoidaItem(ruleOrGroup) {
  return String(ruleOrGroup?.bonBojoItemId ?? '').trim() === VERB_BOIDA_ITEM_ID;
}

/**
 * 제47항 칸은 보이다를 넣지 않는다.
 * @param {import('./ruleTypes.js').Rule[] | null | undefined} _customRules
 * @param {Record<string, boolean> | null | undefined} _spacingFolderEnabled
 * @returns {import('./ruleTypes.js').Rule[]}
 */
export function verbBoidaRulesForSpacingCheck(
  _customRules,
  _spacingFolderEnabled,
) {
  return [];
}

/**
 * 보이다 결과는 본조 범주 그대로 둔다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function markVerbBoidaGroupsAsSpacing(groups) {
  return groups ?? [];
}

/**
 * 본조 검수와 같은 보이다 후처리. 띄어쓰기 폴더 범주로 바꾸지 않는다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./ruleTypes.js').Rule[]} boidaRules
 * @param {readonly { pageNum?: number, text?: string }[]} pageTexts
 * @param {{ globalExcludePhrases?: string[], analyze?: Function }} [opts]
 */
export async function finalizeVerbBoidaSpacingGroups(
  groups,
  boidaRules,
  pageTexts,
  opts = {},
) {
  const shared = {
    rules: boidaRules,
    globalExcludePhrases: opts.globalExcludePhrases,
    ...(opts.analyze ? { analyze: opts.analyze } : {}),
  };
  const enriched = await enrichAuxiliaryDictSolid(
    await enrichAuxiliaryNonAeoSpace(
      await enrichAuxiliaryGluedFromSpaced(
        finalizeConsistencyCheckResults(groups, boidaRules),
        pageTexts,
        shared,
      ),
      pageTexts,
      shared,
    ),
    { ...shared, pageTexts },
  );
  return finalizeConsistencyCheckResults(enriched, boidaRules);
}
