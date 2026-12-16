/**
 * 문장 끝 마침표 뒤 괄호를 붙인 것(「다.(」)과 띄운 것(「다. (」)이 한 책에서 섞이면
 * 적게 쓴 쪽을 잡는다. 책 단위 판정(findBookHits). 「문장부호 띄어쓰기」 묶음의 한 모듈.
 *
 * 근거: 국립국어원 「문장 부호 해설」(2014) 46~47쪽 — 문장 끝에 나오는 괄호는 앞말에
 * 붙여 쓰는 것이 일반적이고, 괄호 안 내용이 앞 문장과 직접 관계가 없거나 특별히 구분할
 * 필요가 있을 때는 띄어 쓰기도 한다. 둘 다 틀린 표기가 아니므로 오류로 보지 않고,
 * 한 책 안에서 한쪽으로 맞추라는 권고로만 낸다(middleDotMix·thousandsSeparatorMix와 같은 다수결).
 *
 * - 마침표(.) 앞이 한글 음절이고, 같은 줄에서 괄호「(」가 바로 붙거나 공백 한 칸 뒤에 올 때만 센다.
 *   영문 약어(「E.A.S.Y.(」 「Y. (」), 닫는 괄호 뒤(「). (」), 줄이 바뀐 경우는 세지 않는다.
 * - 물음표·느낌표는 세지 않는다(점검표 「…인가? (배고픔)」처럼 쓰임이 달라 섞어 세면 판정이 흔들린다).
 * - 붙임·띄움 수가 같으면 잡지 않는다.
 */

export const SENTENCE_END_PAREN_MIX_LABEL = '마침표 뒤 괄호 띄어쓰기';
export const SENTENCE_END_PAREN_MIX_TIP =
  '문장 끝 마침표 뒤 괄호는 붙이거나(다.() 띄우거나(다. () 한 책 안에서 한쪽으로 맞춘다 (둘 다 허용, 「문장 부호 해설」 2014)';

/** 한글 + 마침표 + (공백 0~1칸, 줄바꿈 아님) + 여는 괄호 */
const END_PAREN_RE = /([가-힣])\.([  ]?)\(/g;

/**
 * @param {{ pageNum?: number, text?: string }[]} pageTexts
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string, tip: string }[]}
 */
export function findSentenceEndParenMixBookHits(pageTexts) {
  /** @type {{ pageNum: number, index: number, syllable: string, spaced: boolean }[]} */
  const all = [];
  let glued = 0;
  let spaced = 0;
  for (const page of pageTexts ?? []) {
    const text = String(page?.text ?? '');
    const pageNum = Number(page?.pageNum);
    if (!text || !Number.isFinite(pageNum)) continue;
    END_PAREN_RE.lastIndex = 0;
    let m;
    while ((m = END_PAREN_RE.exec(text))) {
      const isSpaced = m[2].length > 0;
      all.push({ pageNum, index: m.index, syllable: m[1], spaced: isSpaced });
      if (isSpaced) spaced += 1;
      else glued += 1;
    }
  }
  if (!glued || !spaced || glued === spaced) return [];
  const majoritySpaced = spaced > glued;
  return all
    .filter((hit) => hit.spaced !== majoritySpaced)
    .map((hit) => ({
      pageNum: hit.pageNum,
      index: hit.index,
      matchedText: hit.spaced ? `${hit.syllable}. (` : `${hit.syllable}.(`,
      suggestedText: hit.spaced ? `${hit.syllable}.(` : `${hit.syllable}. (`,
      tip: SENTENCE_END_PAREN_MIX_TIP,
    }));
}
