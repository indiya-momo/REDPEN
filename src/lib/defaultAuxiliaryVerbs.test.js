import { describe, expect, it } from 'vitest';

import {
  BON_BOJO_DIRECTION_TIP,
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  isBonBojoGateOnlyItem,
  isBonBojoNonAeoAuxItem,
  isBonBojoRequiredItem,
} from './bonBojoRules.js';
import {
  compactCustomRulesForStorage,
  ensureDefaultAuxiliaryVerbs,
} from './defaultAuxiliaryVerbs.js';
import { enrichAuxiliaryGluedFromSpaced } from './auxiliaryGluedFromSpaced.js';

import {
  countAuxiliaryVerbBundlesActive,
  isAuxiliaryVerbEntryEnabled,
  listAuxiliaryVerbEntries,
  setAllAuxiliaryVerbBundles,
  toggleAuxiliaryVerbEntry,
} from './auxiliaryVerbRegister.js';

import { ruleDisplayLabel } from './regexFromFind.js';

import { matches } from '../test/matchText.js';

function isAlwaysOnBonBojoItem(itemId) {
  return !isBonBojoGateOnlyItem(itemId) && !isBonBojoNonAeoAuxItem(itemId);
}

/** 테스트용 — 표면을 용언으로 인정 (실 Kiwi 없이 glue 경로 검증) */
function confirmAll(text) {
  const t = String(text ?? '');
  if (!t) return null;
  return { tokens: [{ str: t, tag: 'VV' }] };
}



describe('bonBojoRules', () => {
  it('하다·지다는 필수 본조', () => {
    expect(isBonBojoRequiredItem('verb-hada')).toBe(true);
    expect(isBonBojoRequiredItem('verb-jida')).toBe(true);
    expect(isBonBojoRequiredItem('verb-boda1')).toBe(false);
    expect(isBonBojoRequiredItem('verb-juda1')).toBe(false);
    expect(isBonBojoRequiredItem('verb-duda')).toBe(false);
  });

});

