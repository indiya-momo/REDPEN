import { describe, it, expect } from 'vitest';
import { checkPunctuationPairsInText, checkPunctuationPairs, CARD_KIND } from './punctuationPairCheck.js';

const kinds = (text) => checkPunctuationPairsInText(text).cards.map((c) => c.kind);

describe('짝 맞춤 기호 — 설계 §7 잡혀야 하는 것', () => {
  it('여는 자리에 닫는 작은따옴표가 오면 모양 오류', () => {
    expect(kinds('’여기’에서 말했다.')).toEqual([CARD_KIND.SHAPE_CLOSER_AT_OPEN]);
  });

  it('닫는 따옴표가 없으면 짝 불일치', () => {
    expect(kinds('그는 “가다.')).toEqual([CARD_KIND.UNPAIRED_OPEN]);
  });

  it('닫는 괄호가 없으면 짝 불일치', () => {
    expect(kinds('(주석이다.')).toEqual([CARD_KIND.UNPAIRED_OPEN]);
  });

  it('닫는 낫표가 없으면 짝 불일치', () => {
    expect(kinds('「여기라고 했다.')).toEqual([CARD_KIND.UNPAIRED_OPEN]);
  });

  it('여는 자리에 닫는 낫표가 오면 모양 오류 (짝은 맞으므로 카드 하나)', () => {
    expect(kinds('」여기」라고 했다.')).toEqual([CARD_KIND.SHAPE_CLOSER_AT_OPEN]);
  });

  it('닫는 꺾쇠가 없으면 짝 불일치', () => {
    expect(kinds('〈제목이 있다.')).toEqual([CARD_KIND.UNPAIRED_OPEN]);
  });
});

describe('짝 맞춤 기호 — 설계 §7 잡히면 안 되는 것', () => {
  it.each([
    '“여기”에서 말했다.',
    '(주석)이다.',
    '[1] 참고',
    '{ 가 }',
    '<제목>',
    '〈제목〉',
    '「여기」라고 했다.',
    '『책』이라 했다.',
    '"여기"',
  ])('%s → 카드 없음', (text) => {
    expect(kinds(text)).toEqual([]);
  });
});

