import { beforeAll, describe, expect, it } from 'vitest';
import {
  CAUTION_RULES,
  CAUTION_SEARCH_RULES,
  buildCautionCheckRules,
  cautionFindPattern,
  cautionStemListPattern,
  cautionGroupDisplayLabel,
  cautionHighlightSpan,
  cautionItemTip,
  meaningSplitChipParts,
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
import {
  DOE_DWAE_MATCH_MODE,
  enrichCautionDoeDwaeMorph,
  isKiwiDoeDwaeError,
} from './cautionDoeDwaeMorphFilter.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { loadKiwiNode, resolveKiwiNodePaths } from './kiwiMorph/loadNode.js';
import { runRuleCheck } from './ruleEngine.js';
import { buildPageText } from './pdfService.js';
import {
  clearMorphConnectionFailure,
  isMorphConnectionFailed,
} from './kiwiMorph/morphConnectionGate.js';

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

  it('kiwi-doe-dwae 별칭', () => {
    expect(normalizeMatchMode('kiwi-doe-dwae')).toBe('kiwi-doe-dwae');
    expect(normalizeMatchMode('kiwi-doei')).toBe('kiwi-doe-dwae');
    expect(normalizeMatchMode('doe-dwae')).toBe('kiwi-doe-dwae');
    expect(normalizeMatchMode('되돼')).toBe('kiwi-doe-dwae');
  });
});

describe('kiwi-doe-dwae matchMode', () => {
  it('stems는 글자(stem-list)로 찾는다', () => {
    const findDoe = cautionFindPattern('되', 'kiwi-doe-dwae');
    const findTypo = cautionFindPattern('됬', 'kiwi-doe-dwae');
    expect(matches(findDoe, '안되.')).toBe(true);
    expect(matches(findDoe, '되요')).toBe(true);
    expect(matches(findDoe, '되고')).toBe(true);
    expect(matches(findTypo, '됬다')).toBe(true);
    expect(matches(findTypo, '됐다')).toBe(false);
  });

  it('isKiwiDoeDwaeError: 돼고·됬은 표면 줄기라 morph 없이 유지', () => {
    expect(isKiwiDoeDwaeError(null, '돼고', 0, '돼고')).toBe(true);
    expect(isKiwiDoeDwaeError(null, '됬다', 0, '됬')).toBe(true);
  });

  it('isKiwiDoeDwaeError: 분석 없음만 실패로 세고, 빈 토큰은 세지 않는다', () => {
    clearMorphConnectionFailure();
    expect(isKiwiDoeDwaeError(null, '되다', 0, '되')).toBe(null);
    expect(isMorphConnectionFailed()).toBe(true);
    clearMorphConnectionFailure();
    expect(isKiwiDoeDwaeError({ tokens: [] }, '되다', 0, '되')).toBe(null);
    expect(isMorphConnectionFailed()).toBe(false);
  });

  it('isKiwiDoeDwaeError: 되/VV + SF는 지적, 되/VV + 요·고는 통과', () => {
    expect(
      isKiwiDoeDwaeError(
        {
          tokens: [
            { str: '안', tag: 'MAG', position: 0, length: 1 },
            { str: '되', tag: 'VV', position: 1, length: 1 },
            { str: '.', tag: 'SF', position: 2, length: 1 },
          ],
        },
        '안되.',
        1,
        '되',
      ),
    ).toBe(true);
    expect(
      isKiwiDoeDwaeError(
        {
          tokens: [
            { str: '되', tag: 'VV', position: 0, length: 1 },
            { str: '요', tag: 'EF', position: 1, length: 1 },
          ],
        },
        '되요',
        0,
        '되',
      ),
    ).toBe(false);
    expect(
      isKiwiDoeDwaeError(
        {
          tokens: [
            { str: '되', tag: 'VV', position: 0, length: 1 },
            { str: '고', tag: 'EC', position: 1, length: 1 },
          ],
        },
        '되고',
        0,
        '되',
      ),
    ).toBe(false);
  });

  it('isKiwiDoeDwaeError: 되/NNB·되도록/MAG는 통과, 돼지는 표면 줄기', () => {
    expect(
      isKiwiDoeDwaeError(
        {
          tokens: [
            { str: '되', tag: 'NNB', position: 0, length: 1 },
            { str: '.', tag: 'SF', position: 1, length: 1 },
          ],
        },
        '되.',
        0,
        '되',
      ),
    ).toBe(false);
    expect(
      isKiwiDoeDwaeError(
        {
          tokens: [
            { str: '돼지', tag: 'NNG', position: 0, length: 2 },
            { str: '가', tag: 'JKS', position: 2, length: 1 },
          ],
        },
        '돼지가',
        0,
        '돼',
      ),
    ).toBe(true);
    expect(
      isKiwiDoeDwaeError(
        { tokens: [{ str: '되도록', tag: 'MAG', position: 0, length: 3 }] },
        '되도록',
        0,
        '되',
      ),
    ).toBe(false);
  });
});

