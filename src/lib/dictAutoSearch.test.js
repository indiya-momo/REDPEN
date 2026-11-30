import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { migrateBuiltInEnabled } from './builtInRules.js';
import { DICT_AUTO_SEARCH_NOUN_ID, DICT_AUTO_SEARCH_PRONOUN_ID } from './dictAutoSearch.js';
import {
  applyDictAutoSearchEnabled,
  buildDictAutoSearchGroups,
  findDictAutoSearchHits,
  insertDictAutoSearchRules,
} from './dictAutoSearch.js';
import { clearStdictPosIndexCache, setStdictPosIndexForTests } from './stdictPosIndex.js';

const posIndexData = JSON.parse(
  readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
);

function cautionSuggested(groups) {
  return groups.flatMap((group) =>
    (group.instances ?? [])
      .filter((inst) => inst.dest === 'caution')
      .map((inst) => inst.pairReplace ?? inst.suggestedText),
  );
}

describe('dictAutoSearch', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(posIndexData);
  });

  it('명사는 기본 끄기, 대명사는 기본 끄기', () => {
    const map = applyDictAutoSearchEnabled({}, null);
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(false);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(false);
  });

  it('저장값이 true일 때만 켠다', () => {
    const map = applyDictAutoSearchEnabled(
      {},
      { [DICT_AUTO_SEARCH_NOUN_ID]: true, [DICT_AUTO_SEARCH_PRONOUN_ID]: true },
    );
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(true);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(true);
  });

  it('migrateBuiltInEnabled에서 명사 기본은 끄기', () => {
    const map = migrateBuiltInEnabled({}, []);
    expect(map[DICT_AUTO_SEARCH_NOUN_ID]).toBe(false);
    expect(map[DICT_AUTO_SEARCH_PRONOUN_ID]).toBe(false);
  });

  it('A1·A2 뒤에 자동 검색 규칙을 끼운다', () => {
    const rules = insertDictAutoSearchRules([
      { ruleId: 'a1', dividerGroup: 'A1' },
      { ruleId: 'a2', dividerGroup: 'A2' },
    ]);
    expect(rules.map((rule) => rule.ruleId)).toEqual([
      'a1',
      DICT_AUTO_SEARCH_NOUN_ID,
      'a2',
      DICT_AUTO_SEARCH_PRONOUN_ID,
    ]);
  });

  it('명사 자동 검색은 한 글자+한 글자를 빼고, 세 조각은 남긴다', () => {
    const hits = findDictAutoSearchHits(
      '봄 날, 집 안, 후 한, 마음 속, 전통 문화, 발 행 일',
      'noun',
    );
    expect(hits.map((hit) => hit.suggestedText)).toEqual(['마음속', '전통문화', '발행일']);
    expect(hits.every((hit) => hit.dest === 'spelling')).toBe(true);
  });

  it('앞 조각이 색인에 없으면 건너뛴다', () => {
    expect(findDictAutoSearchHits('큰 집, 밝은 달, 살아 생전', 'noun')).toEqual([]);
  });

  it('앞 조각이 관형사·수사이고 붙인 꼴이 명사면 검토로 보낸다', () => {
    const hits = findDictAutoSearchHits('한 걸음, 이 불감, 존 재 감', 'noun');
    expect(hits.map((hit) => ({ suggested: hit.suggestedText, dest: hit.dest }))).toEqual([
      { suggested: '한걸음', dest: 'caution' },
      { suggested: '이불감', dest: 'caution' },
      { suggested: '존재감', dest: 'caution' },
    ]);
  });

  it('대명사 그 편은 맞춤법으로 붙인다', () => {
    const hits = findDictAutoSearchHits('그 편', 'pronoun');
    expect(hits.map((hit) => ({ suggested: hit.suggestedText, dest: hit.dest }))).toEqual([
      { suggested: '그편', dest: 'spelling' },
    ]);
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
    expect(byLabel['그 편 → 그편'].spellingRuleId).toBe(DICT_AUTO_SEARCH_PRONOUN_ID);
    expect(byLabel['그 편 → 그편'].tip).toContain('제2항');
    expect(byLabel['그 편 → 그편'].instances.map((inst) => inst.pageNum)).toEqual([43]);
  });

  it('관형사·수사 검토는 뜻갈림 명사 폴더 카드로 낸다', () => {
    const pages = [
      { pageNum: 52, text: '한 걸음 가까이' },
      { pageNum: 68, text: '이 불감 벽면에' },
    ];
    const groups = buildDictAutoSearchGroups(pages, [], { noun: true });
    const byLabel = Object.fromEntries(groups.map((group) => [group.label, group]));
    expect(byLabel['한 걸음, 한걸음']?.category).toBe('caution');
    expect(byLabel['한 걸음, 한걸음']?.dividerLabel).toBe(
      '띄어쓰기로 뜻이 달라지는 경우(명사)',
    );
    expect(byLabel['한 걸음, 한걸음']?.instances.map((inst) => inst.pageNum)).toEqual([52]);
    expect(byLabel['이 불감, 이불감']?.category).toBe('caution');
    expect(cautionSuggested(groups)).toEqual(['한걸음', '이불감']);
  });

  it('시트에 이미 잡힌 구간은 자동 검색에서 뺀다', () => {
    const pages = [{ pageNum: 1, text: '전통 문화 마음 속' }];
    const sheet = [
      {
        category: 'spelling',
        instances: [{ pageNum: 1, index: 0, matchedText: '전통 문화' }],
      },
    ];
    const groups = buildDictAutoSearchGroups(pages, sheet, { noun: true });
    expect(groups.map((group) => group.label)).toEqual(['마음 속 → 마음속']);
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