describe('짝 맞춤 기호 — 경계와 예외', () => {
  it('앞 쪽에서 연 따옴표를 뒤 쪽에서 닫으면 짝이 맞는다 (책 단위 스택)', () => {
    const { cards } = checkPunctuationPairs(['그는 “가다', '나.” 했다.']);
    expect(cards).toEqual([]);
  });

  it('책 끝까지 닫히지 않은 열림은 쪽 위치와 함께 짝 불일치', () => {
    const { cards } = checkPunctuationPairs(['앞 쪽 끝 (주석', '뒤 쪽 본문']);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ kind: CARD_KIND.UNPAIRED_OPEN, pairId: '괄호', pageIndex: 0 });
  });

  it('따옴표가 중첩되면 앞의 열림을 짝 없는 열림으로 올리고, 남은 닫힘은 짝 없는 닫힘으로 올린다', () => {
    expect(kinds('“가 “나” 다”')).toEqual([CARD_KIND.UNPAIRED_OPEN, CARD_KIND.UNPAIRED_CLOSE]);
  });

  it('둘 다 여는 기호면(앞에 열린 기호, 뒤는 닫는 자리의 여는 기호) 오류 카드 하나로 올린다', () => {
    expect(kinds('(주석(')).toEqual([CARD_KIND.SHAPE_OPENER_AT_CLOSE]);
  });

  it('따옴표는 중첩하지 않으므로 앞에 열린 작은따옴표 뒤의 한글 옆 여는 기호도 오류 카드 하나로 올린다', () => {
    expect(kinds('‘여기‘다 말')).toEqual([CARD_KIND.SHAPE_OPENER_AT_CLOSE]);
  });

  it('같은 쪽의 열린 따옴표 뒤 한글 옆 여는 따옴표는 오류 카드 하나로 올린다', () => {
    expect(kinds('‘가 나‘다 말')).toEqual([CARD_KIND.SHAPE_OPENER_AT_CLOSE]);
  });

  it('앞 1쪽 안의 열린 따옴표는 짝으로 본다', () => {
    const { cards } = checkPunctuationPairs(['‘가 나', '여기‘다 말']);
    expect(cards.map((c) => c.kind)).toEqual([CARD_KIND.SHAPE_OPENER_AT_CLOSE]);
  });

  it('열린 따옴표는 여는 쪽과 다음 1쪽 안에서 닫히면 짝이 맞는다', () => {
    expect(checkPunctuationPairs(['“가', '나”']).cards).toEqual([]);
  });

  it('다음 1쪽을 넘겨 닫히는 따옴표는 짝 없는 열림과 짝 없는 닫힘으로 올린다 (엉뚱한 짝을 잇지 않는다)', () => {
    const { cards } = checkPunctuationPairs(['“가', '본문', '나”']);
    expect(cards.map((c) => c.kind)).toEqual([CARD_KIND.UNPAIRED_OPEN, CARD_KIND.UNPAIRED_CLOSE]);
    expect(cards[0]).toMatchObject({ pageIndex: 0 });
    expect(cards[1]).toMatchObject({ pageIndex: 2 });
  });

  it('2쪽 이상 앞의 열린 따옴표는 짝으로 보지 않는다 (짝 없는 열림으로 올린다)', () => {
    const { cards } = checkPunctuationPairs(['‘가 나', '본문', '여기‘다 말']);
    expect(cards.map((c) => c.kind)).toEqual([CARD_KIND.UNPAIRED_OPEN, CARD_KIND.UNPAIRED_OPEN]);
    expect(cards[0]).toMatchObject({ pageIndex: 0 });
  });

  it('괄호는 중첩이 허용되므로 열린 괄호 안의 괄호는 오류가 아니다', () => {
    expect(kinds('(주석에(나) 끝)')).toEqual([]);
  });

  it('앞뒤가 모두 닫는 작은따옴표면(앞은 한글 뒤에 옴) 오류 카드 하나로 올린다', () => {
    expect(kinds('개개’미망인’이라는 말')).toEqual([CARD_KIND.SHAPE_CLOSER_AT_OPEN]);
  });

  it('앞에 열린 작은따옴표가 있으면 여는 자리에 닫는 모양이 와도 짝으로 보고 모양 카드 하나만 남긴다', () => {
    expect(kinds('그는 ‘ ’다.')).toEqual([CARD_KIND.SHAPE_CLOSER_AT_OPEN]);
  });

  it('아포스트로피(’97, 라틴 앞 ’)는 짝에서 뺀다', () => {
    expect(kinds('’97년 이후 Kim’s 책')).toEqual([]);
  });

  it('ASCII 따옴표는 판정하지 않는다', () => {
    expect(kinds('"가 나')).toEqual([]);
  });

  it('닫는 자리의 여는 괄호는 모양 오류로 올리고, 뒤에 닫는 괄호가 있으면 짝으로 본다', () => {
    expect(kinds('(주석(')).toEqual([CARD_KIND.SHAPE_OPENER_AT_CLOSE]);
    expect(kinds('곡선( 89 끝)')).toEqual([]);
  });

  it('여는 괄호 뒤 연도 주석은 기호 모양이 아니다', () => {
    expect(kinds('연도(2003년 한국은행 통계)')).not.toContain(
      CARD_KIND.SHAPE_OPENER_AT_CLOSE,
    );
    expect(kinds('연도(\n2003년 한국은행 통계)')).not.toContain(
      CARD_KIND.SHAPE_OPENER_AT_CLOSE,
    );
  });

  it('닫는 기호가 뒤 30자 안에 있으면 (?) 같은 정상 표기로 본다', () => {
    expect(kinds('가(?) 나')).toEqual([]);
  });

  it('조사·어미가 뒤에 오는 닫는 모양은 여는 자리로 보지 않는다', () => {
    expect(kinds('그것은 ’의 몫이다.’')).not.toContain(CARD_KIND.SHAPE_CLOSER_AT_OPEN);
  });

  it.each([
    '1) 방한 외래관광객',
    '12) 항목',
    '1)방한',
    '가) 내용',
    '나) 다음',
    'ㄱ) 항목',
    'A) Title',
    'a) title',
  ])('항 번호 닫힘은 짝에서 뺀다: %s', (text) => {
    expect(kinds(text)).toEqual([]);
  });

  it('여는 짝이 있는 (1) (가) 는 그대로 맞춘다', () => {
    expect(kinds('(1) 참고')).toEqual([]);
    expect(kinds('(가) 조항')).toEqual([]);
  });

  it('단어 뒤 닫는 괄호는 항 번호가 아니므로 짝 없는 닫힘으로 남긴다', () => {
    expect(kinds('말했다)')).toEqual([CARD_KIND.UNPAIRED_CLOSE]);
    expect(kinds('끝)')).toEqual([CARD_KIND.UNPAIRED_CLOSE]);
  });
});

describe('줄 끝 여는 괄호 + 다음 줄 글머리 기호', () => {
  it('「대처한다(⏎♥ 젖병에」는 닫는 자리의 여는 모양이 아니다', () => {
    const k = kinds('다른 방법으로 대처한다(\n♥ 젖병에 흥미를 잃게 만든다.');
    expect(k).not.toContain(CARD_KIND.SHAPE_OPENER_AT_CLOSE);
  });

  it('글머리 기호 없이 끝나는 「(」는 예전대로 잡는다', () => {
    expect(kinds('방법으로 대처한다(')).toContain(
      CARD_KIND.SHAPE_OPENER_AT_CLOSE,
    );
  });
});
