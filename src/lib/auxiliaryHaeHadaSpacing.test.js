import { describe, expect, it } from 'vitest';
import { ensureDefaultAuxiliaryVerbs } from './defaultAuxiliaryVerbs.js';
import { runRuleCheck } from './ruleEngine.js';

/**
 * ④ 「(아/어) + 하다」 붙임 필수 묶음(verb-hada)의 「-해하다」 띄움.
 * 「피곤해 하다」「불편해 한다」「난감해 했다」처럼 「-하다」 형용사 + 「-어하다」는
 * 「해 하/해 한/해 했…」 꼴이라 「어 하」 줄로는 걸리지 않았다(베이비 위스퍼 골드 1947·4016·4499줄 등).
 */
function verbHadaRules() {
  return ensureDefaultAuxiliaryVerbs([]).filter(
    (r) =>
      r.patternKind === 'auxiliary-verb' &&
      r.bonBojoItemId === 'verb-hada' &&
      r.enabled !== false,
  );
}

function hitsOn(text) {
  const page = { pageNum: 1, text, items: [], itemRefs: [] };
  const { results } = runRuleCheck([page], verbHadaRules());
  return results.flatMap((g) => g.instances.map((i) => i.matchedText));
}

describe('verb-hada — 「-해하다」 띄움', () => {
  it('시트 줄에 「해 하·해 한·해 합·해 할·해 해·해 했」이 있다', () => {
    const stems = new Set(verbHadaRules().map((r) => r.tailWord));
    for (const s of ['해 하', '해 한', '해 합', '해 할', '해 해', '해 했']) {
      expect(stems.has(s)).toBe(true);
    }
  });

  it.each([
    ['아기가 피곤해 하면 바로 눕힌다.', /^피곤해\s+하면$/],
    ['아기는 지루해 한다. 한 가지', /^지루해\s+한다$/],
    ['엄마들은 불편해 할 것이다.', /^불편해\s+할$/],
    ['부모는 불안해 했지만 곧 익숙해졌다.', /^불안해\s+했지만$/],
    ['아기가 피곤해 합니다.', /^피곤해\s+합니다$/],
  ])('%s', (text, re) => {
    const hits = hitsOn(text);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatch(re);
  });

  it('줄 끝 공백 뒤 줄이 바뀐 띄움(난감해 ⏎했다)도 잡는다', () => {
    const hits = hitsOn('엄마는 무척 난감해 \n했다.');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatch(/^난감해\s+했다$/);
  });

  it('「위해 하던」「위해 해 줄」「이해 하」 같은 관형·부사 「-해」는 잡지 않는다', () => {
    expect(hitsOn('아기를 위해 하던 일을 멈춘다.')).toEqual([]);
    expect(hitsOn('아기를 위해 해 줄 수 있는 일')).toEqual([]);
    expect(hitsOn('그 마음을 이해 하지 못했다.')).toEqual([]);
  });

  it('붙여 쓴 「피곤해하면」, 구 형태 「마음에 들어 하다」는 잡지 않는다', () => {
    expect(hitsOn('아기가 피곤해하면 바로 눕힌다.')).toEqual([]);
    expect(hitsOn('아기가 그 인형을 마음에 들어 한다.')).toEqual([]);
  });
});

describe('verb-hada — 앞말이 줄에서 갈린 「-해하다」 띄움', () => {
  it('「궁⏎금해 했다」는 앞 조각을 이어 3음절로 보고 잡는다 (4787줄)', () => {
    const a = hitsOn('답글이 있는지 궁\n금해 했다. 나는');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatch(/금해\s+했다$/);
  });

  it('이어도 2음절인 「위⏎해 하던」「이⏎해 하지」는 그대로 뺀다', () => {
    expect(hitsOn('아기를 위\n해 하던 일을 멈춘다.')).toEqual([]);
    expect(hitsOn('그 마음을 이\n해 하지 못했다.')).toEqual([]);
  });

  it('보조용언 바로 뒤에 괄호가 붙어도 잡는다 (베이비 위스퍼 9537줄)', () => {
    expect(hitsOn('낮에 지나치게 피곤해 한다(24퍼센트).')).toEqual(['피곤해 한다']);
    expect(hitsOn('아기가 지루해 했다) 그래서')).toEqual(['지루해 했다']);
  });
});