const kiwiDoeDwaeReady = resolveKiwiNodePaths().ready;

describe.skipIf(!kiwiDoeDwaeReady)('kiwi-doe-dwae + Kiwi 통합', () => {
  beforeAll(async () => {
    await loadKiwiNode({ register: true });
  }, 60_000);

  const stems = ['돼고', '돼며', '돼다', '돼니', '됬', '되'];

  function buildDoeDwaeRules() {
    const find = [...stems]
      .sort((a, b) => b.length - a.length)
      .map((stem) => `(?:${cautionFindPattern(stem, DOE_DWAE_MATCH_MODE)})`)
      .join('|');
    return [
      {
        find,
        replace: '(검토)',
        enabled: true,
        pattern: 'regex',
        category: 'caution',
        cautionId: 'eogan-eomi-doei',
        matchMode: DOE_DWAE_MATCH_MODE,
        label: '되, 돼',
        cautionStems: stems,
        excludePhrases: [
          '돼지',
          '개돼지',
          '돼지가',
          '돼지고기',
        ],
      },
    ];
  }

  async function hitsFor(text) {
    const pages = [{ pageNum: 1, text }];
    const { results, errors } = runRuleCheck(pages, buildDoeDwaeRules());
    expect(errors).toEqual([]);
    const pruned = await enrichCautionDoeDwaeMorph(results, pages, {
      analyze: analyzeLine,
    });
    return pruned.flatMap((g) =>
      (g.instances ?? []).map((i) => i.highlightText || i.matchedText),
    );
  }

  it('틀림만 지적한다', async () => {
    const wrong = [
      '안되.',
      '안 되.',
      '“안되”',
      '돼고',
      '돼며',
      '돼다',
      '됬다',
      '돼니',
    ];
    for (const text of wrong) {
      const hits = await hitsFor(text);
      expect(hits.length, text).toBeGreaterThan(0);
    }
  });

  it('맞음은 지적하지 않는다', async () => {
    const ok = [
      '돼요',
      '돼서',
      '돼 안돼',
      '안 돼.',
      '돼 버렸다',
      '되요',
      '되고',
      '되면',
      '됩니다',
      '되니',
      '될까',
      '되라고',
      '쌀 한 되.',
      '말하되',
      '돼지가',
      '되도록',
    ];
    for (const text of ok) {
      const hits = await hitsFor(text);
      expect(hits, text).toEqual([]);
    }
  });

  it('줄바꿈 soft-wrap — 한글 이음은 통과, 라틴·숫자는 뺀다', async () => {
    expect(await hitsFor('경제안정에 도움이 되\n기 때문이다')).toEqual([]);
    expect(await hitsFor('교육은 사치가 되\n었고 주택')).toEqual([]);
    expect(await hitsFor('준비가 되\n어 있지')).toEqual([]);
    expect(await hitsFor('두 달도 되\nRobinhood')).toEqual([]);
    expect(await hitsFor('만 달러가 되\n130')).toEqual([]);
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

describe('jubsa-attach-eseobuteo', () => {
  it('꽃 에서부터 카드 이름·안내문은 시트 문구다', () => {
    const item = CAUTION_RULES.find((r) => r.id === 'jubsa-attach-eseobuteo');
    expect(item?.label).toBe('에서부터');
    expect(item?.displayLabel).toBe('에서부터(조사)');
    expect(item?.tip).toBe(
      '격조사 ‘에서’와 보조사 ‘부터’가 결합, 앞말에 붙여 쓴다.',
    );
    expect(item?.matchMode).toBe('kiwi-keonyeong');
    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'jubsa-attach-eseobuteo']),
    );
    const rules = buildCautionCheckRules(enabled);
    expect(rules).toHaveLength(1);
    expect(rules[0].label).toBe('에서부터(조사)');
    expect(rules[0].tip).toBe(
      '격조사 ‘에서’와 보조사 ‘부터’가 결합, 앞말에 붙여 쓴다.',
    );
    expect(rules[0].cautionStems).toEqual(['에서부터']);
    const { results, errors } = runRuleCheck(
      [{ pageNum: 1, text: '꽃 에서부터', items: [], itemRefs: [] }],
      rules,
    );
    expect(errors).toEqual([]);
    expect(results).toHaveLength(1);
    expect(results[0].label).toBe('에서부터(조사)');
    expect(results[0].tip).toBe(
      '격조사 ‘에서’와 보조사 ‘부터’가 결합, 앞말에 붙여 쓴다.',
    );
    expect(results[0].instances.map((i) => i.matchedText)).toContain(
      '꽃 에서부터',
    );
  });
});

describe('josa-busa-majeo', () => {
  it('붙여 쓰는 경우가 아니고 띄움·붙임 모두 1차에 오른다', () => {
    const item = CAUTION_RULES.find((r) => r.id === 'josa-busa-majeo');
    expect(item?.groupId).toBe('josa-busa');
    expect(item?.label).toBe('마저');
    expect(item?.displayLabel).toBe('마저(조사 또는 부사)');
    expect(item?.matchMode).toBe('kiwi-majeo');
    expect(item?.tip).toBe(
      '조사: 체언 뒤에 붙어 하나 남은 마지막(너마저).\n부사: 모두를 뜻하며 띄어쓴다 (밥 마저 먹어라)',
    );
    expect(CAUTION_RULES.find((r) => r.id === 'josa-attach-majeo')).toBeUndefined();
    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'josa-busa-majeo']),
    );
    const rules = buildCautionCheckRules(enabled);
    expect(rules).toHaveLength(1);
    expect(rules[0].label).toBe('마저(조사 또는 부사)');
    expect(rules[0].cautionStems).toEqual(['마저']);
    const { results, errors } = runRuleCheck(
      [{ pageNum: 1, text: '꽃 마저. 꽃마저. 그리고마저.', items: [], itemRefs: [] }],
      rules,
    );
    expect(errors).toEqual([]);
    expect(results).toHaveLength(1);
    const hits = results[0].instances.map((i) => i.matchedText);
    expect(hits).toContain('꽃 마저');
    expect(hits.some((h) => h.includes('꽃마저'))).toBe(true);
    expect(hits.some((h) => h.includes('그리고마저'))).toBe(true);
  });
});

