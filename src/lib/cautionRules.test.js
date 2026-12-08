import { describe, expect, it } from 'vitest';
import {
  CAUTION_RULES,
  CAUTION_SEARCH_RULES,
  buildCautionCheckRules,
  cautionFindPattern,
  cautionStemListPattern,
  cautionGroupDisplayLabel,
  cautionHighlightSpan,
  cautionItemTip,
  MEANING_SPLIT_TOGGLE_ID,
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  defaultCautionEnabled,
  dictAutoSearchSkipSpacedSurfaces,
  isCautionToggleOn,
  isMeaningChangeFolder,
  migrateCautionEnabled,
  CAUTION_ENABLED_POLICY_VERSION,
  CAUTION_RULES_FP,
  normalizeMatchMode,
} from './cautionRules.js';
import { runRuleCheck } from './ruleEngine.js';
import { buildPageText } from './pdfService.js';

function matches(pattern, text) {
  return new RegExp(pattern, 'gu').test(text);
}

describe('cautionFindPattern', () => {
  it('attached-before: 붙임만 (오른정도), 띄어 쓴 정도는 제외', () => {
    const find = cautionFindPattern('정도', 'attached-before');
    expect(matches(find, '오른정도')).toBe(true);
    expect(matches(find, '오른 정도')).toBe(false);
  });

  it('attached-before: 가지는 토큰 끝만 (물가지수 제외, 여름가지 포함)', () => {
    const find = cautionFindPattern('가지', 'attached-before');
    expect(matches(find, '여름가지')).toBe(true);
    expect(matches(find, '산가지')).toBe(true);
    expect(matches(find, '두 가지')).toBe(false);
    expect(matches(find, '물가지수')).toBe(false);
    expect(matches(find, '소비자물가지수')).toBe(false);
  });

  it('numeral-det-before: 수관형사+가지만, 동사·명사 붙임·이미 띄움은 제외', () => {
    const find = cautionFindPattern('가지', 'numeral-det-before');
    expect(matches(find, '두가지')).toBe(true);
    expect(matches(find, '세가지')).toBe(true);
    expect(matches(find, '몇가지')).toBe(true);
    expect(matches(find, '한가지를')).toBe(true);
    expect(matches(find, '한두가지')).toBe(true);
    expect(matches(find, '열가지.')).toBe(true);
    expect(matches(find, '두 가지')).toBe(false);
    expect(matches(find, '따라가지')).toBe(false);
    expect(matches(find, '여름가지')).toBe(false);
    expect(matches(find, '들어가지')).toBe(false);
    expect(matches(find, '물가지수')).toBe(false);
  });

  it('attached-before: 토큰 끝 뒤 문장부호·닫는 따옴표는 허용, 글자가 이어지면 제외', () => {
    const find = cautionFindPattern('데요', 'attached-before');
    expect(matches(find, '물리치려고 했데요.')).toBe(true);
    expect(matches(find, '생각된데요!')).toBe(true);
    expect(matches(find, '“했데요”')).toBe(true);
    expect(matches(find, '했데요')).toBe(true);
    expect(matches(find, '했데요라고')).toBe(false);
    const gaji = cautionFindPattern('가지', 'attached-before');
    expect(matches(gaji, '여름가지,')).toBe(true);
    expect(matches(gaji, '물가지수.')).toBe(false);
  });

  it('spaced-before: 쯤 — 앞 공백만 보며 뒤 조사(을)와 무관', () => {
    const find = cautionFindPattern('쯤', 'spaced-before');
    expect(matches(find, '일 년 쯤')).toBe(true);
    expect(matches(find, '일 년 쯤을')).toBe(true);
    expect(
      matches(find, '<세한도>만큼은 일 년 쯤을 더 고민하시다가'),
    ).toBe(true);
    expect(matches(find, '일년쯤')).toBe(false);
    expect(matches(find, '일 년쯤')).toBe(false);
  });

  it('spaced-before: 붙여야 하는데 띄어 씀 (앞말 1음절+)', () => {
    const findMan = cautionFindPattern('만', 'spaced-before');
    expect(matches(findMan, '그때 만')).toBe(true);
    expect(matches(findMan, '그때만')).toBe(false);

    const findGaryang = cautionFindPattern('가량', 'spaced-before');
    expect(matches(findGaryang, '삼 가량')).toBe(true);
    expect(matches(findGaryang, '다섯 배 가량 낮았다고 합니다.')).toBe(true);
    expect(matches(findGaryang, '다섯 배가량')).toBe(false);
  });

  it('spaced-before: 줄·문서 시작의 label+공백도 잡음 (이중 사람)', () => {
    const find = cautionFindPattern('이중', 'spaced-before');
    expect(matches(find, '이중 사람들에게 가장 친숙하고')).toBe(true);
    expect(matches(find, '문장.\n이중 사람들에게')).toBe(true);
    expect(matches(find, '가장 이중적인')).toBe(true);
    expect(matches(find, '이중인격')).toBe(false);
    expect(matches(find, '이중적인')).toBe(false);
  });

  it('sentence-end: 문장 끝(마침표·줄끝·문서 끝)만, 중간·어미 연결 제외', () => {
    const findDoe = cautionFindPattern('되', 'sentence-end');
    const findDwae = cautionFindPattern('돼', 'sentence-end');
    expect(matches(findDoe, '그게 되.')).toBe(true);
    expect(matches(findDwae, '그게 돼.')).toBe(true);
    expect(matches(findDwae, '돼!')).toBe(true);
    expect(matches(findDoe, '되')).toBe(true);
    expect(matches(findDoe, '되\n다음 줄')).toBe(true);
    expect(matches(findDoe, '그렇게 되요.')).toBe(false);
    expect(matches(findDoe, '되어 있다.')).toBe(false);
    expect(matches(findDwae, '돼요.')).toBe(false);
    expect(matches(findDwae, '안돼.')).toBe(false);
    expect(matches(findDoe, '문장 중간에 되 있다.')).toBe(false);
  });
  it('any-before: 붙임·띄움 모두 잡음', () => {
    const find = cautionFindPattern('정도', 'any-before');
    expect(matches(find, '오른정도')).toBe(true);
    expect(matches(find, '오른 정도')).toBe(true);
    expect(matches(find, '그정도')).toBe(true);
  });

  it('any-before: 앞말 없음·한 글자·띄움·붙임 모두 잡음', () => {
    const find = cautionFindPattern('만큼', 'any-before');
    expect(matches(find, '그만큼')).toBe(true);
    expect(matches(find, '이만큼')).toBe(true);
    expect(matches(find, '키 만큼')).toBe(true);
    expect(matches(find, '회상할만큼')).toBe(true);
    expect(matches(find, '만큼 큰')).toBe(true);
  });

  it('any-before: 만큼은 단어 중간(회상할→상할)에서 중복 매칭하지 않음', () => {
    const find = cautionFindPattern('만큼', 'any-before');
    const text = '회상할 만큼 강한 인상을';
    const re = new RegExp(find, 'gu');
    /** @type {string[]} */
    const hits = [];
    let m;
    while ((m = re.exec(text)) !== null) {
      hits.push(m[0]);
    }
    expect(hits).toEqual(['회상할 만큼']);
  });

  it('stem-list: stems 나열 형태를 그대로 잡음', () => {
    const find = cautionStemListPattern('놓아 주');
    expect(matches(find, '그는 놓아 주었다')).toBe(true);
    expect(matches(find, '놓아주었다')).toBe(true);

    const jun = cautionStemListPattern('놓아 준');
    expect(matches(jun, '놓아 준다')).toBe(true);
    expect(matches(jun, '놓아준다')).toBe(true);

    const gluedJun = cautionStemListPattern('놓아준');
    expect(matches(gluedJun, '놓아준다')).toBe(true);

    const gluedJu = cautionStemListPattern('놓아주');
    expect(matches(gluedJu, '놓아주었다')).toBe(true);
    expect(matches(gluedJu, '놓아 주었다')).toBe(false);
  });

  it('stem-list: 1음절 앞말도 stems에 넣으면 잡힘', () => {
    const find = cautionStemListPattern('도와 준');
    expect(matches(find, '도와 준 사람')).toBe(true);
    expect(matches(find, '도와준 사람')).toBe(true);
  });
});

