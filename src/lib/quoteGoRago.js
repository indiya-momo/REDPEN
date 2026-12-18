/**
 * 큰따옴표로 직접 인용한 말 뒤에 간접 인용 조사 「고」를 쓴 곳을 잡는다.
 * 「먹는다.”고 했다」 → 「먹는다.”라고 했다」 (직접 인용 뒤에는 「라고」를 쓴다).
 *
 * - 닫는 큰따옴표(” 또는 곧은 ")를 본다. 작은따옴표(’ ')는 생각·강조에 쓰여
 *   「‘됐다’고 생각했다」처럼 간접 인용으로 읽히는 경우가 많아 보지 않는다.
 *   다만 따옴표 바로 앞이 문장 끝 부호(. ? ! …)이면 직접 인용으로 보고 잡는다
 *   (「자야겠다.’고 말하세요」 → 「자야겠다.’라고」, 베이비 위스퍼 10529줄).
 * - 따옴표와 「고」 사이에 공백이나 줄바꿈이 하나 끼어 있어도 잡는다
 *   (PDF 추출에서 「먹는다.”」 줄 끝 + 다음 줄 「고 했다」로 갈리는 경우).
 * - 「고」 바로 뒤에 한글이 이어지면 다른 낱말로 보고 잡지 않는다
 *   (「”고는」 「”고요」 「”\n고개를」).
 * - 「”하고」 「”라고」는 「고」 앞에 다른 글자가 있으므로 애초에 걸리지 않는다.
 * - 곧은 " 는 여는·닫는 모양이 같아서, 바로 앞이 공백·줄 처음이 아닐 때만 닫는 따옴표로 본다.
 * - 쪽 단위로 본다. 따옴표가 한 쪽 끝, 「고」가 다음 쪽 처음에 오는 경우는 잡지 못한다.
 *
 * 같은 모듈에서 「.”는」도 잡는다. 「온다.”는 말」 → 「온다.”라는 말」.
 * - 따옴표 바로 앞이 문장 끝 부호(. ? ! …)일 때만 본다. 따옴표로 묶은 낱말에 붙은 주제 조사
 *   (「“안아주기”는」)는 바른 표기라 잡지 않는다.
 * - 「고」와 같이 공백·줄바꿈 한 번, 뒤에 한글이 이어지면 제외(「.”는데」).
 * - 「는」은 작은따옴표도 본다(「안아준다.’는 것」). 문장 끝 부호 뒤라 생각·강조의 따옴표와 헷갈리지 않는다.
 * - 뒤에 꾸밀 말 없이 주제로 쓰였으면(「“스스로 먹는다.”는 어떤 의미인가」) 「라는 말은」처럼 고친다.
 */

export const QUOTE_GO_LABEL = '직접 인용 뒤 「라고」';
export const QUOTE_GO_TIP =
  '직접 인용한 말 뒤에는 「고」가 아니라 「라고」를 쓴다 (「먹는다.”고」 → 「먹는다.”라고」, 「자야겠다.’고」 → 「자야겠다.’라고」)';

export const QUOTE_NEUN_LABEL = '직접 인용 뒤 「라는」';
export const QUOTE_NEUN_TIP =
  '문장 끝 부호로 끝난 직접 인용 뒤에는 「는」이 아니라 「라는」을 쓴다 (「온다.”는 말」 → 「온다.”라는 말」, 뒤에 꾸밀 말이 없으면 「라는 말은」)';

/** 닫는 큰따옴표 + (공백·줄바꿈 한 번) + 고 + 뒤에 한글 없음 */
const QUOTE_GO_RE = /(?<=\S)(["”])([ \t]*(?:\r?\n[ \t]*)?)고(?![가-힣])/g;

/** 문장 끝 부호 + 닫는 작은따옴표 + (공백·줄바꿈 한 번) + 고 + 뒤에 한글 없음 */
const QUOTE_GO_SINGLE_RE = /(?<=[.?!…])(’)([ \t]*(?:\r?\n[ \t]*)?)고(?![가-힣])/g;

/** 문장 끝 부호 + 닫는 큰따옴표·작은따옴표 + (공백·줄바꿈 한 번) + 는 + 뒤에 한글 없음 */
const QUOTE_NEUN_RE = /(?<=[.?!…])(["”’])([ \t]*(?:\r?\n[ \t]*)?)는(?![가-힣])/g;

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string, label?: string, tip?: string }[]}
 */
export function findQuoteGoHits(text) {
  const src = String(text ?? '');
  if (!src) return [];
  QUOTE_GO_RE.lastIndex = 0;
  /** @type {{ index: number, matchedText: string, suggestedText: string, kind: string, label?: string, tip?: string }[]} */
  const hits = [];
  let m;
  while ((m = QUOTE_GO_RE.exec(src))) {
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${m[1]}라고`,
      kind: 'quote-go',
    });
  }
  QUOTE_GO_SINGLE_RE.lastIndex = 0;
  while ((m = QUOTE_GO_SINGLE_RE.exec(src))) {
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${m[1]}라고`,
      kind: 'quote-go',
    });
  }
  QUOTE_NEUN_RE.lastIndex = 0;
  while ((m = QUOTE_NEUN_RE.exec(src))) {
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${m[1]}라는`,
      kind: 'quote-neun',
      label: QUOTE_NEUN_LABEL,
      tip: QUOTE_NEUN_TIP,
    });
  }
  return hits.sort((a, b) => a.index - b.index);
}
