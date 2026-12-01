/**
 * 짝 맞춤 기호 판정(punctuationPairCheck)을 띄어쓰기 「문장부호」 묶음의 결과 모양으로 바꾼다.
 * 책 단위 판정이므로 쪽 하나씩이 아니라 쪽 배열 전체를 받는다.
 * 자동 수정은 하지 않는다 (suggestedText는 빈 문자열).
 */
import { checkPunctuationPairs, CARD_KIND } from './punctuationPairCheck.js';

export const PUNCT_PAIR_LABEL = '짝 맞춤 (여는·닫는 기호)';
export const PUNCT_PAIR_TIP =
  '여는 기호와 닫는 기호가 짝이 맞지 않는 자리. 여는 기호와 닫는 기호는 같은 쪽 또는 다음 1쪽 안에서 닫혀야 함. 자동 수정 없이 편집자가 확인.';
export const PUNCT_SHAPE_LABEL = '기호 모양 (여는 자리의 닫는 모양 등)';
export const PUNCT_SHAPE_TIP =
  '여는 자리에 닫는 모양이 오거나, 닫는 자리에 여는 모양이 온 자리. 앞뒤가 모두 닫는 기호이거나 모두 여는 기호인 경우 포함. 자동 수정 없이 편집자가 확인.';

const PAIR_KINDS = new Set([CARD_KIND.UNPAIRED_OPEN, CARD_KIND.UNPAIRED_CLOSE]);
const SHAPE_KINDS = new Set([CARD_KIND.SHAPE_OPENER_AT_CLOSE, CARD_KIND.SHAPE_CLOSER_AT_OPEN]);

/**
 * @param {import('./pdfService.js').PageData[]} pageTexts
 * @param {(kind: string) => boolean} keep
 * @returns {{ pageNum: number, index: number, matchedText: string, suggestedText: string }[]}
 */
function cardsToHits(pageTexts, keep) {
  const pages = Array.isArray(pageTexts) ? pageTexts : [];
  const texts = pages.map((p) => String(p?.text ?? ''));
  const { cards } = checkPunctuationPairs(texts);
  /** @type {{ pageNum: number, index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  for (const card of cards) {
    if (!keep(card.kind)) continue;
    const page = pages[card.pageIndex];
    const pageNum = Number(page?.pageNum);
    if (!Number.isFinite(pageNum)) continue;
    const glyph = texts[card.pageIndex][card.offset] ?? '';
    if (!glyph) continue;
    hits.push({ pageNum, index: card.offset, matchedText: glyph, suggestedText: '' });
  }
  return hits;
}

/** 짝 없는 열림·닫힘 */
export function findPunctPairBookHits(pageTexts) {
  return cardsToHits(pageTexts, (kind) => PAIR_KINDS.has(kind));
}

/** 여는 자리의 닫는 모양 · 닫는 자리의 여는 모양 */
export function findPunctShapeBookHits(pageTexts) {
  return cardsToHits(pageTexts, (kind) => SHAPE_KINDS.has(kind));
}
