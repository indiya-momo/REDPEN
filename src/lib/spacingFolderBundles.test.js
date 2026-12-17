import { describe, expect, it } from 'vitest';
import {
  PUNCT_PAIR_LABEL,
  PUNCT_SHAPE_LABEL,
} from './punctuationPairSpacing.js';
import { PUNCT_SPACING_LABEL } from './punctSpacing.js';
import {
  SPACING_FOLDER_BUNDLES,
  SPACING_FOLDER_BUNDLE_IDS,
  defaultSpacingFolderEnabled,
  getSpacingFolderBundle,
  isAnySpacingFolderEnabled,
  isSpacingFolderAlwaysOn,
  listEnabledSpacingModuleRefs,
  migrateSpacingFolderEnabled,
  normalizeSpacingFolderEnabled,
  SPACING_FOLDER_ENABLED_POLICY_VERSION,
  spacingCategoryForBundle,
} from './spacingFolderBundles.js';

describe('spacingFolderBundles', () => {
  it('defines bundles in spec order with expected moduleIds', () => {
    expect(SPACING_FOLDER_BUNDLES.map((b) => b.bundleId)).toEqual([
      'numberUnit',
      'dependentRieulKka',
      'punct',
      'punctShape',
      'punctPair',
      'nonAeoAux',
      'unlistedNounNoun',
      'latinAcronymJosa',
      'titleBracketMix',
      'josaAttach',
    ]);
    expect(getSpacingFolderBundle('numberUnit')?.moduleIds).toEqual([
      'numeral',
      'man-eok-jo',
      'digit-unit',
      'thousands-sep',
    ]);
    expect(getSpacingFolderBundle('dependentRieulKka')?.moduleIds).toEqual([
      'adnominal-dep',
      'n-ji',
      'digit-man',
      'n-ba',
      'rieul-kka',
    ]);
    expect(getSpacingFolderBundle('punct')?.moduleIds).toEqual(['punct', 'quote-go', 'sentence-end-paren-mix']);
    expect(getSpacingFolderBundle('punct')?.label).toBe(PUNCT_SPACING_LABEL);
    expect(getSpacingFolderBundle('punctShape')?.moduleIds).toEqual([
      'punct-shape',
    ]);
    expect(getSpacingFolderBundle('punctShape')?.label).toBe(PUNCT_SHAPE_LABEL);
    expect(getSpacingFolderBundle('punctPair')?.moduleIds).toEqual([
      'punct-pair',
    ]);
    expect(getSpacingFolderBundle('punctPair')?.label).toBe(PUNCT_PAIR_LABEL);
    expect(getSpacingFolderBundle('nonAeoAux')?.moduleIds).toEqual([
      'non-aeo-aux',
      'ji-anha',
    ]);
    expect(getSpacingFolderBundle('unlistedNounNoun')?.moduleIds).toEqual([
      'unlisted-noun-noun',
    ]);
    expect(getSpacingFolderBundle('unlistedNounNoun')?.tipLines.join('')).toContain(
      '제2항',
    );
    expect(getSpacingFolderBundle('nonAeoAux')?.label).toBe(
      '본(-아/-어) + 보조용언 아닌 경우 [47항]',
    );
    expect(getSpacingFolderBundle('nonAeoAux')?.example).toEqual({
      find: '먹지마',
      replace: '먹지˅마',
    });
    expect(getSpacingFolderBundle('unlistedNounNoun')?.label).toBe(
      '사전에 등재되지 않은 명사+명사 [2항]',
    );
    expect(getSpacingFolderBundle('unlistedNounNoun')?.example).toEqual({
      find: '무릎위',
      replace: '무릎˅위',
    });
    expect(getSpacingFolderBundle('latinAcronymJosa')?.moduleIds).toEqual([
      'latin-josa',
    ]);
    expect(getSpacingFolderBundle('latinAcronymJosa')?.label).toBe(
      '영문 약어 뒤 조사',
    );
    expect(getSpacingFolderBundle('latinAcronymJosa')?.example).toEqual({
      find: 'SNS을',
      replace: 'SNS를',
    });
    expect(getSpacingFolderBundle('titleBracketMix')?.moduleIds).toEqual([
      'title-bracket-mix',
      'middle-dot-mix',
    ]);
    expect(getSpacingFolderBundle('titleBracketMix')?.label).toBe(
      '같은 항목 기호 모양',
    );
    expect(getSpacingFolderBundle('josaAttach')?.moduleIds).toEqual([
      'josa-attach',
      'mot-gat',
    ]);
    expect(getSpacingFolderBundle('josaAttach')?.label).toBe('붙여 쓰는 경우');
    expect(getSpacingFolderBundle('josaAttach')?.example).toEqual({
      find: '일 투성이',
      replace: '일투성이',
    });
  });

  it('띄어쓰기 폴더는 기본 켜고 기호 모양·짝 맞춤만 기본 끔', () => {
    expect(defaultSpacingFolderEnabled()).toEqual({
      numberUnit: true,
      dependentRieulKka: true,
      punct: true,
      punctShape: false,
      punctPair: false,
      nonAeoAux: true,
      unlistedNounNoun: true,
      latinAcronymJosa: true,
      titleBracketMix: true,
      josaAttach: true,
    });
    expect(isSpacingFolderAlwaysOn('punct')).toBe(true);
    expect(isSpacingFolderAlwaysOn('punctShape')).toBe(false);
    expect(isSpacingFolderAlwaysOn('punctPair')).toBe(false);
  });

  it('normalize는 저장값을 유지하고 없는 칸만 기본값을 채운다', () => {
    expect(
      normalizeSpacingFolderEnabled({
        numberUnit: false,
        dependentRieulKka: false,
        punct: false,
        punctShape: true,
        punctPair: false,
        nonAeoAux: false,
        unlistedNounNoun: false,
        latinAcronymJosa: false,
        titleBracketMix: false,
        josaAttach: false,
        futureKey: true,
      }),
    ).toEqual({
      numberUnit: false,
      dependentRieulKka: false,
      punct: false,
      punctShape: true,
      punctPair: false,
      nonAeoAux: false,
      unlistedNounNoun: false,
      latinAcronymJosa: false,
      titleBracketMix: false,
      josaAttach: false,
    });
    expect(normalizeSpacingFolderEnabled({ numberUnit: false })).toEqual({
      numberUnit: false,
      dependentRieulKka: true,
      punct: true,
      punctShape: false,
      punctPair: false,
      nonAeoAux: true,
      unlistedNounNoun: true,
      latinAcronymJosa: true,
      titleBracketMix: true,
      josaAttach: true,
    });
    expect(normalizeSpacingFolderEnabled(null)).toEqual(
      defaultSpacingFolderEnabled(),
    );
  });

  it('옛 세트는 짝 맞춤을 한 번 끄고, 이후 켠 값은 유지한다', () => {
    expect(
      migrateSpacingFolderEnabled({ punctPair: true }, undefined).punctPair,
    ).toBe(false);
    expect(
      migrateSpacingFolderEnabled(
        { punctPair: true },
        SPACING_FOLDER_ENABLED_POLICY_VERSION,
      ).punctPair,
    ).toBe(true);
  });

  it('isAnySpacingFolderEnabled는 기본 켠 칸이 있으면 참, 전부 끄면 거짓', () => {
    expect(isAnySpacingFolderEnabled({})).toBe(true);
    expect(isAnySpacingFolderEnabled({ nonAeoAux: false })).toBe(true);
    const allOff = Object.fromEntries(
      SPACING_FOLDER_BUNDLE_IDS.map((id) => [id, false]),
    );
    expect(isAnySpacingFolderEnabled(allOff)).toBe(false);
  });

  it('listEnabledSpacingModuleRefs expands in bundle then module order', () => {
    const refs = listEnabledSpacingModuleRefs({
      punct: false,
      numberUnit: false,
    });
    expect(refs.map((r) => r.moduleId)).toEqual([
      'adnominal-dep',
      'n-ji',
      'digit-man',
      'n-ba',
      'rieul-kka',
      'non-aeo-aux',
      'ji-anha',
      'unlisted-noun-noun',
      'latin-josa',
      'title-bracket-mix',
      'middle-dot-mix',
      'josa-attach',
      'mot-gat',
    ]);
    expect(refs[0].bundleId).toBe('dependentRieulKka');
    expect(
      listEnabledSpacingModuleRefs({ punctShape: true, punctPair: true }).map(
        (r) => r.moduleId,
      ),
    ).toEqual([
      'numeral',
      'man-eok-jo',
      'digit-unit',
      'thousands-sep',
      'adnominal-dep',
      'n-ji',
      'digit-man',
      'n-ba',
      'rieul-kka',
      'punct',
      'quote-go',
      'sentence-end-paren-mix',
      'punct-shape',
      'punct-pair',
      'non-aeo-aux',
      'ji-anha',
      'unlisted-noun-noun',
      'latin-josa',
      'title-bracket-mix',
      'middle-dot-mix',
      'josa-attach',
      'mot-gat',
    ]);
  });

  it('spacingCategoryForBundle matches spacing:{bundleId}', () => {
    expect(spacingCategoryForBundle('dependentRieulKka')).toBe(
      'spacing:dependentRieulKka',
    );
  });
});