describe('cautionHighlightSpan', () => {
  it('편집자 검토 하이라이트는 접사·조사 어간만', () => {
    expect(cautionHighlightSpan('회상할 만큼', ['만큼'])).toEqual({
      indexOffset: 4,
      text: '만큼',
    });
    expect(cautionHighlightSpan('회상할만큼', ['만큼'])).toEqual({
      indexOffset: 3,
      text: '만큼',
    });
    expect(cautionHighlightSpan('배 가량', ['가량', '쯤'])).toEqual({
      indexOffset: 2,
      text: '가량',
    });
  });

  it('끝 공백이 있어도 가는 stem을 잡는다', () => {
    expect(
      cautionHighlightSpan('가는 ', ['얇다', '가늘다', '가는']),
    ).toEqual({ indexOffset: 0, text: '가는' });
    expect(
      cautionHighlightSpan('마음 가는', ['가는', '가늘다']),
    ).toEqual({ indexOffset: 3, text: '가는' });
  });
});

describe('normalizeMatchMode (시트 별칭)', () => {
  it('ap-any / ap-space / ap-attach / stem-list', () => {
    expect(normalizeMatchMode('ap-any')).toBe('any-before');
    expect(normalizeMatchMode('ap-space')).toBe('spaced-before');
    expect(normalizeMatchMode('ap-attach')).toBe('attached-before');
    expect(normalizeMatchMode('stem-list')).toBe('stem-list');
    expect(normalizeMatchMode('sentence-end')).toBe('sentence-end');
    expect(normalizeMatchMode('sent-end')).toBe('sentence-end');
    expect(normalizeMatchMode('numeral-det-before')).toBe('numeral-det-before');
    expect(normalizeMatchMode('수관형사')).toBe('numeral-det-before');
    expect(normalizeMatchMode('spaced-stem')).toBe('stem-list');
  });

  it('space-stem은 stem-list, space 단독은 ap-space', () => {
    expect(normalizeMatchMode('space-stem')).toBe('stem-list');
    expect(normalizeMatchMode('space')).toBe('spaced-before');
  });
});

