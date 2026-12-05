import { describe, expect, it } from 'vitest';
import { loanwordResultRows } from './LoanwordConverter.jsx';

describe('loanwordResultRows', () => {
  it('찾기 전에는 추정 조 마치와 용례 모모를 예시로 보여 준다', () => {
    const rows = loanwordResultRows(null, false, [], false);
    expect(rows.map((row) => `${row.kind} ${row.hangul}`)).toEqual([
      'est 조 마치',
      'yongrye 모모',
    ]);
    expect(rows[1].detail).toBe('momo · 국립국어원 등재');
  });

  it('추정이면 실제 줄 뒤에 용례 모모 예시를 붙인다', () => {
    const rows = loanwordResultRows(
      {
        phrase: true,
        word: 'Jo March',
        engine: {
          hangul: '조 마치',
          words: [{ source: 'est' }],
        },
      },
      false,
      [],
      true,
    );
    expect(rows.map((row) => `${row.kind} ${row.hangul}`)).toEqual([
      'est 조 마치',
      'yongrye 모모',
    ]);
  });

  it('용례가 있으면 모모 예시를 붙이지 않는다', () => {
    const rows = loanwordResultRows(
      { word: 'momo' },
      true,
      [{ h: '모모' }],
      false,
    );
    expect(rows).toEqual([
      {
        key: 'y-모모',
        kind: 'yongrye',
        hangul: '모모',
        detail: 'momo · 국립국어원 등재',
      },
    ]);
  });
});
