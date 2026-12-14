import { describe, expect, it } from 'vitest';
import { checkIdFromOrigin, checkOriginLabel } from './manualCheckOrigin.js';

describe('checkIdFromOrigin', () => {
  it('저장 id·fromUnify·품사 칸을 ①~⑤로 읽는다', () => {
    expect(checkIdFromOrigin({ checkId: 'loanword' })).toBe('loanword');
    expect(checkIdFromOrigin({ fromUnify: true })).toBe('unify');
    expect(checkIdFromOrigin({ category: 'caution' })).toBe('caution');
    expect(checkIdFromOrigin({ category: 'builtin' })).toBe('spelling');
    expect(checkIdFromOrigin({ patternKind: 'auxiliary-verb' })).toBe(
      'auxiliary',
    );
    expect(checkIdFromOrigin({ pillarTone: 'spelling' })).toBe('spelling');
    expect(checkIdFromOrigin({ category: 'manual' })).toBe('');
  });
});

describe('checkOriginLabel', () => {
  it('①~⑤ 화면 이름을 쓴다', () => {
    expect(checkOriginLabel('spelling')).toBe('맞춤법 규칙');
    expect(checkOriginLabel('loanword')).toBe('외래어 표기법');
    expect(checkOriginLabel('caution')).toBe('편집자 검토 필요');
    expect(checkOriginLabel('auxiliary')).toBe('본용언·보조용언');
    expect(checkOriginLabel('unify')).toBe('표기 통일');
    expect(checkOriginLabel('')).toBe('');
  });
});
