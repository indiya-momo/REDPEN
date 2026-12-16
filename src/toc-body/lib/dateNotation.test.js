import { describe, expect, it } from 'vitest';
import { findDates, findSameDateOtherFormat, splitTrailingDateBracket } from './dateNotation.js';

describe('dateNotation', () => {
  it('여러 날짜 형식을 같은 값으로 읽는다', () => {
    for (const t of ['2008년 10월 11일', '2008. 10. 11.', '2008.10.11', '2008-10-11', '2008/10/11']) {
      expect(findDates(t)[0]?.value).toEqual({ y: 2008, m: 10, d: 11 });
    }
  });

  it('다른 숫자에 붙은 것·없는 달은 날짜가 아니다', () => {
    expect(findDates('12008. 10. 11.')).toEqual([]);
    expect(findDates('2008. 13. 11.')).toEqual([]);
  });

  it('제목 끝에 붙은 날짜 괄호를 떼어 낸다', () => {
    expect(splitTrailingDateBracket('미안하다(2008년 10월 11일)')).toEqual({ head: '미안하다', tail: '(2008년 10월 11일)' });
    expect(splitTrailingDateBracket('영업에 대하여 (1)')).toBeNull();
    expect(splitTrailingDateBracket('글 0번 (2001년)')).toBeNull();
  });

  it('같은 날짜가 형식만 다르게 있으면 본문 표기를 돌려준다', () => {
    expect(findSameDateOtherFormat('(2008년 10월 11일)', '미안하다 2008. 10. 11.\n본문')).toEqual({ body: '2008. 10. 11.' });
    expect(findSameDateOtherFormat('(2008년 10월 11일)', '미안하다 2008. 10. 12.')).toBeNull();
  });
});
