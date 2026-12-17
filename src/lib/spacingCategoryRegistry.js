/**
 * 띄어쓰기 탭에 묶는 검출기 목록.
 * 각 findHits는 페이지 텍스트 → { index, matchedText, suggestedText }[]
 * ruleEngine·useRuleCheck에 넣지 않는다.
 */

import {
  NUMERAL_SPACING_LABEL,
  NUMERAL_SPACING_TIP,
  findNumeralSpacingHits,
} from './numeralSpacing.js';
import {
  MAN_EOK_JO_LABEL,
  MAN_EOK_JO_TIP,
  findManEokJoSpacingHits,
} from './manEokJoSpacing.js';
import {
  DIGIT_UNIT_LABEL,
  DIGIT_UNIT_TIP,
  findDigitUnitSpacingHits,
} from './digitUnitSpacing.js';
import {
  THOUSANDS_SEPARATOR_LABEL,
  THOUSANDS_SEPARATOR_TIP,
  findThousandsSeparatorBookHits,
} from './thousandsSeparatorMix.js';
import {
  ADNOMINAL_DEP_LABEL,
  ADNOMINAL_DEP_TIP,
  findAdnominalDependentNounHits,
} from './adnominalDependentNoun.js';
import {
  NOUN_PRED_LABEL,
  NOUN_PRED_TIP,
  findNounPredicateSpacingHits,
} from './nounPredicateSpacing.js';
import {
  RIEUL_KKA_BODA_LABEL,
  RIEUL_KKA_BODA_TIP,
  findRieulKkaBodaSpacingHits,
} from './rieulKkaBodaSpacing.js';
import {
  N_JI_DURATION_LABEL,
  N_JI_DURATION_TIP,
  findNJiDurationSpacingHits,
} from './nJiDurationSpacing.js';
import {
  DIGIT_MAN_ELAPSED_LABEL,
  DIGIT_MAN_ELAPSED_TIP,
  findDigitManElapsedHits,
} from './digitManElapsedSpacing.js';
import {
  LATIN_ACRONYM_JOSA_LABEL,
  LATIN_ACRONYM_JOSA_TIP,
  findLatinAcronymJosaHits,
} from './latinAcronymJosa.js';
import {
  N_BA_LABEL,
  N_BA_TIP,
  findNBaDependentNounHits,
} from './nBaDependentNoun.js';
import {
  HAN_BEON_LABEL,
  HAN_BEON_TIP,
  findHanBeonSpacingHits,
} from './hanBeonSpacing.js';
import {
  DAEUM_NAL_LABEL,
  DAEUM_NAL_TIP,
  findDaeumNalSpacingHits,
} from './daeumNalSpacing.js';
import {
  OFFICIAL_AUX_LABEL,
  OFFICIAL_AUX_TIP,
  findOfficialAuxSpacingHits,
} from './officialAuxSpacing.js';
import {
  PUNCT_SPACING_LABEL,
  PUNCT_SPACING_TIP,
  findPunctSpacingHits,
} from './punctSpacing.js';
import {
  NON_AEO_AUX_SPACING_LABEL,
  NON_AEO_AUX_SPACING_TIP,
  findNonAeoAuxSpacingHits,
} from './nonAeoAuxSpacing.js';
import {
  JI_ANHA_SPACING_LABEL,
  JI_ANHA_SPACING_TIP,
  findJiAnhaSpacingHits,
} from './jiAnhaSpacing.js';
import {
  PUNCT_PAIR_LABEL,
  PUNCT_PAIR_TIP,
  PUNCT_SHAPE_LABEL,
  PUNCT_SHAPE_TIP,
  findPunctPairBookHits,
  findPunctShapeBookHits,
} from './punctuationPairSpacing.js';
import {
  TITLE_BRACKET_MIX_LABEL,
  TITLE_BRACKET_MIX_TIP,
  findTitleBracketMixBookHits,
} from './titleBracketMix.js';
import { QUOTE_GO_LABEL, QUOTE_GO_TIP, findQuoteGoHits } from './quoteGoRago.js';
import {
  MIDDLE_DOT_MIX_LABEL,
  MIDDLE_DOT_MIX_TIP,
  findMiddleDotMixBookHits,
} from './middleDotMix.js';
import {
  SENTENCE_END_PAREN_MIX_LABEL,
  SENTENCE_END_PAREN_MIX_TIP,
  findSentenceEndParenMixBookHits,
} from './sentenceEndParenMix.js';
import {
  UNLISTED_POS_NOUN_LABEL,
  UNLISTED_POS_NOUN_TIP,
  findUnlistedPosNounSpacingHits,
} from './unlistedPosNounSpacing.js';
import {
  JOSA_ATTACH_LABEL,
  JOSA_ATTACH_TIP,
  findJosaAttachSpacingHits,
} from './josaAttachSpacing.js';
import {
  MOT_GAT_LABEL,
  MOT_GAT_TIP,
  findMotGatSpacingHits,
} from './motGatSpacing.js';

