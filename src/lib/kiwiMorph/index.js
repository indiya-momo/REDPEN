/**
 * Kiwi 형태소 경계 센서 — 표기통일 조사 strip 보조 (P1).
 * 규범 엔진·typo 교정 아님. 브라우저 기본 OFF·미로드 시 heuristic.
 *
 * @see project-docs/kiwi-morph-boundary-plan-2026-08-02.md
 *
 * Node 로드: `import { loadKiwiNode } from './kiwiMorph/loadNode.js'`
 */
export {
  getKiwiInstance,
  setKiwiInstance,
  clearKiwiInstance,
  isKiwiReady,
  isKiwiServerMode,
  setKiwiServerMode,
} from './runtime.js';
export { analyzeLine, KIWI_MATCH_ALL, clearKiwiAnalyzeCache } from './analyze.js';
export {
  stripTrailingJosaKiwi,
  stripTrailingJosaFromTokens,
} from './stripTrailingJosa.js';
export { mapRestoredToVisual } from './mapRestoredToVisual.js';
export { KIWI_DEFAULT_USER_WORDS } from './userDict.js';
export {
  isKiwiCopulaEndingSurface,
  isKiwiEnumerationSurface,
  isKiwiAtomicNounLexeme,
  classifyKiwiGluedNoun,
  shouldExcludeUnifyGluedByKiwi,
  shouldRejectUnifySatelliteGlued,
  isKiwiNounHadaConnectiveSurface,
  isKiwiNounVerbalConnectiveSurface,
  isKiwiNounCompoundEojeol,
  isKiwiVerbCompoundEojeol,
  isKiwiNonNounCompoundSpaced,
  isKiwiNonVerbCompoundSpaced,
  classifyKiwiSpacedEojeolPos,
  shouldRejectUnifySatelliteSpacedByPos,
  UNIFY_NON_NOUN_COMPOUND_EOJEOLS,
} from './unifyExclude.js';
export {
  UNIFY_NOISE_DENY_EOJEOLS,
  UNIFY_NOISE_PATTERNS,
  UNIFY_NOISE_LIST_META,
  UNIFY_NOISE_DENYLIST_META,
  hasUnifyNoiseDenyEojeol,
  spacedVariantHitsNoiseDenylist,
  shouldRejectByNoiseList,
  shouldRejectByNoiseListEojeol,
} from '../unifyNoiseList.js';
export {
  isJosaTag,
  isSkippableTrailingTag,
  surfaceMatchesTokens,
  pickPublicTokens,
} from './tokens.js';
export {
  KIWI_BOUNDARY_STEM_TAGS,
  isKiwiBoundaryStemTag,
  shouldSkipMatchByKiwiBoundary,
  shouldSkipMatchByKiwiTokens,
} from './boundaryGate.js';
export {
  shouldBootKiwi,
  shouldBootKiwiLocal,
  bootKiwiIfNeeded,
  bootKiwiLocalIfNeeded,
} from './bootLocal.js';
export {
  isUnifyKiwiNoiseMorphActive,
  isUnifyKiwiLocalAnalyzeReady,
  isUnifyKiwiNoisePhase2Available,
  getUnifyKiwiNoiseFilterStatus,
  beginUnifyKiwiNoiseMorphScan,
  endUnifyKiwiNoiseMorphScan,
  setUnifyFindSkipMorph,
  isUnifyFindSkipMorph,
} from './noiseFilterGate.js';
export {
  KIWI_ANALYZE_PATH,
  clampAnalyzeText,
  parseAnalyzeRequestBody,
} from './serverContract.js';
export { resolveKiwiAnalyzeEndpoint } from './resolveEndpoint.js';
export { prefetchKiwiAnalyze, pingKiwiAnalyze } from './serverRunner.js';
export { fillMorphRemoteCache } from './fillRemoteCache.js';
export { clearRemoteAnalyzeCache } from './remoteCache.js';
// loadNode / loadBrowser / serverAnalyzeService 는 환경별 직접 import
