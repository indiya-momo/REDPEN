import { describe, expect, it } from 'vitest';
import { buildAuxiliaryVerbFindRules } from './auxiliaryVerbPattern.js';
import {
  bonVerbHeadForSyllableLimit,
  isBonVerbHeadOnAllowList,
  isBonVerbHeadTooLongForAuxiliary,
  shouldSkipAuxiliaryVerbMatch,
} from './auxiliaryVerbMatchFilters.js';
import { bonVerbAllowForItemId } from './bonBojoRules.js';
import { matches, matchesRegex } from '../test/matchText.js';

/** @param {import('./ruleTypes.js').Rule} rule @param {string} text */
function ruleMatches(rule, text) {
  if (!matches(rule, text)) return false;
  const re = new RegExp(
    rule.find.replace(/\\0/g, '\0'),
    'gu',
  );
  let m = re.exec(text);
  while (m) {
    if (!shouldSkipAuxiliaryVerbMatch(rule, m)) return true;
    m = re.exec(text);
  }
  return false;
}

describe('auxiliaryVerbMatchFilters', () => {
  it('본조 stems — 띄움만(좋아 했지만 / 좋아했지만 제외)', () => {
    const rules = buildAuxiliaryVerbFindRules('아 했');
    expect(rules.length).toBe(1);
    expect(matches(rules[0], '좋아 했지만')).toBe(true);
    expect(matches(rules[0], '좋아했지만')).toBe(false);
  });

  it('1 — 구 결합 어하 붙임(먹고 싶어하다) — 붙임 규칙 없음', () => {
    const rules = buildAuxiliaryVerbFindRules('어 하');
    expect(rules.length).toBe(1);
    expect(ruleMatches(rules[0], '먹고 싶어하다')).toBe(false);
    expect(ruleMatches(rules[0], '먹어 하다')).toBe(true);
  });

  it('2 — 조사 직후 보조(먹어도 보) — 띄움만', () => {
    const rule = buildAuxiliaryVerbFindRules('어 보')[0];
    expect(ruleMatches(rule, '먹어도보았다')).toBe(false);
    expect(ruleMatches(rule, '먹어 보았다')).toBe(true);
  });

  it('bon_allow — 동사 표면형만(깨트려·깨뜨려), 명사+해는 제외', () => {
    const allow = bonVerbAllowForItemId('verb-boda1');
    expect(allow).not.toContain('기다려');
    expect(allow).toContain('깨트려');
    expect(allow).not.toContain('생각해');
    expect(allow).not.toContain('사랑해');
    expect(isBonVerbHeadOnAllowList('깨트려', '어', allow)).toBe(true);
    expect(isBonVerbHeadOnAllowList('기다려', '어', allow)).toBe(false);
    expect(isBonVerbHeadOnAllowList('생각해', '해', allow)).toBe(false);
    expect(isBonVerbHeadOnAllowList('매달려', '어', allow)).toBe(false);
  });

  it('역할을 해 오다 — 명사+조사 뒤 해는 길이 검사에서 해만 본다', () => {
    const rule = {
      ...buildAuxiliaryVerbFindRules('해 왔')[0],
      bonBojoItemId: 'verb-oda',
    };
    expect(bonVerbHeadForSyllableLimit('역할을해', '해')).toBe('해');
    expect(isBonVerbHeadTooLongForAuxiliary('역할을해', '해')).toBe(false);
    expect(ruleMatches(rule, '역할을 해 왔다.')).toBe(true);
    expect(ruleMatches(rule, '역할을해 왔다.')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('주장해', '해')).toBe(true);
    expect(bonVerbHeadForSyllableLimit('주장해', '해')).toBe('주장해');
    // 블록리스트 밖 명사+해는 1차에서 받고, 칸 분리는 dict solid
    expect(ruleMatches(rule, '주장해 왔다.')).toBe(true);
  });

  it('명사 어근+해(생각해 보다) — 본조 검사 제외', () => {
    const haeBo = buildAuxiliaryVerbFindRules('해 보')[0];
    expect(ruleMatches(haeBo, '생각해 보았다')).toBe(false);
    expect(ruleMatches(haeBo, '사랑해 보았다')).toBe(false);
    // 블록리스트에 없는 상상해·주장해는 1차에서 받고, 칸 분리는 dict solid
    expect(ruleMatches(haeBo, '상상해 보았다')).toBe(true);
    expect(ruleMatches(haeBo, '주장해 보았다')).toBe(true);
  });

  it('본용언 3음절 이상 — 1차는 단일어·복합어를 넓게 받고, 명사+해는 제외', () => {
    expect(isBonVerbHeadTooLongForAuxiliary('매달려', '어')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('기다려', '어')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('주장해', '해')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('상상해', '해')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('만들어', '어')).toBe(true);
    expect(isBonVerbHeadTooLongForAuxiliary('먹어', '어')).toBe(false);
    expect(isBonVerbHeadTooLongForAuxiliary('가져다', '다')).toBe(true);

    const eoBo = buildAuxiliaryVerbFindRules('어 보')[0];
    const ryeoBo = buildAuxiliaryVerbFindRules('려 보')[0];
    const haeBo = buildAuxiliaryVerbFindRules('해 보')[0];
    expect(ruleMatches(eoBo, '먹어 보았다')).toBe(true);
    expect(ruleMatches(ryeoBo, '기다려 보았다')).toBe(true);
    expect(ruleMatches(haeBo, '상상해 보았다')).toBe(true);
    expect(ruleMatches(haeBo, '주장해 왔다')).toBe(false);

    const daNoh = buildAuxiliaryVerbFindRules('다 놓')[0];
    daNoh.bonBojoItemId = 'verb-notda';
    // 3음절 복합 후보는 1차에서 받고, 칸 분리는 dict solid
    expect(ruleMatches(daNoh, '가져다 놓았다')).toBe(true);
    expect(ruleMatches(daNoh, '가져다 놓다')).toBe(true);

    const allowRule = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 보',
      bonBojoItemId: 'verb-boda1',
    };
    /** @type {RegExpExecArray} */
    const allowMatch = Object.assign(['기다려 보았다', '기다려'], {
      index: 0,
      input: '기다려 보았다',
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(allowRule, allowMatch)).toBe(false);
    /** @type {RegExpExecArray} */
    const compoundMatch = Object.assign(['매달려 보았다', '매달려'], {
      index: 0,
      input: '매달려 보았다',
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(allowRule, compoundMatch)).toBe(false);
  });

  it('띄어 쓴 하다 — 싶어·않아·에 들어는 여섯 활용에서 제외', () => {
    const skip = [
      ['어 하', '먹고 싶어 하다'],
      ['어 한', '먹고 싶어 한다'],
      ['어 합', '먹고 싶어 합니다'],
      ['어 할', '먹고 싶어 할'],
      ['어 해', '먹고 싶어 해서'],
      ['어 했', '먹고 싶어 했다'],
      ['아 하', '내키지 않아 하다'],
      ['아 했', '내키지 않아 했다'],
      ['어 하', '마음에 들어 하다'],
      ['어 했', '마음에 들어 했다'],
    ];
    for (const [stem, text] of skip) {
      const rule = buildAuxiliaryVerbFindRules(stem)[0];
      expect(matchesRegex(rule, text), text).toBe(true);
      expect(matches(rule, text), text).toBe(false);
    }

    const keep = [
      ['뻐 하', '예뻐 하다'],
      ['아 하', '좋아 하다'],
      ['어 하', '마음에 잘 들어 하다'],
      ['어 하', '책을 들어 하다'],
      ['어 하', '마음에게 들어 하다'],
    ];
    for (const [stem, text] of keep) {
      const rule = buildAuxiliaryVerbFindRules(stem)[0];
      expect(matchesRegex(rule, text), text).toBe(true);
      expect(matches(rule, text), text).toBe(true);
    }
  });

  it('붙여 쓴 하다 — 기존 구 결합 8개는 그대로 제외', () => {
    const heads = ['싶어', '들어', '않아', '않으', '키지', '되지', '싶지', '말고'];
    const rule = { patternKind: 'auxiliary-verb', tailWord: '어 하' };
    for (const head of heads) {
      const text = `${head}한다`;
      const match = Object.assign([text, head], {
        index: 0,
        input: text,
        groups: undefined,
      });
      expect(shouldSkipAuxiliaryVerbMatch(rule, match), head).toBe(true);
    }
  });

  it('아나냐 — 붙임 head가 아뿐이면 제외, 해보다·봐주다는 유지', () => {
    const nada = {
      patternKind: 'auxiliary-verb',
      tailWord: '아 나',
      bonBojoItemId: 'verb-nada',
    };
    const nameInput = '토데라스와 아나냐 카난';
    const nameIdx = nameInput.indexOf('아나냐');
    /** @type {RegExpExecArray} */
    const name = Object.assign(['아나냐', '아', '나냐'], {
      index: nameIdx,
      input: nameInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(nada, name)).toBe(true);

    const haeBo = buildAuxiliaryVerbFindRules('해 보')[0];
    expect(ruleMatches(haeBo, '해 보았다')).toBe(true);
    const bwaJu = buildAuxiliaryVerbFindRules('봐 주')[0];
    expect(ruleMatches(bwaJu, '봐 주었다')).toBe(true);
  });

  it('있어나고 — 나다 오분류 제외', () => {
    const rule = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 나',
      bonBojoItemId: 'verb-nada',
    };
    /** @type {RegExpExecArray} */
    const match = Object.assign(['있어나고', '있어', '나고'], {
      index: 0,
      input: '무슨 일이 있어나고 있으며',
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(rule, match)).toBe(true);
  });

  it('사우디아라비\\n아와 — 줄바꿈 이은 조사 와 제외', () => {
    const rule = {
      patternKind: 'auxiliary-verb',
      tailWord: '아 오',
      bonBojoItemId: 'verb-oda',
    };
    const input = '최근 사우디아라비\r\n아와 러시아의 관계가';
    const idx = input.indexOf('아와');
    /** @type {RegExpExecArray} */
    const match = Object.assign(['아와', '아', '와'], {
      index: idx,
      input,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(rule, match)).toBe(true);
  });

  it('들어 내·따라 주 — 대명사·명사 앞 제외', () => {
    const nae = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 내',
      bonBojoItemId: 'verb-naeda',
    };
    const naeInput = '예를 들어 내 장바구니는';
    const naeIdx = naeInput.indexOf('들어 내');
    /** @type {RegExpExecArray} */
    const det = Object.assign(['들어 내', '들어', '내'], {
      index: naeIdx,
      input: naeInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(nae, det)).toBe(true);

    const ju = {
      patternKind: 'auxiliary-verb',
      tailWord: '라 주',
      bonBojoItemId: 'verb-juda',
    };
    const juInput = '그에 따라 주 정부는';
    const juIdx = juInput.indexOf('따라 주');
    /** @type {RegExpExecArray} */
    const juGov = Object.assign(['따라 주', '따라', '주'], {
      index: juIdx,
      input: juInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(ju, juGov)).toBe(true);
  });

  it('끌어내⏎는 · 빌려주⏎는 — 줄바꿈 soft-wrap은 명사 앞 제외 아님', () => {
    const nae = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 내',
      bonBojoItemId: 'verb-naeda',
    };
    const naeInput = '돈을 끌어내\n는 방식';
    const naeIdx = naeInput.indexOf('끌어내');
    /** @type {RegExpExecArray} */
    const softNae = Object.assign(['끌어내', '끌어', '내'], {
      index: naeIdx,
      input: naeInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(nae, softNae)).toBe(false);

    const ju = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 주',
      bonBojoItemId: 'verb-juda1',
    };
    const juInput = '돈을 빌려주\n는 은행';
    const juIdx = juInput.indexOf('빌려주');
    /** @type {RegExpExecArray} */
    const softJu = Object.assign(['빌려주', '빌려', '주'], {
      index: juIdx,
      input: juInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(ju, softJu)).toBe(false);
  });

  it('2 — 의존명사+조사 뒤 붙임(읽은체를하) 제외', () => {
    const rule = { patternKind: 'auxiliary-verb', tailWord: '어 하' };
    /** @type {RegExpExecArray} */
    const match = Object.assign(['읽은체를한다', '읽은체를'], {
      index: 0,
      input: '읽은체를한다',
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(rule, match)).toBe(true);
  });

  it('띄움 해 지 — 앞 어절이 줄을·것이면 제외, 역할은·깨끗해는 유지', () => {
    const haeJi = buildAuxiliaryVerbFindRules('해 지')[0];
    expect(ruleMatches(haeJi, '그런 것을 해 지는')).toBe(false);
    expect(ruleMatches(haeJi, '역할을 해 지는')).toBe(true);
    expect(ruleMatches(haeJi, '깨끗해 지는')).toBe(true);
    expect(ruleMatches(haeJi, '상상해 지는')).toBe(true);
  });

  it('앞다투어 줄을 서다 — 명사 줄+을을 주다 「어 줄」로 보지 않는다', () => {
    const eoJul = buildAuxiliaryVerbFindRules('어 줄')[0];
    const waJul = buildAuxiliaryVerbFindRules('와 줄')[0];
    expect(
      ruleMatches(eoJul, '해야 할 일들이 머릿속에서 앞다투어 줄을 서는데'),
    ).toBe(false);
    expect(ruleMatches(waJul, '도와 줄 수 있다')).toBe(true);
  });

  it('해질 무렵 — 해가 지다이지 하다+지다가 아니다', () => {
    const haeJil = buildAuxiliaryVerbFindRules('해 질')[0];
    expect(ruleMatches(haeJil, '해 질 무렵 가장 멋진')).toBe(false);
    expect(ruleMatches(haeJil, '해\u200B질 무렵')).toBe(false);
    expect(ruleMatches(haeJil, '일이 해 질 때')).toBe(true);
  });

  it('B — 종결 -ㄴ가 + 보다(사랑인가 봐)는 제외, 가 보다 본조는 유지', () => {
    const gaBwa = buildAuxiliaryVerbFindRules('가 봐')[0];
    expect(ruleMatches(gaBwa, '사랑인가 봐')).toBe(false);
    expect(ruleMatches(gaBwa, '좋은가 봐')).toBe(false);
    expect(ruleMatches(gaBwa, '들어가 봐')).toBe(true);

    const gaBo = buildAuxiliaryVerbFindRules('가 보')[0];
    expect(ruleMatches(gaBo, '사랑인가 본다')).toBe(false);
    expect(ruleMatches(gaBo, '들어가 보았다')).toBe(true);
  });

  it('A — 담겨있어 보기만 해도 제외, 먹어 보기만은 유지', () => {
    const eoBo = buildAuxiliaryVerbFindRules('어 보')[0];
    expect(ruleMatches(eoBo, '담겨있어 보기만 해도')).toBe(false);
    expect(ruleMatches(eoBo, '먹어 보기만 했다')).toBe(true);
    expect(ruleMatches(eoBo, '먹어 보았다')).toBe(true);
  });

  it('짓다 활용 지었은 verb-jida를 건너뛰고, 지다 져·졌은 건너뛰지 않음', () => {
    const jidaJi = {
      patternKind: 'auxiliary-verb',
      tailWord: '아 지',
      bonBojoItemId: 'verb-jida',
    };
    const jiteotInput = '담아 지었다고';
    const jiteotIdx = jiteotInput.indexOf('담아 지');
    /** @type {RegExpExecArray} */
    const jiteot = Object.assign(['담아 지', '담아', '지'], {
      index: jiteotIdx,
      input: jiteotInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(jidaJi, jiteot)).toBe(true);

    const aJi = {
      ...buildAuxiliaryVerbFindRules('아 지')[0],
      bonBojoItemId: 'verb-jida',
    };
    expect(ruleMatches(aJi, '담아 지었다고')).toBe(false);

    const jidaJyeo = {
      patternKind: 'auxiliary-verb',
      tailWord: '아 져',
      bonBojoItemId: 'verb-jida',
    };
    /** @type {RegExpExecArray} */
    const kkae = Object.assign(['깨져', '깨', '져'], {
      index: 0,
      input: '깨져',
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(jidaJyeo, kkae)).toBe(false);

    const jidaJyeot = {
      patternKind: 'auxiliary-verb',
      tailWord: '어 졌',
      bonBojoItemId: 'verb-jida',
    };
    const mandInput = '만들어졌다';
    const mandIdx = mandInput.indexOf('들어졌');
    /** @type {RegExpExecArray} */
    const mand = Object.assign(['들어졌', '들어', '졌'], {
      index: mandIdx,
      input: mandInput,
      groups: undefined,
    });
    expect(shouldSkipAuxiliaryVerbMatch(jidaJyeot, mand)).toBe(false);
  });
});

