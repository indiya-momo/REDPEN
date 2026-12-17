/**
 * 맞춤법 탭 「띄어쓰기」 폴더 — 묶음 ↔ 모듈 매핑 (단일 정의).
 * UI·툴팁·runCheckScope 실행이 이 파일만 본다.
 * @see docs/superpowers/specs/2026-11-19-spacing-folder-in-spelling-tab-design.md
 */

import { PUNCT_SPACING_LABEL, PUNCT_SPACING_TIP } from './punctSpacing.js';
import {
  PUNCT_PAIR_LABEL,
  PUNCT_PAIR_TIP,
  PUNCT_SHAPE_LABEL,
  PUNCT_SHAPE_TIP,
} from './punctuationPairSpacing.js';
import { LATIN_ACRONYM_JOSA_TIP } from './latinAcronymJosa.js';
import { TITLE_BRACKET_MIX_TIP } from './titleBracketMix.js';
import { MIDDLE_DOT_MIX_TIP } from './middleDotMix.js';
import { QUOTE_GO_TIP, QUOTE_NEUN_TIP } from './quoteGoRago.js';
import { SENTENCE_END_PAREN_MIX_TIP } from './sentenceEndParenMix.js';

/** @typedef {'numberUnit' | 'dependentRieulKka' | 'punct' | 'punctShape' | 'punctPair' | 'nonAeoAux' | 'unlistedNounNoun' | 'latinAcronymJosa' | 'titleBracketMix' | 'josaAttach'} SpacingFolderBundleId */

/** 기본 끔. 나머지는 기본 켬. 저장값이 있으면 그걸 따른다. */
const SPACING_FOLDER_OPTIONAL_IDS = new Set(['punctShape', 'punctPair']);

/** 짝 맞춤 기본 끔. 옛 세트는 한 번만 끈다. */
export const SPACING_FOLDER_ENABLED_POLICY_VERSION = 2;

/**
 * @typedef {{
 *   bundleId: SpacingFolderBundleId,
 *   label: string,
 *   moduleIds: readonly string[],
 *   tipLines: readonly string[],
 *   example?: { find: string, replace: string },
 * }} SpacingFolderBundleDef
 */

/** @type {readonly SpacingFolderBundleDef[]} */
export const SPACING_FOLDER_BUNDLES = Object.freeze([
  Object.freeze({
    bundleId: 'numberUnit',
    label: '수·단위 [43항]',
    example: Object.freeze({ find: '이억삼천만', replace: '이억˅삼천만' }),
    moduleIds: Object.freeze(['numeral', 'man-eok-jo', 'digit-unit', 'thousands-sep']),
    tipLines: Object.freeze([
      '아라비아 숫자와 단위는 붙이고, 한글로 적은 수와 단위는 띄어 씀',
      '같은 수는 천 단위 쉼표를 같게 쓴다',
    ]),
  }),
  Object.freeze({
    bundleId: 'dependentRieulKka',
    label: '관형사형 뒤 의존명사 [42항]',
    example: Object.freeze({ find: '할수 있다', replace: '할˅수 있다' }),
    moduleIds: Object.freeze([
      'adnominal-dep',
      'n-ji',
      'digit-man',
      'n-ba',
      'rieul-kka',
    ]),
    tipLines: Object.freeze([
      '관형사형 어미 뒤 의존명사(수·것·거·만큼·지·데·무렵·녘·때문·동안)는 띄어 씀 (맞춤법 제42항·형태소 확인)',
      '숫자+시간 단위 뒤 「만」(40분 만에)도 띄어 씀. 「10분만 기다려」의 조사 「만」은 잡지 않는다.',
      '무렵·녘·때문·동안은 붙여 쓴 전체가 『표준국어대사전』 표제어이면 잡지 않는다. 관형사(그·이)나 명사 뒤의 때문·동안은 잡지 않는다.',
    ]),
  }),
  Object.freeze({
    bundleId: 'punct',
    label: PUNCT_SPACING_LABEL,
    example: Object.freeze({ find: '갔다.또', replace: '갔다.˅또' }),
    moduleIds: Object.freeze(['punct', 'quote-go', 'sentence-end-paren-mix']),
    tipLines: Object.freeze([
      PUNCT_SPACING_TIP,
      QUOTE_GO_TIP,
      QUOTE_NEUN_TIP,
      SENTENCE_END_PAREN_MIX_TIP,
    ]),
  }),
  Object.freeze({
    bundleId: 'punctShape',
    label: PUNCT_SHAPE_LABEL,
    moduleIds: Object.freeze(['punct-shape']),
    tipLines: Object.freeze([PUNCT_SHAPE_TIP]),
  }),
  Object.freeze({
    bundleId: 'punctPair',
    label: PUNCT_PAIR_LABEL,
    moduleIds: Object.freeze(['punct-pair']),
    tipLines: Object.freeze([PUNCT_PAIR_TIP]),
  }),
  // 2026-11-19: 본조 탭의 비아/어 띄움 필수 줄을 옮겨 옴. 기본 켜짐(아래 default).
  Object.freeze({
    bundleId: 'nonAeoAux',
    label: '본(-아/-어) + 보조용언 아닌 경우 [47항]',
    example: Object.freeze({ find: '먹지마', replace: '먹지˅마' }),
    moduleIds: Object.freeze(['non-aeo-aux', 'ji-anha']),
    tipLines: Object.freeze([
      '보조용언은 본용언이 -아/-어일 때만 붙여 씀',
      '-다 뒤 보다를 붙인 살다보니·하다보면은 띄어 씀. 들여다보다처럼 사전에 한 단어인 경우는 잡지 않음.',
    ]),
  }),
  Object.freeze({
    bundleId: 'unlistedNounNoun',
    label: '사전에 등재되지 않은 명사+명사 [2항]',
    example: Object.freeze({ find: '무릎위', replace: '무릎˅위' }),
    moduleIds: Object.freeze(['unlisted-noun-noun']),
    tipLines: Object.freeze([
      '「한글 맞춤법」 제2항: 사전에 없는 명사+명사는 띄어 씀',
    ]),
  }),
  Object.freeze({
    bundleId: 'latinAcronymJosa',
    label: '영문 약어 뒤 조사',
    example: Object.freeze({ find: 'SNS을', replace: 'SNS를' }),
    moduleIds: Object.freeze(['latin-josa']),
    tipLines: Object.freeze([LATIN_ACRONYM_JOSA_TIP]),
  }),
  Object.freeze({
    bundleId: 'titleBracketMix',
    label: '같은 항목 기호 모양',
    moduleIds: Object.freeze(['title-bracket-mix', 'middle-dot-mix']),
    tipLines: Object.freeze([TITLE_BRACKET_MIX_TIP, MIDDLE_DOT_MIX_TIP]),
  }),
  Object.freeze({
    bundleId: 'josaAttach',
    label: '붙여 쓰는 경우',
    example: Object.freeze({ find: '일 투성이', replace: '일투성이' }),
    moduleIds: Object.freeze(['josa-attach', 'mot-gat']),
    tipLines: Object.freeze([
      "접미사 '투성이'는 앞말에 붙여 쓴다",
      "보조사 '커녕'은 앞말에 붙여 쓴다",
      '"가량", "쯤"은 \'정도\'의 뜻을 더하는 접사로 수량을 나타내는 명사 뒤에 붙여 쓴다',
      "처럼'은 앞말과 비슷하거나 같음을 나타내는 격조사로, 앞말에 붙여 쓴다",
      '격조사 ‘에서’와 보조사 ‘부터’가 결합, 앞말에 붙여 쓴다.',
      '-지 뒤 보조용언 「못하다」는 붙여 쓴다',
      '형용사 「같다」는 앞말과 띄어 쓴다(등재어 제외)',
    ]),
  }),
]);