describe('cautionItemTip', () => {
  it('항목 tip이 있으면 그룹 tip보다 우선', () => {
    const group = { id: 'verb-verb', tip: '그룹 설명' };
    const item = { id: 'verb-verb-neal', tip: '늘이다/늘리다 설명' };
    expect(cautionItemTip(item, group)).toBe('늘이다/늘리다 설명');
  });

  it('항목 tip이 없으면 그룹 tip으로 대체', () => {
    const group = { id: 'g', tip: '그룹만' };
    const item = { id: 'i' };
    expect(cautionItemTip(item, group)).toBe('그룹만');
  });

  it('CAUTION_RULES는 항목별 tip을 갖는다', () => {
    const mat = CAUTION_RULES.find((r) => r.id === 'verb-verbi-mat');
    const neal = CAUTION_RULES.find((r) => r.id === 'verb-verb-neal');
    expect(mat?.tip).toContain('맞추다');
    expect(neal?.tip).toContain('늘이다');
    expect(mat?.tip).not.toBe(neal?.tip);
  });
});

describe('jubsa-garyang spaced-before', () => {
  it('배 가량 — 앞말 1음절도 검출', () => {
    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'jubsa-garyang']),
    );
    const rules = buildCautionCheckRules(enabled);
    const pages = [
      {
        pageNum: 150,
        text: '다섯 배 가량 낮았다고 합니다.',
        items: [],
        itemRefs: [],
      },
    ];
    const { results, errors } = runRuleCheck(pages, rules);
    expect(errors).toEqual([]);
    const texts = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(texts).toContain('배 가량');
  });

  it('일 년 쯤 — PDF에서 년·쯤이 붙어 추출되면 검출 안 됨', () => {
    const items = [
      { str: '일', transform: [12, 0, 0, 12, 48, 200], width: 12 },
      { str: '년', transform: [12, 0, 0, 12, 64, 200], width: 12 },
      { str: '쯤', transform: [12, 0, 0, 12, 76, 200], width: 12, hasEOL: true },
    ];
    const { text, itemRefs } = buildPageText(items);
    expect(text).toContain('년쯤');

    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'jubsa-garyang']),
    );
    const rules = buildCautionCheckRules(enabled);
    const { results } = runRuleCheck(
      [{ pageNum: 222, text, items, itemRefs }],
      rules,
    );
    const hits = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(hits).toEqual([]);

    const spaced = runRuleCheck(
      [
        {
          pageNum: 222,
          text: '<세한도>만큼은 일 년 쯤을 더 고민하시다가\n',
          items: [],
          itemRefs: [],
        },
      ],
      rules,
    ).results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(spaced).toContain('년 쯤');
  });
});

describe('dannoun-space-gaji numeral-det-before', () => {
  it('두가지·몇가지는 잡고 따라가지·여름가지는 제외', () => {
    const gaji = CAUTION_RULES.find((r) => r.id === 'dannoun-space-gaji');
    expect(gaji?.matchMode).toBe('numeral-det-before');
    const rules = buildCautionCheckRules({ 'dannoun-space-gaji': true });
    const { results, errors } = runRuleCheck(
      [
        {
          pageNum: 1,
          text: '두가지가 있다. 몇가지. 따라가지 마. 여름가지, 두 가지.',
        },
      ],
      rules,
    );
    expect(errors).toEqual([]);
    const hits = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(hits).toEqual(expect.arrayContaining(['두가지', '몇가지']));
    expect(hits.some((h) => h.includes('따라가지'))).toBe(false);
    expect(hits.some((h) => h.includes('여름가지'))).toBe(false);
    expect(hits).not.toContain('두 가지');
  });
});