/**
 * @typedef {{
 *   id: string,
 *   label: string,
 *   tip: string,
 *   findHits: (text: string) => { index: number, matchedText: string, suggestedText: string }[],
 *   findBookHits?: (pageTexts: { pageNum: number, text: string }[]) => { pageNum: number, index: number, matchedText: string, suggestedText: string }[],
 * }} SpacingCategoryDef
 */

/** @type {SpacingCategoryDef[]} */
export const SPACING_CATEGORY_DEFS = [
  {
    id: 'numeral',
    label: NUMERAL_SPACING_LABEL,
    tip: NUMERAL_SPACING_TIP,
    findHits: findNumeralSpacingHits,
  },
  {
    id: 'man-eok-jo',
    label: MAN_EOK_JO_LABEL,
    tip: MAN_EOK_JO_TIP,
    findHits: findManEokJoSpacingHits,
  },
  {
    id: 'digit-unit',
    label: DIGIT_UNIT_LABEL,
    tip: DIGIT_UNIT_TIP,
    findHits: findDigitUnitSpacingHits,
  },
  {
    id: 'thousands-sep',
    label: THOUSANDS_SEPARATOR_LABEL,
    tip: THOUSANDS_SEPARATOR_TIP,
    findHits: () => [],
    findBookHits: findThousandsSeparatorBookHits,
  },
  {
    id: 'adnominal-dep',
    label: ADNOMINAL_DEP_LABEL,
    tip: ADNOMINAL_DEP_TIP,
    findHits: findAdnominalDependentNounHits,
  },
  {
    id: 'noun-pred',
    label: NOUN_PRED_LABEL,
    tip: NOUN_PRED_TIP,
    findHits: findNounPredicateSpacingHits,
  },
  {
    id: 'rieul-kka',
    label: RIEUL_KKA_BODA_LABEL,
    tip: RIEUL_KKA_BODA_TIP,
    findHits: findRieulKkaBodaSpacingHits,
  },
  {
    id: 'n-ji',
    label: N_JI_DURATION_LABEL,
    tip: N_JI_DURATION_TIP,
    findHits: findNJiDurationSpacingHits,
  },
  {
    id: 'digit-man',
    label: DIGIT_MAN_ELAPSED_LABEL,
    tip: DIGIT_MAN_ELAPSED_TIP,
    findHits: findDigitManElapsedHits,
  },
  {
    id: 'latin-josa',
    label: LATIN_ACRONYM_JOSA_LABEL,
    tip: LATIN_ACRONYM_JOSA_TIP,
    findHits: findLatinAcronymJosaHits,
  },
  {
    id: 'n-ba',
    label: N_BA_LABEL,
    tip: N_BA_TIP,
    findHits: findNBaDependentNounHits,
  },
  {
    id: 'han-beon',
    label: HAN_BEON_LABEL,
    tip: HAN_BEON_TIP,
    findHits: findHanBeonSpacingHits,
  },
  {
    id: 'daeum-nal',
    label: DAEUM_NAL_LABEL,
    tip: DAEUM_NAL_TIP,
    findHits: findDaeumNalSpacingHits,
  },
  {
    id: 'official-aux',
    label: OFFICIAL_AUX_LABEL,
    tip: OFFICIAL_AUX_TIP,
    findHits: findOfficialAuxSpacingHits,
  },
  {
    id: 'punct',
    label: PUNCT_SPACING_LABEL,
    tip: PUNCT_SPACING_TIP,
    findHits: findPunctSpacingHits,
  },
  {
    id: 'quote-go',
    label: QUOTE_GO_LABEL,
    tip: QUOTE_GO_TIP,
    findHits: findQuoteGoHits,
  },
  {
    id: 'sentence-end-paren-mix',
    label: SENTENCE_END_PAREN_MIX_LABEL,
    tip: SENTENCE_END_PAREN_MIX_TIP,
    findHits: () => [],
    findBookHits: findSentenceEndParenMixBookHits,
  },
  // 책 단위 판정이라 쪽 텍스트마다 돌리지 않고 findBookHits로 전체 쪽을 받는다 (spacingFolderCheck).
  {
    id: 'punct-pair',
    label: PUNCT_PAIR_LABEL,
    tip: PUNCT_PAIR_TIP,
    findHits: () => [],
    findBookHits: findPunctPairBookHits,
  },
  {
    id: 'punct-shape',
    label: PUNCT_SHAPE_LABEL,
    tip: PUNCT_SHAPE_TIP,
    findHits: () => [],
    findBookHits: findPunctShapeBookHits,
  },
  {
    id: 'title-bracket-mix',
    label: TITLE_BRACKET_MIX_LABEL,
    tip: TITLE_BRACKET_MIX_TIP,
    findHits: () => [],
    findBookHits: findTitleBracketMixBookHits,
  },
  {
    id: 'middle-dot-mix',
    label: MIDDLE_DOT_MIX_LABEL,
    tip: MIDDLE_DOT_MIX_TIP,
    findHits: () => [],
    findBookHits: findMiddleDotMixBookHits,
  },
  {
    id: 'non-aeo-aux',
    label: NON_AEO_AUX_SPACING_LABEL,
    tip: NON_AEO_AUX_SPACING_TIP,
    findHits: (text) => findNonAeoAuxSpacingHits(text),
  },
  {
    id: 'ji-anha',
    label: JI_ANHA_SPACING_LABEL,
    tip: JI_ANHA_SPACING_TIP,
    findHits: findJiAnhaSpacingHits,
  },
  {
    id: 'unlisted-noun-noun',
    label: UNLISTED_POS_NOUN_LABEL,
    tip: UNLISTED_POS_NOUN_TIP,
    findHits: findUnlistedPosNounSpacingHits,
  },
  {
    id: 'josa-attach',
    label: JOSA_ATTACH_LABEL,
    tip: JOSA_ATTACH_TIP,
    findHits: findJosaAttachSpacingHits,
  },
  {
    id: 'mot-gat',
    label: MOT_GAT_LABEL,
    tip: MOT_GAT_TIP,
    findHits: findMotGatSpacingHits,
  },
];

/**
 * @param {{ pageNum: number, index: number, matchedText: string, suggestedText: string, categoryId: string, label: string }[]} hits
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function spacingHitsToGroups(hits) {
  return (hits ?? []).map((hit) => {
    const instance = {
      find: hit.matchedText,
      replace: hit.suggestedText,
      matchedText: hit.matchedText,
      suggestedText: hit.suggestedText,
      pageNum: hit.pageNum,
      index: hit.index,
    };
    return {
      find: hit.matchedText,
      replace: hit.suggestedText,
      label: hit.label,
      category: hit.categoryId,
      tip: '',
      instances: [instance],
    };
  });
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {number} pageNum
 */
export function countSpacingHitsOnPage(groups, pageNum) {
  let count = 0;
  for (const group of groups ?? []) {
    for (const inst of group.instances ?? []) {
      if (inst.pageNum === pageNum) count += 1;
    }
  }
  return count;
}