/** @type {readonly SpacingFolderBundleId[]} */
export const SPACING_FOLDER_BUNDLE_IDS = Object.freeze(
  SPACING_FOLDER_BUNDLES.map((b) => b.bundleId),
);

/** @returns {readonly SpacingFolderBundleDef[]} */
export function listSpacingFolderBundles() {
  return SPACING_FOLDER_BUNDLES;
}

/**
 * 기본 켜짐 여부(기호 모양·짝 맞춤만 기본 끔). 저장 잠금이 아니다.
 * @param {string} bundleId
 */
export function isSpacingFolderAlwaysOn(bundleId) {
  return !SPACING_FOLDER_OPTIONAL_IDS.has(bundleId);
}

/** @returns {Record<SpacingFolderBundleId, boolean>} */
export function defaultSpacingFolderEnabled() {
  return Object.fromEntries(
    SPACING_FOLDER_BUNDLE_IDS.map((id) => [id, isSpacingFolderAlwaysOn(id)]),
  );
}

/**
 * 키가 없으면 기본값. 저장된 false는 유지한다.
 * @param {unknown} [raw]
 * @returns {Record<SpacingFolderBundleId, boolean>}
 */
export function normalizeSpacingFolderEnabled(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(
    SPACING_FOLDER_BUNDLE_IDS.map((id) => {
      if (Object.prototype.hasOwnProperty.call(src, id)) {
        return [id, src[id] === true];
      }
      return [id, isSpacingFolderAlwaysOn(id)];
    }),
  );
}

/**
 * @param {unknown} [raw]
 * @param {unknown} [policyVersion]
 * @returns {Record<SpacingFolderBundleId, boolean>}
 */
export function migrateSpacingFolderEnabled(raw, policyVersion) {
  const normalized = normalizeSpacingFolderEnabled(raw);
  if (policyVersion === SPACING_FOLDER_ENABLED_POLICY_VERSION) {
    return normalized;
  }
  return { ...normalized, punctPair: false };
}

/**
 * @param {Record<string, boolean> | null | undefined} map
 */
export function isAnySpacingFolderEnabled(map) {
  const normalized = normalizeSpacingFolderEnabled(map);
  return SPACING_FOLDER_BUNDLE_IDS.some((id) => normalized[id] === true);
}

/**
 * 켠 묶음의 moduleIds를 스펙 순서(묶음 간·안)로 펼친다.
 * @param {Record<string, boolean> | null | undefined} map
 * @returns {{ bundleId: SpacingFolderBundleId, moduleId: string }[]}
 */
export function listEnabledSpacingModuleRefs(map) {
  const normalized = normalizeSpacingFolderEnabled(map);
  /** @type {{ bundleId: SpacingFolderBundleId, moduleId: string }[]} */
  const out = [];
  for (const bundle of SPACING_FOLDER_BUNDLES) {
    if (!normalized[bundle.bundleId]) continue;
    for (const moduleId of bundle.moduleIds) {
      out.push({ bundleId: bundle.bundleId, moduleId });
    }
  }
  return out;
}

/**
 * @param {string} bundleId
 * @returns {SpacingFolderBundleDef | undefined}
 */
export function getSpacingFolderBundle(bundleId) {
  return SPACING_FOLDER_BUNDLES.find((b) => b.bundleId === bundleId);
}

/**
 * @param {string} bundleId
 */
export function spacingCategoryForBundle(bundleId) {
  return `spacing:${bundleId}`;
}