describe('ensureDefaultAuxiliaryVerbs', () => {

  it('방향 tip을 규칙에 붙인다', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const tipOf = (itemId) =>
      rules.find(
        (r) => r.patternKind === 'auxiliary-verb' && r.bonBojoItemId === itemId,
      )?.tip;
    expect(tipOf('verb-gada')).toBe(BON_BOJO_DIRECTION_TIP.allow);
    expect(tipOf('verb-jida')).toBe(BON_BOJO_DIRECTION_TIP.glue);
    expect(tipOf('verb-boida')).toBe(BON_BOJO_DIRECTION_TIP.space);
    expect(tipOf(BON_BOJO_LONG_COMPOUND_SPLIT_ID)).toBe(
      '본용언 활용형이 3음절 이상인 복합어는 보조용언을 띄어 씁니다.',
    );
  });

  it('본조 기본 켜짐 — 말다·게이트 제외 전부 켠다', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const list = listAuxiliaryVerbEntries(rules);
    for (const entry of list) {
      const on = isAuxiliaryVerbEntryEnabled(rules, entry);
      expect(on).toBe(isAlwaysOnBonBojoItem(entry.bonBojoItemId));
    }
  });

  it('주다·보다·두다는 기본으로 잡고, 켜면 붙임도 잡는다', async () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const enabled = rules.filter(
      (r) => r.patternKind === 'auxiliary-verb' && r.enabled === true,
    );
    const hit = (text) => enabled.some((r) => matches(r, text));

    expect(hit('보여 주다')).toBe(true);
    expect(hit('가정해 보자')).toBe(true);
    expect(hit('알아 두어라')).toBe(true);

    const judaOn = rules.filter(
      (r) => r.patternKind === 'auxiliary-verb' && r.bonBojoItemId === 'verb-juda1' && r.enabled === true,
    );
    expect(judaOn.some((r) => matches(r, '보여 주다'))).toBe(true);

    const glued = await enrichAuxiliaryGluedFromSpaced(
      [],
      [{ pageNum: 1, text: '결과를 보여주다' }],
      { rules: judaOn, analyze: confirmAll },
    );
    expect(
      glued.some((g) =>
        (g.instances ?? []).some((i) => i.matchedText === '보여주다'),
      ),
    ).toBe(true);
  });

  it('사용자가 끈 본조는 재시드 후에도 꺼진 채다', () => {
    let rules = ensureDefaultAuxiliaryVerbs([]);
    const hadaEntry = listAuxiliaryVerbEntries(rules).find(
      (e) => e.bonBojoItemId === 'verb-hada',
    );
    const judaEntry = listAuxiliaryVerbEntries(rules).find(
      (e) => e.bonBojoItemId === 'verb-juda1',
    );
    expect(hadaEntry).toBeTruthy();
    expect(judaEntry).toBeTruthy();

    rules = toggleAuxiliaryVerbEntry(rules, hadaEntry, false);
    rules = toggleAuxiliaryVerbEntry(rules, judaEntry, false);
    rules = ensureDefaultAuxiliaryVerbs(rules);

    expect(isAuxiliaryVerbEntryEnabled(rules, hadaEntry)).toBe(false);
    expect(isAuxiliaryVerbEntryEnabled(rules, judaEntry)).toBe(false);
  });

  it('전체 취소 뒤 재시드해도 묶음은 꺼진 채다', () => {
    let rules = setAllAuxiliaryVerbBundles(
      ensureDefaultAuxiliaryVerbs([]),
      false,
    );
    rules = ensureDefaultAuxiliaryVerbs(rules);
    expect(countAuxiliaryVerbBundlesActive(rules)).toBe(0);
  });

  it('정책 리셋은 말다·게이트 빼고 본조를 다시 켠다', () => {
    let rules = setAllAuxiliaryVerbBundles(
      ensureDefaultAuxiliaryVerbs([]),
      false,
    );
    rules = ensureDefaultAuxiliaryVerbs(rules, { resetEnabledToDefault: true });
    const list = listAuxiliaryVerbEntries(rules);
    for (const entry of list) {
      expect(isAuxiliaryVerbEntryEnabled(rules, entry)).toBe(
        isAlwaysOnBonBojoItem(entry.bonBojoItemId),
      );
    }
    expect(countAuxiliaryVerbBundlesActive(rules)).toBeGreaterThan(0);
  });

  it('빈 규칙에 bon-bojo 시드 — 목록은 item당 1칸, stems는 검색용만', () => {

    const rules = ensureDefaultAuxiliaryVerbs([]);

    const list = listAuxiliaryVerbEntries(rules);

    const labels = list.map((e) => e.displayLabel || e.tailWord);

    expect(labels).toContain('(아/어) + 보다');

    expect(labels).toContain('(아/어) + 주다');

    expect(list.some((e) => e.tailWord === '해 보' && !e.bonBojoItemId)).toBe(

      false,

    );

    expect(list.length).toBe(19);

    expect(labels).toContain('(아/어) + 하다');
    expect(labels).toContain('(아/어) + 보이다');
    expect(labels).toContain('(아/어) + 오르다');
    expect(labels).toContain('(아/어) + 버리다');
    expect(labels).toContain('(아/어) + 드리다');
    expect(labels).toContain('(-지/게/고) + 말다');
    expect(labels).not.toContain('아는체하다');

    expect(labels).toContain('(아/어) + 지다');

    expect(labels).toContain('(아/어) + 있다');

    expect(labels).toContain('(아/어) + 나다');

    expect(labels).toContain('(아/어) + 나가다');

    expect(labels).toContain('(아/어) + 내다');

    const withBon = rules.filter((r) => r.bonBojoItemId === 'verb-boda1');

    expect(withBon.length).toBeGreaterThan(1);

    const kyeoBon = withBon.find((r) => r.tailWord === '켜 본');

    expect(kyeoBon).toBeTruthy();

    expect(ruleDisplayLabel(kyeoBon)).toBe('켜˅본 (아/어) + 보다');

    expect(matches(kyeoBon, '책장에서 지켜 본')).toBe(true);

    const haeJi = rules.find(
      (r) => r.bonBojoItemId === 'verb-jida' && r.tailWord === '해 지',
    );

    expect(ruleDisplayLabel(haeJi)).toBe('해˅지 (아/어) + 지다');

    const bareBo = withBon.find((r) => r.tailWord === '보');

    expect(bareBo).toBeFalsy();

  });



  it('verb-jida — label 지 단독 규칙 없이 stems만', () => {

    const rules = ensureDefaultAuxiliaryVerbs([]);

    const jida = rules.filter((r) => r.bonBojoItemId === 'verb-jida');

    expect(jida.some((r) => r.tailWord === '지')).toBe(false);

    expect(jida.some((r) => r.tailWord === '해 지')).toBe(true);

    const haeJi = jida.find((r) => r.tailWord === '해 지');

    expect(matches(haeJi, '책장에서 지켜 본')).toBe(false);

  });



  it('verb-jida에 남은 label 단독 지 규칙(bonBojoItemId)은 제거한다', () => {

    const stale = [

      {

        find: String.raw`(\S{2,})[ \u00A0]+지[\uAC00-\uD7A3]+`,

        replace: '$0',

        enabled: true,

        patternKind: 'auxiliary-verb',

        tailWord: '지',

        bonBojoItemId: 'verb-jida',

      },

    ];

    const rules = ensureDefaultAuxiliaryVerbs(stale);

    const jida = rules.filter((r) => r.bonBojoItemId === 'verb-jida');

    expect(jida.some((r) => r.tailWord === '지')).toBe(false);

    expect(jida.some((r) => r.tailWord === '해 지')).toBe(true);

  });



  it('예전 내장 지·있·해보 낱개 규칙은 제거한다', () => {

    const stale = [

      {

        find: 'x',

        replace: '$0',

        enabled: false,

        patternKind: 'auxiliary-verb',

        tailWord: '지',

      },

      {

        find: 'y',

        replace: '$0',

        enabled: false,

        patternKind: 'auxiliary-verb',

        tailWord: '있',

      },

      {

        find: 'z',

        replace: '$0',

        enabled: false,

        patternKind: 'auxiliary-verb',

        tailWord: '해보',

      },

    ];

    const rules = ensureDefaultAuxiliaryVerbs(stale);

    const tails = listAuxiliaryVerbEntries(rules).map(

      (e) => e.displayLabel || e.tailWord,

    );

    expect(tails).not.toContain('지');

    expect(tails).not.toContain('있');

    expect(tails).not.toContain('해보');

  });



  it('verb-gada — 연결 어미 「어」 단독 stem 규칙을 만들지 않는다', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const gada = rules.filter((r) => r.bonBojoItemId === 'verb-gada');
    expect(gada.some((r) => r.tailWord === '어')).toBe(false);
    expect(gada.some((r) => r.tailWord === '어 간')).toBe(true);
  });

  it('orphan 단독 음절 러 보조용언 규칙은 제거한다', () => {
    const stale = [
      {
        find: 'x',
        replace: '$0',
        enabled: true,
        patternKind: 'auxiliary-verb',
        tailWord: '러',
      },
    ];
    const rules = ensureDefaultAuxiliaryVerbs(stale);
    const list = listAuxiliaryVerbEntries(rules);
    expect(list.some((e) => (e.displayLabel || e.tailWord) === '러')).toBe(
      false,
    );
    expect(list.length).toBe(19);
  });

  it('bon-bojo 본조 — stems마다 띄움 regex 1개(붙임 없음)', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const aux = rules.filter((r) => r.patternKind === 'auxiliary-verb' && r.bonBojoItemId);
    const byTail = new Map();
    for (const r of aux) {
      const key = `${r.bonBojoItemId}\0${r.tailWord}`;
      byTail.set(key, (byTail.get(key) ?? 0) + 1);
    }
    expect([...byTail.values()].every((n) => n === 1)).toBe(true);
    const arHaess = aux.find(
      (r) => r.bonBojoItemId === 'verb-hada' && r.tailWord === '아 했',
    );
    expect(matches(arHaess, '좋아 했지만')).toBe(true);
    expect(matches(arHaess, '좋아했지만')).toBe(false);
    const kyeoBon = aux.find(
      (r) => r.bonBojoItemId === 'verb-boda1' && r.tailWord === '켜 본',
    );
    expect(matches(kyeoBon, '지켜본')).toBe(false);
  });

  it('adj-che-hada — UI 제외, 아는체하다 붙임만 항상 검사', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const list = listAuxiliaryVerbEntries(rules);
    expect(list.some((e) => e.bonBojoItemId === 'adj-che-hada')).toBe(false);
    const che = rules.filter((r) => r.bonBojoItemId === 'adj-che-hada');
    expect(che.length).toBe(1);
    expect(che[0].tailWord).toBe('체하');
    expect(che[0].label).toBe('아는체하다');
    expect(che.every((r) => r.enabled)).toBe(true);
    expect(matches(che[0], '아는체하다')).toBe(true);
    expect(matches(che[0], '아는 체 하다')).toBe(false);
  });

  it('이미 등록된 tailWord는 중복 추가하지 않는다', () => {

    const once = ensureDefaultAuxiliaryVerbs([]);

    const twice = ensureDefaultAuxiliaryVerbs(once);

    expect(listAuxiliaryVerbEntries(twice).length).toBe(

      listAuxiliaryVerbEntries(once).length,

    );

  });

  it('저장된 본조 find가 구형(붙임)이면 재생성 후 역할을 해 왔다를 잡는다', () => {
    const stale = ensureDefaultAuxiliaryVerbs([]).find(
      (r) => r.tailWord === '해 왔',
    );
    expect(stale).toBeTruthy();
    const gluedFind = String.raw`(\S*해)왔`;
    const rules = ensureDefaultAuxiliaryVerbs([
      { ...stale, find: gluedFind, enabled: true, bonBojoItemId: 'verb-oda' },
    ]);
    const haeWat = rules.filter(
      (r) => r.tailWord === '해 왔' && r.bonBojoItemId === 'verb-oda',
    );
    expect(haeWat).toHaveLength(1);
    expect(haeWat[0].find).not.toBe(gluedFind);
    expect(haeWat[0].enabled).toBe(true);
    expect(matches(haeWat[0], '역할을 해 왔다.')).toBe(true);
  });

  it('verb-oda 해 왔 — 재생성 규칙이 역할을 해 왔다를 잡는다', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const haeWat = rules.find(
      (r) => r.bonBojoItemId === 'verb-oda' && r.tailWord === '해 왔',
    );
    expect(haeWat).toBeTruthy();
    expect(haeWat.enabled).toBe(true);
    expect(haeWat.find).toContain('해');
    expect(matches(haeWat, '역할을 해 왔다.')).toBe(true);
  });

  it('verb-oda 려 왔 — 달려 왔다(ㄹ 본용언+오다)', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const ryoWat = rules.find(
      (r) => r.bonBojoItemId === 'verb-oda' && r.tailWord === '려 왔',
    );
    expect(ryoWat).toBeTruthy();
    expect(ryoWat.enabled).toBe(true);
    expect(matches(ryoWat, '달려 왔다.')).toBe(true);
  });

  it('오다 올게·올까·올래는 두고, 올라·올랐·올려는 오다에서 뺀다', () => {
    const rules = ensureDefaultAuxiliaryVerbs([]);
    const oda = rules
      .filter((r) => r.bonBojoItemId === 'verb-oda')
      .map((r) => ({ ...r, enabled: true }));
    const oreuda = rules
      .filter((r) => r.bonBojoItemId === 'verb-oreuda')
      .map((r) => ({ ...r, enabled: true }));
    const hit = (list, text) => list.some((r) => matches(r, text));

    expect(hit(oda, '가져 올게')).toBe(true);
    expect(hit(oda, '가져 올래')).toBe(true);
    expect(hit(oda, '와 올까')).toBe(true);

    expect(hit(oda, '높이 날아 올라갔다.')).toBe(false);
    expect(hit(oda, '뛰어 올랐다.')).toBe(false);
    expect(hit(oda, '끌어 올려')).toBe(false);

    expect(hit(oreuda, '높이 날아 올라갔다.')).toBe(true);
    expect(hit(oreuda, '뛰어 올랐다.')).toBe(true);
    expect(hit(oreuda, '끌어 올려')).toBe(false);

    const enabledNow = rules.filter((r) => r.enabled);
    expect(hit(enabledNow, '높이 날아 올라갔다.')).toBe(true);
  });

});