describe('josa-uinoun-daero except', () => {
  it('그대로·절대로·반대로는 제외하고 마대로·갈 대로는 잡음', () => {
    const daero = CAUTION_RULES.find((r) => r.id === 'josa-uinoun-daero');
    expect(daero?.except).toEqual(
      expect.arrayContaining(['그대로', '절대로', '반대로']),
    );
    const rules = buildCautionCheckRules({ 'josa-uinoun-daero': true });
    const { results, errors } = runRuleCheck(
      [
        {
          pageNum: 1,
          text: '그대로 가라. 절대로 가지 마. 반대로 갔다. 마대로 했다. 갈 대로 가라.',
        },
      ],
      rules,
    );
    expect(errors).toEqual([]);
    const hits = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(hits).toEqual(expect.arrayContaining(['마대로', '갈 대로']));
    expect(hits.some((h) => h.includes('그대로'))).toBe(false);
    expect(hits.some((h) => h.includes('절대로'))).toBe(false);
    expect(hits.some((h) => h.includes('반대로'))).toBe(false);
  });
});

describe('caution except → excludePhrases', () => {
  it('바라보다: 매칭은 앞말+바라, except 바라보는 어간 뒤 이어짐으로 제외', () => {
    const rules = buildCautionCheckRules({ 'verb-verb-bara': true });
    const pages = [
      {
        pageNum: 1,
        text: '하늘을 바라보다. 그가 바라다. 그를 바라보는 눈.',
      },
    ];
    const { results, errors } = runRuleCheck(pages, rules);
    expect(errors).toEqual([]);
    const texts = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(texts).toContain('그가 바라');
    expect(texts).not.toContain('하늘을 바라');
    expect(texts).not.toContain('그를 바라');
  });

  it('except 목록과 통째 같으면 하이라이트 제외', () => {
    const find = cautionFindPattern('정도', 'attached-before');
    const rules = [
      {
        find,
        replace: '(검토)',
        enabled: true,
        pattern: 'regex',
        excludePhrases: ['여름정도'],
      },
    ];
    const pages = [{ pageNum: 1, text: '오른정도 여름정도 입니다.' }];
    const { results, errors } = runRuleCheck(pages, rules);
    expect(errors).toEqual([]);
    const texts = results.flatMap((g) => g.instances.map((i) => i.matchedText));
    expect(texts).toContain('오른정도');
    expect(texts).not.toContain('여름정도');
  });
});

describe('cautionGroupDisplayLabel', () => {
  it('title을 우선 표시한다', () => {
    expect(
      cautionGroupDisplayLabel({
        id: 'josa-uinoun',
        title: '조사·의존명사',
        tip: '긴 설명',
      }),
    ).toBe('조사·의존명사');
  });

  it('title이 없으면 짧은 tip을 쓴다', () => {
    expect(
      cautionGroupDisplayLabel({
        id: 'josa-busa',
        tip: '같이(조사·부사)',
      }),
    ).toBe('같이(조사·부사)');
  });

  it('긴 tip은 group id로 대체한다', () => {
    expect(
      cautionGroupDisplayLabel({
        id: 'uinoun-space',
        tip: '정도는 그만큼의 분량이나 수준을 뜻하는 의존명사',
      }),
    ).toBe('uinoun-space');
  });
});

describe('buildCautionCheckRules dividerLabel', () => {
  it('활성 caution 규칙에 dividerGroup·dividerLabel을 넣는다', () => {
    const sample = CAUTION_RULES.find((rule) => rule.id === 'josa-uinoun-mankum');
    expect(sample).toBeTruthy();
    const enabled = { [sample.id]: true };
    const rules = buildCautionCheckRules(enabled);
    expect(rules).toHaveLength(1);
    expect(rules[0].dividerGroup).toBe('josa-uinoun');
    expect(rules[0].dividerLabel).toBeTruthy();
  });
});

