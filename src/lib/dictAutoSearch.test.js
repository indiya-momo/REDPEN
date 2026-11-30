import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SPELLING_QUOTA_RULES_UI, migrateBuiltInEnabled } from './builtInRules.js';
import { countActiveRules, countBuiltInActiveRules, countSpellingRuleActiveRules } from './activeRuleCount.js';
import {
  DICT_AUTO_SEARCH_NOUN_ID,
  DICT_AUTO_SEARCH_NOUN_LABEL,
  isAnyDictAutoSearchEnabled,
  DICT_AUTO_SEARCH_PRONOUN_ID,
  DICT_AUTO_SEARCH_PRONOUN_LABEL,
  DICT_AUTO_NOUN_DIVIDER,
  DICT_AUTO_PRONOUN_DIVIDER,
  buildDictAutoSearchGroups,
  findDictAutoSearchHits,
} from './dictAutoSearch.js';
import { LISTED_NOUN_JOIN_EXCEPT } from './listedNounJoinExcept.js';
import { buildSpellingRuleBundles } from './spellingRuleBundles.js';
import {
  clearStdictPosIndexCache,
  isStdictCommonNoun,
  isStdictPronoun,
  setStdictPosIndexForTests,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';

function suggested(text, kind) {
  return Object.fromEntries(
    findDictAutoSearchHits(text, kind).map((hit) => [hit.matchedText, hit.suggestedText]),
  );
}

describe('사전 자동 검색', () => {
  /** @type {import('./stdictPosIndex.js').StdictPosIndexData} */
  let posIndexData;

  beforeAll(() => {
    posIndexData = JSON.parse(
      readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
    );
    setStdictPosIndexForTests(posIndexData);
    expect(stdictPosIndexBareKeyCount()).toBeGreaterThan(1000);
  });

  afterAll(() => {
    clearStdictPosIndexCache();
  });

  it('명사 폴더·대명사 폴더 안에 항목이 있고 기본은 꺼져 있다', () => {
    const bundles = buildSpellingRuleBundles(SPELLING_QUOTA_RULES_UI);
    const noun = bundles.find((bundle) => bundle.label === DICT_AUTO_NOUN_DIVIDER);
    const pronoun = bundles.find((bundle) => bundle.label === DICT_AUTO_PRONOUN_DIVIDER);
    expect(noun?.rules.some((rule) => rule.displayLabel === DICT_AUTO_SEARCH_NOUN_LABEL)).toBe(
      true,
    );
    expect(
      pronoun?.rules.some((rule) => rule.displayLabel === DICT_AUTO_SEARCH_PRONOUN_LABEL),
    ).toBe(true);
    expect(migrateBuiltInEnabled({}, null)[DICT_AUTO_SEARCH_NOUN_ID]).toBe(false);
    expect(migrateBuiltInEnabled({}, null)[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(false);
  });

  it('사전 자동 검색만 켜도 맞춤법 활성 수·검사 가능 여부에 잡힌다', () => {
    const only = { [DICT_AUTO_SEARCH_NOUN_ID]: true };
    expect(isAnyDictAutoSearchEnabled(only)).toBe(true);
    expect(isAnyDictAutoSearchEnabled({ [DICT_AUTO_SEARCH_NOUN_ID]: false })).toBe(false);
    expect(countSpellingRuleActiveRules({ builtInEnabled: only })).toBe(1);
    expect(countBuiltInActiveRules({ builtInEnabled: only })).toBe(1);
    expect(countActiveRules({ builtInEnabled: only, cautionEnabled: {} })).toBeGreaterThanOrEqual(1);
  });

  it('두 칸 이상이면 붙여 쓴 품사로 제안한다', () => {
    expect(suggested('긴 긴 밤, 마음 속', 'noun')).toEqual({
      '긴 긴 밤': '긴긴밤',
      '마음 속': '마음속',
    });
    expect(isStdictPronoun('그편')).toBe(true);
    expect(isStdictCommonNoun('그편')).toBe(false);
    expect(suggested('그 편', 'pronoun')).toEqual({});
    expect(suggested('그 편', 'noun')).toEqual({});
  });

  it('세는 수와 단위 명사끼리의 경계는 붙이지 않고, 자간 띄움은 붙인다', () => {
    expect(suggested('학교 수', 'noun')).toEqual({});
    expect(suggested('사람 수', 'noun')).toEqual({});
    expect(suggested('수 명', 'noun')).toEqual({});
    expect(suggested('입국자 수 명', 'noun')).toEqual({});
    expect(suggested('개 시', 'noun')).toEqual({});
    expect(suggested('구 분', 'noun')).toEqual({});
    expect(suggested('발 행 일', 'noun')).toEqual({ '발 행 일': '발행일' });
    expect(suggested('발 행 처', 'noun')).toEqual({ '발 행 처': '발행처' });
    expect(suggested('전통 문화', 'noun')).toEqual({ '전통 문화': '전통문화' });
    // 여는 괄호·따옴표 바로 뒤는 어절의 시작이다
    expect(suggested('(전통 문화)', 'noun')).toEqual({ '전통 문화': '전통문화' });
    expect(suggested('「전통 문화」', 'noun')).toEqual({ '전통 문화': '전통문화' });
    expect(suggested('“전통 문화”', 'noun')).toEqual({ '전통 문화': '전통문화' });
    expect(suggested('각 국', 'noun')).toEqual({});
    expect(suggested('등 도', 'noun')).toEqual({});
  });

  it('숫자 바로 뒤면 건너뛰고, 만·조는 수사라 숫자 없어도 건너뛴다', () => {
    expect(suggested('3만 명', 'noun')).toEqual({});
    expect(suggested('2조 원', 'noun')).toEqual({});
    expect(suggested('만 명', 'noun')).toEqual({});
    expect(isStdictCommonNoun('만명')).toBe(true);
    expect(isStdictCommonNoun('조원')).toBe(true);
  });

  it('마지막이 아닌 조각이 관형사·수사이거나 색인에 없으면 건너뛴다', () => {
    expect(suggested('천 년', 'noun')).toEqual({});
    expect(suggested('한 걸음', 'noun')).toEqual({});
    expect(suggested('큰 항아리', 'noun')).toEqual({});
    expect(suggested('밝은 색', 'noun')).toEqual({});
    expect(suggested('살아 생전', 'noun')).toEqual({});
    expect(suggested('발 행 일', 'noun')).toEqual({ '발 행 일': '발행일' });
  });

  it('앞이 공백·줄 시작이 아니거나 한 글자+한 글자면 건너뛰고, 세 조각은 남긴다', () => {
    expect(suggested('하면 안 되다', 'noun')).toEqual({});
    expect(suggested('다.전통 문화', 'noun')).toEqual({});
    expect(suggested('다. 전통 문화', 'noun')).toEqual({ '전통 문화': '전통문화' });
    expect(suggested('줄 때', 'noun')).toEqual({});
    expect(suggested('방 안', 'noun')).toEqual({});
    expect(suggested('긴 목', 'noun')).toEqual({});
    expect(suggested('집 안', 'noun')).toEqual({});
    expect(suggested('봄 날', 'noun')).toEqual({});
    expect(suggested('발 행 일', 'noun')).toEqual({ '발 행 일': '발행일' });
    expect(suggested('발 행 처', 'noun')).toEqual({ '발 행 처': '발행처' });
    expect(suggested('마음 속', 'noun')).toEqual({ '마음 속': '마음속' });
    expect(suggested('전통 문화', 'noun')).toEqual({ '전통 문화': '전통문화' });
  });

  it('예외는 명사·대명사 모두 침묵한다', () => {
    expect([...LISTED_NOUN_JOIN_EXCEPT]).toEqual([
      '머리 속',
      '코 속',
      '뼈 속',
      '피 속',
      '바다 속',
      '귀 속',
      '비 속',
      '이 중',
      '등 도',
    ]);
    for (const pair of LISTED_NOUN_JOIN_EXCEPT) {
      expect(findDictAutoSearchHits(pair, 'noun'), pair).toEqual([]);
      expect(findDictAutoSearchHits(pair, 'pronoun'), pair).toEqual([]);
    }
  });

  it('뜻이 달라지는 폴더의 띄어 쓴 줄기는 자동 검색하지 않는다', () => {
    expect(suggested('배 속', 'noun')).toEqual({});
    expect(suggested('큰 집', 'noun')).toEqual({});
    expect(suggested('작은 집', 'noun')).toEqual({});
    expect(suggested('큰 방', 'noun')).toEqual({});
    expect(suggested('작은 방', 'noun')).toEqual({});
    expect(suggested('큰 소리', 'noun')).toEqual({});
    expect(suggested('한 번', 'noun')).toEqual({});
    expect(suggested('마음 속', 'noun')).toEqual({ '마음 속': '마음속' });
  });

  it('뜻풀이 → 키는 자동 검색만 건너뛰고 색인 조회는 남긴다', () => {
    expect(isStdictCommonNoun('몇일')).toBe(true);
    expect(isStdictCommonNoun('낯색')).toBe(true);
    expect(isStdictCommonNoun('간막이')).toBe(true);
    expect(suggested('몇 일', 'noun')).toEqual({});
    expect(suggested('낯 색', 'noun')).toEqual({});
    expect(suggested('전통 문화', 'noun')).toEqual({ '전통 문화': '전통문화' });
  });

  it('항목이 꺼지면 내지 않고, 시트와 같은 구간은 시트만 남긴다', () => {
    const pages = [{ pageNum: 1, text: '마음 속 그리고 전통 문화' }];
    expect(buildDictAutoSearchGroups(pages, [], { noun: false, pronoun: false })).toEqual([]);
    const open = buildDictAutoSearchGroups(pages, [], { noun: true, pronoun: false });
    expect(open.map((group) => group.label)).toEqual([
      '마음 속 → 마음속',
      '전통 문화 → 전통문화',
    ]);
    expect(open.every((group) => group.category === 'spelling')).toBe(true);
    expect(open.every((group) => group.dividerLabel === DICT_AUTO_NOUN_DIVIDER)).toBe(true);
    expect(open.every((group) => group.spellingRuleId === DICT_AUTO_SEARCH_NOUN_ID)).toBe(true);
    expect(open.every((group) => group.tip.includes('제2항'))).toBe(true);
    expect(open[0].instances.map((inst) => inst.suggestedText)).toEqual(['마음속']);
    expect(open[1].instances.map((inst) => inst.suggestedText)).toEqual(['전통문화']);
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 0, matchedText: '마음 속' }],
      },
    ];
    const filtered = buildDictAutoSearchGroups(pages, sheet, { noun: true });
    expect(filtered.map((group) => group.label)).toEqual(['전통 문화 → 전통문화']);
  });

  it('띄어쓰기 폴더와 같은 구간은 내지 않고, 검수는 합쳐진 결과를 넘긴다', () => {
    const pages = [{ pageNum: 1, text: '마음 속 그리고 전통 문화' }];
    const grouped = [];
    const merged = [
      {
        category: 'spacing:unlistedNounNoun',
        instances: [{ pageNum: 1, index: 0, matchedText: '마음 속' }],
      },
    ];
    expect(
      buildDictAutoSearchGroups(pages, grouped, { noun: true }).map((group) => group.label),
    ).toEqual(['마음 속 → 마음속', '전통 문화 → 전통문화']);
    expect(
      buildDictAutoSearchGroups(pages, merged, { noun: true }).map((group) => group.label),
    ).toEqual(['전통 문화 → 전통문화']);
    const hookSrc = readFileSync(new URL('../hooks/useRuleCheck.js', import.meta.url), 'utf8');
    expect(hookSrc).toMatch(/buildDictAutoSearchGroups\(\s*pageTexts,\s*merged,/);
    expect(hookSrc).not.toMatch(/buildDictAutoSearchGroups\(\s*pageTexts,\s*grouped,/);
  });

  it('같은 쌍은 한 카드에 쪽만 모으고, 대명사 쌍은 따로 둔다', () => {
    const pages = [
      { pageNum: 42, text: '전통 문화, 마음 속' },
      { pageNum: 43, text: '전통 문화, 그 편' },
    ];
    const groups = buildDictAutoSearchGroups(pages, [], { noun: true, pronoun: true });
    const byLabel = Object.fromEntries(groups.map((group) => [group.label, group]));
    expect(byLabel['전통 문화 → 전통문화'].instances.map((inst) => inst.pageNum)).toEqual([
      42, 43,
    ]);
    expect(byLabel['마음 속 → 마음속'].instances.map((inst) => inst.pageNum)).toEqual([42]);
    expect(byLabel['그 편 → 그편']).toBeUndefined();
  });

  it('색인이 없으면 내지 않는다', () => {
    clearStdictPosIndexCache();
    expect(findDictAutoSearchHits('마음 속', 'noun')).toEqual([]);
    setStdictPosIndexForTests(posIndexData);
  });

  it('시트 행 살아 생전은 남고, 긴 긴 밤·무염 식사·생 과일은 빠진다', () => {
    const rows = JSON.parse(
      readFileSync(new URL('../data/spelling-rules.json', import.meta.url), 'utf8'),
    );
    const finds = new Set(rows.map((row) => row.find));
    expect(finds.has('살아 생전')).toBe(true);
    expect(finds.has('긴 긴 밤')).toBe(false);
    expect(finds.has('무염 식사')).toBe(false);
    expect(finds.has('생 과일')).toBe(false);
  });
});
