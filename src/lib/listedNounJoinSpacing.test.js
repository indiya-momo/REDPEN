import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LISTED_NOUN_JOIN_EXCEPT } from './listedNounJoinExcept.js';
import {
  LISTED_NOUN_JOIN_LABEL,
  findListedNounJoinHits,
} from './listedNounJoinSpacing.js';
import { mergeSpacingFolderIntoSpellingResults } from './spacingFolderCheck.js';
import { defaultSpacingFolderEnabled } from './spacingFolderBundles.js';
import {
  clearStdictPosIndexCache,
  isStdictCommonNoun,
  setStdictPosIndexForTests,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';
import { findUnlistedPosNounSpacingHits } from './unlistedPosNounSpacing.js';

function bySuggested(text) {
  return Object.fromEntries(
    findListedNounJoinHits(text).map((hit) => [hit.matchedText, hit.suggestedText]),
  );
}

describe('사전에 등재된 합성 명사 붙임', () => {
  beforeAll(() => {
    const data = JSON.parse(
      readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
    );
    setStdictPosIndexForTests(data);
    expect(stdictPosIndexBareKeyCount()).toBeGreaterThan(1000);
  });

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('A1 표본은 붙여 쓴 명사로 제안한다', () => {
    expect(bySuggested('마음 속, 봄 날, 밝은 색, 그 중')).toEqual({
      '마음 속': '마음속',
      '봄 날': '봄날',
      '밝은 색': '밝은색',
      '그 중': '그중',
    });
  });

  it('예외 쌍은 침묵한다', () => {
    for (const pair of LISTED_NOUN_JOIN_EXCEPT) {
      expect(findListedNounJoinHits(pair), pair).toEqual([]);
      const around = findListedNounJoinHits(`앞 ${pair} 뒤`);
      const joinedPair = around.some(
        (hit) => hit.matchedText.replace(/[ \t\u00A0\u3000]+/g, ' ') === pair,
      );
      expect(joinedPair, pair).toBe(false);
    }
  });

  it('예외 가운데 붙여 쓴 키가 일반 명사인 것은 목록이 막는다', () => {
    for (const pair of ['귀 속', '비 속', '이 중', '큰 집', '작은 집', '큰 방', '작은 방', '큰 소리']) {
      const joined = pair.replace(' ', '');
      expect(isStdictCommonNoun(joined), joined).toBe(true);
      expect(findListedNounJoinHits(pair), pair).toEqual([]);
    }
  });

  it('사이시옷 없는 붙임은 명사가 아니어서, 예외가 없어도 바른 표기를 만들지 않는다', () => {
    for (const pair of ['머리 속', '코 속', '뼈 속', '피 속', '바다 속']) {
      expect(isStdictCommonNoun(pair.replace(' ', '')), pair).toBe(false);
    }
  });

  it('묶음이 꺼지면 마음 속을 내지 않는다', () => {
    expect(defaultSpacingFolderEnabled().listedNounJoin).toBe(false);
    const pages = [{ pageNum: 1, text: '마음 속과 봄 날' }];
    const off = mergeSpacingFolderIntoSpellingResults(pages, [], {
      listedNounJoin: false,
      nonAeoAux: false,
    });
    expect(off).toEqual([]);
    const defaults = mergeSpacingFolderIntoSpellingResults(
      pages,
      [],
      defaultSpacingFolderEnabled(),
    );
    expect(defaults.some((group) => group.category === 'spacing:listedNounJoin')).toBe(
      false,
    );
  });

  it('켜면 제2항 카드로 붙고, 시트와 겹치면 그 구간만 빠진다', () => {
    const pages = [{ pageNum: 1, text: '마음 속 그리고 봄 날' }];
    const enabled = { listedNounJoin: true, nonAeoAux: false };
    const groups = mergeSpacingFolderIntoSpellingResults(pages, [], enabled);
    expect(groups).toHaveLength(1);
    expect(groups[0].category).toBe('spacing:listedNounJoin');
    expect(groups[0].label).toBe(LISTED_NOUN_JOIN_LABEL);
    expect(groups[0].tip).toContain('제2항');
    expect(groups[0].instances.map((inst) => inst.suggestedText)).toEqual([
      '마음속',
      '봄날',
    ]);
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 0, matchedText: '마음 속' }],
      },
    ];
    const filtered = mergeSpacingFolderIntoSpellingResults(pages, sheet, enabled);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].instances.map((inst) => inst.suggestedText)).toEqual(['봄날']);
  });

  it('미등재 명사 묶음과 같은 구간을 서로 뒤집지 않는다', () => {
    const closed = '무릎위와 마음속';
    expect(findUnlistedPosNounSpacingHits(closed).map((hit) => hit.suggestedText)).toEqual([
      '무릎 위와',
    ]);
    expect(findListedNounJoinHits(closed)).toEqual([]);

    const spaced = '무릎 위와 마음 속';
    expect(findUnlistedPosNounSpacingHits(spaced)).toEqual([]);
    expect(bySuggested(spaced)).toEqual({ '마음 속': '마음속' });

    const pages = [{ pageNum: 1, text: '무릎위와 마음 속' }];
    const groups = mergeSpacingFolderIntoSpellingResults(pages, [], {
      listedNounJoin: true,
      unlistedNounNoun: true,
      nonAeoAux: false,
    });
    const suggested = groups.flatMap((group) =>
      group.instances.map((inst) => [group.category, inst.matchedText, inst.suggestedText]),
    );
    expect(suggested).toEqual([
      ['spacing:unlistedNounNoun', '무릎위와', '무릎 위와'],
      ['spacing:listedNounJoin', '마음 속', '마음속'],
    ]);
  });

  it('색인이 없으면 내지 않는다', () => {
    clearStdictPosIndexCache();
    expect(findListedNounJoinHits('마음 속')).toEqual([]);
    const data = JSON.parse(
      readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
    );
    setStdictPosIndexForTests(data);
  });
});
