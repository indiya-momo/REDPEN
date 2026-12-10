import { describe, expect, it } from 'vitest';
import spellingRulesJson from '../data/spelling-rules.json';
import { BUILT_IN_RULES } from './builtInRules.js';
import { runRuleCheck } from './ruleEngine.js';
import {
  buildSpellingCheckRuleFromBuiltIn,
  isHangulSyllable,
  spellingRuleNeedsLeadingHangulBoundary,
} from './spellingRuleEntry.js';

/** @param {import('./ruleTypes.js').Rule[]} rules @param {string} text */
function hits(rules, text) {
  const { results, errors } = runRuleCheck([{ pageNum: 1, text }], rules);
  expect(errors).toEqual([]);
  return results.flatMap((g) => g.instances.map((i) => i.matchedText));
}

const KEEP = [
  '건물 속에 들어갔다',
  '선물 속에 편지가',
  '음식물 속 이물질',
  '부산 속 풍경',
  '작품 속 인물',
  '수입 속 비중',
  '머리빗 속 먼지',
];

const DETECT = [
  ['깊은 물 속으로', '물 속'],
  ['깊은 산 속에서', '산 속'],
  ['물 속에서 헤엄쳤다', '물 속'],
  ['물 속', '물 속'],
  ['첫 줄\n물 속으로', '물 속'],
  ['("물 속")', '물 속'],
  ['그 품 속에서', '품 속'],
];

