import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setStdictPosIndexForTests } from './stdictPosIndex.js';
import {
  isPureStdictCommonNoun,
  josaFitsBatchim,
  monoNounTailShape,
  monoNounTailSpacedVariant,
} from './unifyMonoNounTail.js';
import { discoverSpacingUnifyCandidates } from './unifyCandidateDiscover.js';

const posIndexData = JSON.parse(
  readFileSync(new URL('../../public/data/stdict-pos-index.json', import.meta.url), 'utf8'),
);

describe('⑤ 뒤 조각 한 글자 명사 띄움형 (엄마 젖)', () => {
  beforeAll(() => {
    setStdictPosIndexForTests(posIndexData);
  });

  it('받침과 조사가 맞아야 조사를 뗀다', () => {
    expect(josaFitsBatchim('젖', '을')).toBe(true);
    expect(josaFitsBatchim('젖', '를')).toBe(false);
    expect(josaFitsBatchim('아', '이')).toBe(false);
    expect(josaFitsBatchim('유', '로')).toBe(true);
    expect(josaFitsBatchim('젖', '로')).toBe(false);
    expect(josaFitsBatchim('젖', '에')).toBe(true);
  });

  it('꼴: 앞 2음절 이상 + 뒤 한 글자(조사 가능)', () => {
    expect(monoNounTailShape('엄마 젖')).toEqual({ head: '엄마', noun: '젖' });
    expect(monoNounTailShape('엄마 젖을')).toEqual({ head: '엄마', noun: '젖' });
    expect(monoNounTailShape('엄마 젖꼭지')).toBeNull();
    expect(monoNounTailShape('남자 아이')).toBeNull();
    expect(monoNounTailShape('그 젖')).toBeNull();
  });

  it('앞뒤 모두 사전 뜻이 일반 명사뿐일 때만 받는다', () => {
    expect(isPureStdictCommonNoun('엄마')).toBe(true);
    expect(isPureStdictCommonNoun('젖')).toBe(true);
    expect(isPureStdictCommonNoun('다시')).toBe(false);
    expect(isPureStdictCommonNoun('중')).toBe(false);
    expect(monoNounTailSpacedVariant('엄마 젖을')).toBe('엄마 젖');
    expect(monoNounTailSpacedVariant('생각 중')).toBeNull();
    expect(monoNounTailSpacedVariant('하면 안')).toBeNull();
  });

  it('같은 책에 엄마젖·엄마 젖이 섞이면 엄마젖 묶음이 생긴다 (베이비 위스퍼 416줄)', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '아기는 엄마젖을 먹는다.\n밤에도 엄마젖을 찾는다.' },
      { pageNum: 2, text: '아기가 엄마 젖을 물고 잔다.' },
    ]);
    const keys = clusters.map((c) => c.key ?? c.normalizedKey ?? c.canonical);
    expect(JSON.stringify(clusters)).toContain('엄마 젖');
    expect(keys.length).toBeGreaterThan(0);
  });

  it('「생각 중」「하면 안」 같은 띄움형은 묶음을 만들지 않는다', () => {
    const clusters = discoverSpacingUnifyCandidates([
      { pageNum: 1, text: '지금 생각중이다. 지금 생각 중이다.' },
    ]);
    expect(JSON.stringify(clusters)).not.toContain('생각 중');
  });
});