describe('뜻이 달라지는 폴더 접두', () => {
  it('명사·용언 등 접미가 붙은 이름도 같은 폴더로 본다', () => {
    expect(isMeaningChangeFolder('띄어쓰기로 뜻이 달라지는 경우')).toBe(true);
    expect(isMeaningChangeFolder('띄어쓰기로 뜻이 달라지는 경우(명사)')).toBe(
      true,
    );
    expect(isMeaningChangeFolder('띄어쓰기로 뜻이 달라지는 경우(용언 등)')).toBe(
      true,
    );
    expect(isMeaningChangeFolder('헷갈리기 쉬운 경우')).toBe(false);
  });

  it('명사 폴더의 띄어 쓴 줄기는 자동 검색 제외에 들어간다', () => {
    const skip = dictAutoSearchSkipSpacedSurfaces();
    expect(skip.has('큰 집')).toBe(true);
    expect(skip.has('한 번')).toBe(true);
    expect(skip.has('큰 소리')).toBe(true);
  });

  it('옛 정책 버전의 저장은 되·돼만 끈 기본으로 되돌린다', () => {
    const allOff = Object.fromEntries(
      CAUTION_SEARCH_RULES.map((r) => [r.id, false]),
    );
    const migrated = migrateCautionEnabled(allOff, CAUTION_RULES_FP, 5);
    expect(migrated['eogan-eomi-doei']).toBe(false);
    expect(
      CAUTION_SEARCH_RULES.every(
        (r) => r.id === 'eogan-eomi-doei' || migrated[r.id] === true,
      ),
    ).toBe(true);
  });

  it('되, 돼만 꺼지고 나머지 편집자 검토는 기본 켜짐이다', () => {
    const enabled = defaultCautionEnabled();
    expect(enabled['eogan-eomi-doei']).toBe(false);
    expect(enabled['noun-noun-han']).toBe(true);
    expect(enabled['noun-noun-daum']).toBe(true);
    expect(enabled['josa-busa-gachi']).toBe(true);
    expect(enabled['bon-bojo-notaboda']).toBe(true);
    expect(enabled['eogan-eomi-mot']).toBe(true);
    expect(
      CAUTION_SEARCH_RULES.every(
        (r) => r.id === 'eogan-eomi-doei' || enabled[r.id] === true,
      ),
    ).toBe(true);
  });
});

describe('뜻 갈림 체크박스(cautionEnabled)', () => {
  it('기본은 켜짐이고, 값이 없어도 켜짐으로 읽는다', () => {
    expect(defaultCautionEnabled()[MEANING_SPLIT_TOGGLE_ID]).toBe(true);
    expect(isCautionToggleOn({}, MEANING_SPLIT_TOGGLE_ID)).toBe(true);
    expect(isCautionToggleOn({ [MEANING_SPLIT_TOGGLE_ID]: false }, MEANING_SPLIT_TOGGLE_ID)).toBe(false);
    expect(defaultCautionEnabled()[UNLISTED_COMPOUND_NOUN_CAUTION_ID]).toBe(true);
    expect(isCautionToggleOn({}, UNLISTED_COMPOUND_NOUN_CAUTION_ID)).toBe(true);
    expect(
      isCautionToggleOn(
        { [UNLISTED_COMPOUND_NOUN_CAUTION_ID]: false },
        UNLISTED_COMPOUND_NOUN_CAUTION_ID,
      ),
    ).toBe(false);
  });

  it('저장된 맵에 키가 없으면 명사+명사는 켜고, 끈 값은 유지한다', () => {
    const legacy = migrateCautionEnabled({}, CAUTION_RULES_FP, CAUTION_ENABLED_POLICY_VERSION);
    expect(legacy[MEANING_SPLIT_TOGGLE_ID]).toBe(true);
    expect(legacy[UNLISTED_COMPOUND_NOUN_CAUTION_ID]).toBe(true);
    const savedOn = migrateCautionEnabled(
      { [UNLISTED_COMPOUND_NOUN_CAUTION_ID]: true },
      CAUTION_RULES_FP,
      CAUTION_ENABLED_POLICY_VERSION,
    );
    expect(savedOn[UNLISTED_COMPOUND_NOUN_CAUTION_ID]).toBe(true);
    const off = migrateCautionEnabled(
      { [MEANING_SPLIT_TOGGLE_ID]: false, [UNLISTED_COMPOUND_NOUN_CAUTION_ID]: false },
      CAUTION_RULES_FP,
      CAUTION_ENABLED_POLICY_VERSION,
    );
    expect(off[MEANING_SPLIT_TOGGLE_ID]).toBe(false);
    expect(off[UNLISTED_COMPOUND_NOUN_CAUTION_ID]).toBe(false);
  });

  it('검사 규칙으로는 만들지 않는다', () => {
    const rules = buildCautionCheckRules(defaultCautionEnabled());
    expect(rules.some((r) => String(r.ruleId ?? r.find).includes(MEANING_SPLIT_TOGGLE_ID))).toBe(false);
    expect(
      rules.some((r) => String(r.ruleId ?? r.find).includes(UNLISTED_COMPOUND_NOUN_CAUTION_ID)),
    ).toBe(false);
  });
});