describe('맞춤법 띄어쓰기 규칙 — 앞 한글 경계', () => {
  const findsRule = buildSpellingCheckRuleFromBuiltIn({
    find: '물 속',
    replace: '물속',
    finds: ['물 속', '산 속', '품 속', '입 속', '빗 속'],
    enabled: true,
    builtIn: true,
    category: 'spelling',
  });
  const literalRule = buildSpellingCheckRuleFromBuiltIn({
    find: '물 속',
    replace: '물속',
    enabled: true,
    builtIn: true,
    category: 'spelling',
  });

  it('finds 묶음·단일 행 모두 경계 플래그가 켜진다', () => {
    expect(findsRule.spellingLeadingHangulBoundary).toBe(true);
    expect(literalRule.spellingLeadingHangulBoundary).toBe(true);
  });

  it.each(KEEP)('finds 묶음: 「%s」는 잡지 않는다', (text) => {
    expect(hits([findsRule], text)).toEqual([]);
  });

  it.each(KEEP.slice(0, 3))('단일 find 행: 「%s」는 잡지 않는다', (text) => {
    expect(hits([literalRule], text)).toEqual([]);
  });

  it.each(DETECT)('finds 묶음: 「%s」는 잡는다', (text, expected) => {
    expect(hits([findsRule], text)).toEqual([expected]);
  });

  it.each(DETECT.filter(([, e]) => e === '물 속'))(
    '단일 find 행: 「%s」는 잡는다',
    (text) => {
      expect(hits([literalRule], text)).toEqual(['물 속']);
    },
  );

  it('뒤 경계는 보지 않는다(조사·뒷글자 붙어도 잡음)', () => {
    expect(hits([findsRule], '물 속도 맑다')).toEqual(['물 속']);
  });

  it('한 문장에 오탐과 정탐이 섞이면 정탐만 남는다', () => {
    expect(hits([findsRule], '건물 속이 아니라 깊은 물 속이다')).toEqual([
      '물 속',
    ]);
  });

  it('외래어는 어절 중간 조각을 빼고, 어절 첫머리·고유명사+뒤 성분만 잡는다', () => {
    const brother = buildSpellingCheckRuleFromBuiltIn({
      find: '브라더',
      replace: '브러더',
      enabled: true,
      builtIn: true,
      category: 'loanword',
      dividerLabel: '외래어 표기법(영어)',
    });
    const turkey = buildSpellingCheckRuleFromBuiltIn({
      find: '터키',
      replace: '튀르키예',
      enabled: true,
      builtIn: true,
      category: 'loanword',
      dividerLabel: '외래어 표기법(영어)',
    });
    const head = buildSpellingCheckRuleFromBuiltIn({
      find: '시스',
      replace: '시스템',
      enabled: true,
      builtIn: true,
      category: 'loanword',
      dividerLabel: '외래어 표기법(영어)',
    });
    expect(brother.requireLeadingBoundary).toBe(true);
    expect(hits([turkey], '켄터키 치킨')).toEqual([]);
    expect(hits([head], '금융 시스')).toEqual(['시스']);
    // 리먼브라더스: Kiwi가 리먼=NNP로 나눌 때만 통과(단위 시험은 경계 복구만 확인)
    expect(hits([brother], '브라더스')).toEqual(['브라더']);

    // 줄 머리「켄터키」— lineStart+2 예외여도 같은 줄 한글 접두면 뺀다
    const text = '켄터키에서 공립';
    const items = [
      { str: text, transform: [10, 0, 0, 10, 0, 100], width: 80 },
    ];
    const itemRefs = [{ start: 0, end: text.length, itemIndex: 0 }];
    const { results, errors } = runRuleCheck(
      [{ pageNum: 1, text, items, itemRefs }],
      [turkey],
    );
    expect(errors).toEqual([]);
    expect(results.flatMap((g) => g.instances.map((i) => i.matchedText))).toEqual(
      [],
    );
  });

  it('붙여 쓴 오기 행(되요 등)은 경계를 켜지 않는다 — 안되요도 잡음', () => {
    const rule = buildSpellingCheckRuleFromBuiltIn({
      find: '되요',
      replace: '돼요',
      enabled: true,
      builtIn: true,
      category: 'spelling',
    });
    expect(rule.spellingLeadingHangulBoundary).toBeUndefined();
    expect(hits([rule], '그러면 안되요')).toEqual(['되요']);
  });

  it('allowAttachedPrefix면 경계를 끈다', () => {
    const rule = buildSpellingCheckRuleFromBuiltIn({
      find: '물 속',
      replace: '물속',
      enabled: true,
      allowAttachedPrefix: true,
    });
    expect(rule.spellingLeadingHangulBoundary).toBeUndefined();
    expect(hits([rule], '건물 속')).toEqual(['물 속']);
  });

  it('기본 opt-out 목록: 「것 뿐」은 「이것 뿐」도 잡는다', () => {
    const row = BUILT_IN_RULES.find((r) => r.find === '것 뿐');
    expect(row).toBeTruthy();
    const rule = buildSpellingCheckRuleFromBuiltIn({ ...row, enabled: true });
    expect(spellingRuleNeedsLeadingHangulBoundary(rule)).toBe(false);
    expect(hits([rule], '남은 건 이것 뿐이다')).toEqual(['것 뿐']);
  });

  describe('기본 opt-out 목록: 「듯 하」', () => {
    const rowOf = (find) => {
      const row = BUILT_IN_RULES.find((r) => r.find === find);
      expect(row).toBeTruthy();
      return buildSpellingCheckRuleFromBuiltIn({ ...row, enabled: true });
    };
    const deutHa = rowOf('듯 하');
    const geureolDeut = rowOf('그럴 듯');

    it('경계 검사를 끈다', () => {
      expect(spellingRuleNeedsLeadingHangulBoundary(deutHa)).toBe(false);
    });

    it.each([
      ['그럴듯 하다', ['듯 하']],
      ['비가 올듯 하다', ['듯 하']],
      ['비가 올 듯 하다', ['듯 하']],
    ])('「%s」를 잡는다', (text, expected) => {
      expect(hits([deutHa, geureolDeut], text)).toEqual(expected);
    });

    it('「그럴 듯 하다」는 「그럴 듯」 한 번만 잡는다(겹침 중복 없음)', () => {
      expect(hits([deutHa, geureolDeut], '그럴 듯 하다')).toEqual(['그럴 듯']);
    });
  });

  it('맞춤법이 아닌 일반 literal 규칙은 그대로(앞 한글 붙어도 잡음)', () => {
    expect(
      hits([{ find: '물 속', replace: '물속', enabled: true }], '건물 속'),
    ).toEqual(['물 속']);
  });

  it('번들 시트: 띄어 쓴 이형태만 있는 행만 경계가 켜진다', () => {
    const flagged = spellingRulesJson.filter((row) =>
      spellingRuleNeedsLeadingHangulBoundary(
        BUILT_IN_RULES.find((r) => r.find === row.find && r.replace === row.replace),
      ),
    );
    for (const row of flagged) {
      const variants = row.finds?.length >= 2 ? row.finds : [row.find];
      expect(variants.every((v) => /\s/.test(v.trim()))).toBe(true);
    }
    expect(flagged.some((r) => r.find === '봄 밤')).toBe(true);
    expect(flagged.some((r) => r.find === '것 뿐')).toBe(false);
    expect(flagged.some((r) => r.find === '듯 하')).toBe(false);
  });

  describe('루즈 → 루주: 시트 except 칸 제외어', () => {
    const luju = BUILT_IN_RULES.find((r) => r.find === '루즈');

    it('규칙 행에 시트 제외어가 들어간다', () => {
      expect(luju).toBeTruthy();
      expect(luju.excludeWords).toEqual(
        expect.arrayContaining(['크루즈', '블루즈', '드루즈', '라페루즈', '뮐루즈', '툴루즈']),
      );
    });

    it.each([
      ['크루즈 여행을 떠났다'],
      ['블루즈 음악을 들었다'],
      ['툴루즈에서 만났다'],
      ['산타크루즈 제도'],
    ])('「%s」는 잡지 않는다', (text) => {
      expect(hits([luju], text)).toEqual([]);
    });

    it.each([
      ['루즈 색 립스틱', '루즈'],
      ['그녀는 루즈를 발랐다', '루즈'],
      ['루즈\n색', '루즈'],
    ])('「%s」는 잡는다', (text, expected) => {
      expect(hits([luju], text)).toEqual([expected]);
    });

    it('어절 중간 「립루즈」「트럼프루즈」는 잡지 않는다', () => {
      expect(hits([luju], '립루즈를 고른다')).toEqual([]);
      expect(hits([luju], '트럼프루즈')).toEqual([]);
    });
  });

  it('isHangulSyllable', () => {
    expect(isHangulSyllable('가')).toBe(true);
    expect(isHangulSyllable('힣')).toBe(true);
    expect(isHangulSyllable('ㄱ')).toBe(false);
    expect(isHangulSyllable('a')).toBe(false);
    expect(isHangulSyllable(' ')).toBe(false);
    expect(isHangulSyllable(undefined)).toBe(false);
  });
});
