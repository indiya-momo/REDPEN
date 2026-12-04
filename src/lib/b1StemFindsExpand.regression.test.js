import { describe, expect, it } from 'vitest';
import spellingRules from '../data/spelling-rules.json';
import { b1ExpandSkipReason } from './b1StemFindsExpand.js';
import { BUILT_IN_RULES } from './builtInRules.js';
import { buildCautionCheckRules } from './cautionRules.js';
import { runRuleCheck } from './ruleEngine.js';
import { buildSpellingCheckRuleFromBuiltIn } from './spellingRuleEntry.js';

/**
 * B1 finds 전개 회귀 — 커밋된 JSON 표면 (Kiwi 불필요).
 * noise-list의 unifyNoiseRegressionCorpus와 같은 역할.
 */
function b1Row(find) {
  return spellingRules.find(
    (r) => r.find === find && r.dividerGroup === 'B1',
  );
}

/** 켜진 spelling 규칙만 — 시트 enabled=false·삭제 행은 빠진다. */
function enabledSpellingRules() {
  return BUILT_IN_RULES.filter((r) => r.enabled).map((r) =>
    buildSpellingCheckRuleFromBuiltIn(r),
  );
}

/** @param {object[]} rules @param {string} text */
function spellingHits(rules, text) {
  const { results, errors } = runRuleCheck([{ pageNum: 1, text }], rules);
  expect(errors).toEqual([]);
  return results.flatMap((g) =>
    g.instances.map((i) => [i.matchedText, i.suggestedText]),
  );
}

describe('B1 expanded finds regression (spelling-rules.json)', () => {
  it('우겨넣 — 관형 은/을 포함, replace는 어간형', () => {
    const row = b1Row('우겨넣');
    expect(row).toBeTruthy();
    expect(row.replace).toBe('욱여넣');
    expect(row.finds).toEqual(
      expect.arrayContaining(['우겨넣', '우겨넣은', '우겨넣을']),
    );
  });

  it('덮히 — 기존 finds 유지 + 덮힌', () => {
    const row = b1Row('덮히');
    expect(row?.finds).toEqual(
      expect.arrayContaining(['덮히', '덮혔', '덮혀', '덮힌']),
    );
    expect(row.replace).toBe('덮이');
  });

  // 짜여진: 자동 전개는 스킵(B1_EXPAND_FIND_SKIP)하지만 시트에 손으로 넣은 finds가 있어 여기서 확인하지 않음
  it('전개 스킵 행은 finds 자동 전개 없음', () => {
    expect(b1Row('스런')?.finds).toBeUndefined();
    expect(b1Row('꺼야')?.finds).toBeUndefined();
    expect(b1Row('안절부절하')?.finds).toBeUndefined();
    expect(b1Row('잊혀')?.finds).toBeUndefined();
    // 걸맞는: 시트에서 알맞는과 합친 찾을말>고칠말 행 — 전개는 건너뛰고 시트 finds만 남는다
    const geolmatneun = b1Row('걸맞는');
    expect(b1ExpandSkipReason(geolmatneun)).toBe('find-replaces');
    expect(geolmatneun.finds).toEqual(['걸맞는', '알맞는']);
    expect(geolmatneun.findReplaces).toEqual({ 알맞는: '알맞은' });
    expect(b1Row('오랫만')?.finds).toBeUndefined();
  });
});

describe('시트 회귀 — 담궈 finds·바램 끄기 (spelling-rules.json)', () => {
  it('담궈 finds에 담겼이 없고, 담겼다 문장은 spelling 지적이 없다', () => {
    const row = b1Row('담궈');
    expect(row?.finds).toEqual(['담궈', '담궜', '담구었', '담굴']);
    expect(row?.finds).not.toContain('담겼');
    expect(spellingHits(enabledSpellingRules(), '물이 병에 담겼다.')).toEqual([]);
  });

  it('김치를 담궜다 — 담가 spelling 지적', () => {
    const hits = spellingHits(enabledSpellingRules(), '김치를 담궜다.');
    expect(hits).toContainEqual(['담궜', '담가']);
  });

  it('벽지의 색이 바램 — spelling 없음, caution 바라·바래만', () => {
    const text = '벽지의 색이 바램.';
    expect(BUILT_IN_RULES.some((r) => r.find === '바램' && r.enabled)).toBe(
      false,
    );
    expect(spellingHits(enabledSpellingRules(), text)).toEqual([]);

    const cautionRules = buildCautionCheckRules({ 'verb-verb-bara': true });
    const { results, errors } = runRuleCheck([{ pageNum: 1, text }], cautionRules);
    expect(errors).toEqual([]);
    expect(results).toHaveLength(1);
    expect(results[0].cautionId).toBe('verb-verb-bara');
    expect(results[0].label).toMatch(/바라/);
    expect(results[0].instances.map((i) => i.matchedText)).toEqual([
      '색이 바램',
    ]);
  });
});
