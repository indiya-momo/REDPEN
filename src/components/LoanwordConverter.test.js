import { describe, expect, it } from 'vitest';
import { loanwordResultRows } from './LoanwordConverter.jsx';

describe('loanwordResultRows', () => {
  it('찾기 전에는 줄을 넣지 않는다', () => {
    expect(loanwordResultRows(null, false, [], false)).toEqual([]);
  });

  it('추정이면 실제 줄만 둔다', () => {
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
    ]);
  });

  it('원어 가나 추정이면 추정 줄을 보여 준다', () => {
    const rows = loanwordResultRows(
      {
        mode: 'source',
        word: '孫正義 そん まさよし',
        engine: {
          found: true,
          estimated: true,
          results: [{ hangul: '손 마사요시' }],
        },
      },
      false,
      [],
      true,
    );
    expect(rows.map((row) => `${row.kind} ${row.hangul}`)).toEqual([
      'est 손 마사요시',
    ]);
  });

  it('용례가 있으면 용례 줄만 둔다', () => {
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
      },
    ]);
  });
});