describe('josa-attach-cheoreom', () => {
  it('꽃 처럼은 잡고 꽃처럼은 제외한다', () => {
    const item = CAUTION_RULES.find((r) => r.id === 'josa-attach-cheoreom');
    expect(item?.label).toBe('처럼');
    expect(item?.displayLabel).toBe('처럼(조사)');
    expect(item?.tip).toBe(
      "처럼'은 앞말과 비슷하거나 같음을 나타내는 격조사로, 앞말에 붙여 쓴다",
    );
    expect(item?.matchMode).toBe('kiwi-keonyeong');
    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'josa-attach-cheoreom']),
    );
    const rules = buildCautionCheckRules(enabled);
    expect(rules).toHaveLength(1);
    expect(rules[0].label).toBe('처럼(조사)');
    expect(rules[0].cautionStems).toEqual(['처럼']);
    const { results, errors } = runRuleCheck(
      [{ pageNum: 1, text: '꽃 처럼. 꽃처럼.', items: [], itemRefs: [] }],
      rules,
    );
    expect(errors).toEqual([]);
    expect(results).toHaveLength(1);
    const hits = results[0].instances.map((i) => i.matchedText);
    expect(hits).toContain('꽃 처럼');
    expect(hits.some((h) => h.includes('꽃처럼'))).toBe(false);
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
  it('바라보다: 매칭은 바라, except 바라보는 어간 뒤 이어짐으로 제외', () => {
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
    expect(texts).toEqual(['바라']);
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

  it('옛 정책 버전의 저장은 되·돼 포함 기본 켬으로 되돌린다', () => {
    const allOff = Object.fromEntries(
      CAUTION_SEARCH_RULES.map((r) => [r.id, false]),
    );
    const migrated = migrateCautionEnabled(allOff, CAUTION_RULES_FP, 6);
    expect(migrated['eogan-eomi-doei']).toBe(true);
    expect(CAUTION_SEARCH_RULES.every((r) => migrated[r.id] === true)).toBe(
      true,
    );
  });

  it('되, 돼도 기본 켜짐이다', () => {
    const enabled = defaultCautionEnabled();
    expect(enabled['eogan-eomi-doei']).toBe(true);
    expect(enabled['noun-noun-han']).toBe(true);
    expect(enabled['noun-noun-daum']).toBe(true);
    expect(enabled['josa-busa-gachi']).toBe(true);
    expect(enabled['bon-bojo-notaboda']).toBe(true);
    expect(enabled['eogan-eomi-mot']).toBe(true);
    expect(CAUTION_SEARCH_RULES.every((r) => enabled[r.id] === true)).toBe(
      true,
    );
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

describe('뜻 갈림 카드 제목의 붙여 쓴 말', () => {
  it('그 다음, 그다음은 뒤의 그다음만 표제어로 나눈다', () => {
    expect(meaningSplitChipParts('그 다음, 그다음')).toEqual({
      head: '그 다음',
      joined: '그다음',
    });
  });

  it('붙여 쓴 말이 없으면 링크 자리를 만들지 않는다', () => {
    expect(meaningSplitChipParts('그 다음, 그 다음')).toBeNull();
    expect(meaningSplitChipParts('그다음')).toBeNull();
  });
});

/** @param {string} id @param {string} text */
function cautionMatched(id, text) {
  const enabled = Object.fromEntries(
    CAUTION_RULES.map((r) => [r.id, r.id === id]),
  );
  const { results, errors } = runRuleCheck(
    [{ pageNum: 1, text, items: [], itemRefs: [] }],
    buildCautionCheckRules(enabled),
  );
  expect(errors).toEqual([]);
  return results.flatMap((g) => g.instances.map((i) => i.matchedText));
}

describe('261209 주의 오탐', () => {
  it('verb-verb-chida: 시트에서 항목이 빠졌다', () => {
    expect(CAUTION_RULES.find((r) => r.id === 'verb-verb-chida')).toBeUndefined();
  });

  it('verb-verb-geureoda: 시트 stems에 그렇게·그렇다가 있어 잡는다', () => {
    expect(cautionMatched('verb-verb-geureoda', '그렇게 말했다')).toContain(
      '그렇게',
    );
    expect(cautionMatched('verb-verb-geureoda', '그렇다')).toContain('그렇다');
  });

  it('eomi-eomi-deongi: 시트 stems(든지·던가)로 얼마든지·없었던가를 잡는다', () => {
    expect(
      cautionMatched('eomi-eomi-deongi', '얼마든지 도와 주겠다').some((t) =>
        t.includes('든지'),
      ),
    ).toBe(true);
    expect(
      cautionMatched('eomi-eomi-deongi', '없었던가').some((t) =>
        t.includes('던가'),
      ),
    ).toBe(true);
  });
});

describe('bon-bojo-jalhada 잘 할·잘할 꼴', () => {
  it('「더 잘 할」「무엇을 잘 할」도 카드에 오른다 (베이비 위스퍼 722·2535줄)', () => {
    const enabled = Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, r.id === 'bon-bojo-jalhada']),
    );
    const rules = buildCautionCheckRules(enabled);
    const pages = [
      {
        pageNum: 36,
        text: '아기는 더 잘 할 수 있다. 무엇을 잘할 수 있을까? 지금 잘 하고 있습니다.',
        items: [],
        itemRefs: [],
      },
    ];
    const { results, errors } = runRuleCheck(pages, rules);
    expect(errors).toEqual([]);
    const texts = results.flatMap((g) => g.instances.map((i) => i.matchedText.trim()));
    expect(texts.some((t) => /잘 할$/.test(t))).toBe(true);
    expect(texts.some((t) => /잘할$/.test(t))).toBe(true);
    expect(texts.some((t) => /잘 하$/.test(t))).toBe(true);
  });
});