describe('compactCustomRulesForStorage', () => {
  it('④ 기본 본·보조는 저장하지 않는다', () => {
    const compact = compactCustomRulesForStorage(ensureDefaultAuxiliaryVerbs([]));
    expect(
      compact.filter((r) => r.patternKind === 'auxiliary-verb'),
    ).toEqual([]);
  });

  it('사용자가 끈 본조만 남기고 불러오면 그대로다', () => {
    const defaults = ensureDefaultAuxiliaryVerbs([]);
    const gada = listAuxiliaryVerbEntries(defaults).find(
      (e) => e.bonBojoItemId === 'verb-gada',
    );
    expect(gada).toBeTruthy();
    const turnedOff = toggleAuxiliaryVerbEntry(defaults, gada, false);
    const compact = compactCustomRulesForStorage(turnedOff);
    expect(compact).toEqual([
      {
        enabled: false,
        find: '',
        replace: '',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: 'verb-gada',
      },
    ]);
    const restored = ensureDefaultAuxiliaryVerbs(compact);
    expect(isAuxiliaryVerbEntryEnabled(restored, gada)).toBe(false);
    expect(countAuxiliaryVerbBundlesActive(restored)).toBe(
      countAuxiliaryVerbBundlesActive(turnedOff),
    );
  });

  it('본조가 아닌 규칙은 그대로 둔다', () => {
    const custom = {
      enabled: true,
      find: '제미니',
      replace: '제미니',
      patternKind: 'literal',
      tailWord: '제미니',
    };
    const compact = compactCustomRulesForStorage([
      ...ensureDefaultAuxiliaryVerbs([]),
      custom,
    ]);
    expect(compact).toEqual([custom]);
  });
});


