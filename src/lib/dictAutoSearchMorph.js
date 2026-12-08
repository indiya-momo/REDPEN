import { isNounsJoinedReading } from './nounNounSpan.js';

/**
 * 사전 자동 검색(명사) — 마지막 조각 형태소 판정.
 * 싼 3조건으로 나온 붙여 쓰기 후보만 본다. 마지막 조각이 명사이고
 * 그 명사가 조각 끝에서 끝날 때만 붙이라고 한다.
 * 관형사·용언·관형형이거나, 뒤 글자와 이어져 한 명사가 되면 뺀다.
 * 분석이 없거나 이어 맞지 않으면 붙여 쓰기 제안을 내지 않는다.
 * 분석 결과는 Kiwi(브라우저) → 바른(api/) 순으로 채운 것을 쓴다(dictAutoSearchMorphPrepare.js).
 */

/** 문맥 창: 지적 앞뒤로 이 글자 수 안쪽에서 어절 경계로 자른다. */
const CONTEXT_CHARS = 16;

const UNCERTAIN_TAGS = new Set(['UNK', 'NA', 'NF', 'NV', 'XR']);

/** 호환 자모 받침(Kiwi가 큰 → 크+ᆫ처럼 자른 조각) → 종성 자모 */
const COMPAT_TO_FINAL = {
  'ㄱ': 'ᆨ', 'ㄲ': 'ᆩ', 'ㄳ': 'ᆪ', 'ㄴ': 'ᆫ', 'ㄵ': 'ᆬ', 'ㄶ': 'ᆭ',
  'ㄷ': 'ᆮ', 'ㄹ': 'ᆯ', 'ㄺ': 'ᆰ', 'ㄻ': 'ᆱ', 'ㄼ': 'ᆲ', 'ㄽ': 'ᆳ',
  'ㄾ': 'ᆴ', 'ㄿ': 'ᆵ', 'ㅀ': 'ᆶ', 'ㅁ': 'ᆷ', 'ㅂ': 'ᆸ', 'ㅄ': 'ᆹ',
  'ㅅ': 'ᆺ', 'ㅆ': 'ᆻ', 'ㅇ': 'ᆼ', 'ㅈ': 'ᆽ', 'ㅊ': 'ᆾ', 'ㅋ': 'ᆿ',
  'ㅌ': 'ᇀ', 'ㅍ': 'ᇁ', 'ㅎ': 'ᇂ',
};

/** @param {string | undefined} tag */
function tagBase(tag) {
  return String(tag ?? '').split('-')[0].replace(/_+$/, '');
}

/**
 * 명사 조각으로 인정하는 태그. 수사(NR)는 제외.
 * @param {string | undefined} tag
 */
export function isNominalMorphTag(tag) {
  const base = tagBase(tag);
  if (base === 'NR') return false;
  return base.startsWith('N') && !UNCERTAIN_TAGS.has(base);
}

/** @param {string | undefined} tag */
function isNominalAffixTag(tag) {
  const base = tagBase(tag);
  return base === 'XSN' || base === 'XPN';
}

/** @param {string | undefined} tag */
function isUncertainTag(tag) {
  return UNCERTAIN_TAGS.has(tagBase(tag));
}

/**
 * 지적 앞뒤 문맥을 어절 경계까지 잘라 분석 입력으로 쓴다.
 * 줄바꿈은 창에 넣지 않는다. 줄 끝에서 잘린 조각은
 * dictAutoSearchMorphWindow가 다음 줄 첫 조각을 이어 붙인다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @returns {{ window: string, relStart: number, relEnd: number }}
 */
export function dictAutoSearchContextWindow(text, start, end) {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = text.indexOf('\n', end);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;

  let from = Math.max(lineStart, start - CONTEXT_CHARS);
  while (from > lineStart && !/\s/.test(text[from - 1])) from -= 1;
  let to = Math.min(lineEnd, end + CONTEXT_CHARS);
  while (to < lineEnd && !/\s/.test(text[to])) to += 1;

  return {
    window: text.slice(from, to),
    relStart: start - from,
    relEnd: end - from,
  };
}

/**
 * 마지막 조각이 줄 끝이면, 다음 줄 맨 앞 한글 조각을 돌려준다.
 * 다음 줄이 숫자·빈 줄이면 빈 문자열.
 * @param {string} text
 * @param {number} lastPieceEnd
 */
export function nextLineFirstHangulPiece(text, lastPieceEnd) {
  const after = String(text ?? '').slice(lastPieceEnd);
  const nl = after.match(/^[ \t\u00A0\u3000]*\n/);
  if (!nl) return '';
  const rest = after.slice(nl[0].length);
  const lineEnd = rest.indexOf('\n');
  const nextLine = lineEnd === -1 ? rest : rest.slice(0, lineEnd);
  const piece = nextLine.match(/^[ \t\u00A0\u3000]*([\uAC00-\uD7A3]+)/);
  return piece ? piece[1] : '';
}

/** 「자다」 활용이 「자」+이어짐으로 잘릴 때 (자지·자고·자는·자도·자기). */
const JA_SLEEP_CONTINUATION = new Set(['지', '고', '는', '도', '기']);

/**
 * 뒤 조각이 「자」 한 음절이고, 바로 뒤(같은 줄·다음 줄)가 「자다」 활용형이면 true.
 * 「이상 자\n지 않는다면」「이상 자\n고」 오탐을 막는다.
 * @param {string} text
 * @param {number} lastPieceStart
 * @param {number} lastPieceEnd
 */
export function lastPieceIsJaSleepVerb(text, lastPieceStart, lastPieceEnd) {
  if (String(text ?? '').slice(lastPieceStart, lastPieceEnd) !== '자') return false;
  const after = String(text ?? '').slice(lastPieceEnd);
  const glued = after.match(/^([지고는도기])/);
  if (glued && JA_SLEEP_CONTINUATION.has(glued[1])) return true;
  const spaced = after.match(/^[ \t\u00A0\u3000]+([지고는도기])/);
  if (spaced && JA_SLEEP_CONTINUATION.has(spaced[1])) return true;
  const next = nextLineFirstHangulPiece(text, lastPieceEnd);
  return Boolean(next && JA_SLEEP_CONTINUATION.has(next[0]));
}

/**
 * 마지막 조각 바로 뒤가 줄바꿈이고 다음 줄 첫 글자가 한글이 아니면 true.
 * 줄 끝에서 잘린 말이 이어질 수 없으므로(예: 「이상 자」 다음 줄이 30) 붙여 쓰기를 제안하지 않는다.
 * 다음 줄이 없거나 비어 있으면 알 수 없으므로 false.
 * @param {string} text
 * @param {number} lastPieceEnd
 */
export function lastPieceBlockedByNonHangulNextLine(text, lastPieceEnd) {
  const after = String(text ?? '').slice(lastPieceEnd);
  const nl = after.match(/^[ \t\u00A0\u3000]*\r?\n/);
  if (!nl) return false;
  const first = after.slice(nl[0].length).match(/^[ \t\u00A0\u3000]*(\S)/);
  if (!first) return false;
  return !/[\uAC00-\uD7A3]/.test(first[1]);
}

/**
 * 붙여 쓰기 후보를 분석할 창. 줄 끝에서 잘렸으면 다음 줄 첫 조각을 붙여
 * 「계속」「문제」처럼 한 말이 되는지 본다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {number} lastPieceEnd
 * @returns {{ window: string, relStart: number, relEnd: number }}
 */
export function dictAutoSearchMorphWindow(text, start, end, lastPieceEnd) {
  const ctx = dictAutoSearchContextWindow(text, start, end);
  const wrap = nextLineFirstHangulPiece(text, lastPieceEnd);
  if (!wrap) return ctx;
  return { ...ctx, window: ctx.window + wrap };
}

/**
 * Kiwi는 글자 위치(position)를 준다. 바른은 UTF-8 바이트라 창 길이를 넘으면 쓰지 않는다.
 * 기본형(었)과 표면(았)이 달라도 위치는 표면 칸을 가리키므로, 있을 때는 자모 이어 맞추기보다 위치를 쓴다.
 * @param {string} window
 * @param {{ position?: number, length?: number }[]} tokens
 */
function hasCharPositions(window, tokens) {
  const limit = window.length;
  let any = false;
  for (const token of tokens ?? []) {
    const pos = Number(token?.position);
    const len = Number(token?.length);
    if (!Number.isFinite(len) || len <= 0) continue;
    if (!Number.isFinite(pos) || pos < 0 || pos + len > limit) return false;
    any = true;
  }
  return any;
}

/**
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} relStart
 * @param {number} relEnd
 * @returns {{ tag: string, first: number, last: number }[]}
 */
function tokensCoveringRangeByPosition(tokens, relStart, relEnd) {
  /** @type {{ tag: string, first: number, last: number }[]} */
  const covered = [];
  for (const token of tokens ?? []) {
    const pos = Number(token?.position);
    const len = Number(token?.length);
    if (!Number.isFinite(pos) || !Number.isFinite(len) || len <= 0) continue;
    const end = pos + len;
    if (pos < relEnd && end > relStart) {
      covered.push({ tag: String(token?.tag ?? ''), first: pos, last: end - 1 });
    }
  }
  return covered;
}

/**
 * 토큰 표면을 자모 열로 푼다. 호환 자모 한 글자는 종성으로 본다.
 * @param {string} str
 * @returns {string[]}
 */
function tokenJamo(str) {
  const plain = str.replace(/\s+/g, '');
  if ([...plain].length === 1 && COMPAT_TO_FINAL[plain]) {
    return [COMPAT_TO_FINAL[plain]];
  }
  return [...plain.normalize('NFD')];
}

/**
 * 공백을 뺀 분석 입력을 자모 열로 풀고 토큰을 차례로 얹어, 지적 구간과 겹치는 토큰을 찾는다.
 * 분석기마다 position 기준이 달라(바른은 UTF-8 바이트) 글자 이어 맞추기로 구한다.
 * 지적 구간 끝까지 이어 맞추지 못하면 null.
 * @param {string} window
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {number} relStart
 * @param {number} relEnd
 * @returns {{ covered: { tag: string, first: number, last: number }[], rangeFrom: number, rangeTo: number } | null}
 */
function isAlignChar(ch) {
  if (!ch || /\s/.test(ch)) return false;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return true;
  if (COMPAT_TO_FINAL[ch]) return true;
  if (code >= 0x1100 && code <= 0x11ff) return true;
  if (code >= 0x3131 && code <= 0x318e) return true;
  return false;
}

function tokensCoveringRange(window, tokens, relStart, relEnd) {
  /** @type {number[]} */
  const stripped = [];
  for (let i = 0; i < window.length; i += 1) {
    if (isAlignChar(window[i])) stripped.push(i);
  }
  const rangeFrom = stripped.findIndex((i) => i >= relStart);
  if (rangeFrom === -1) return null;
  let rangeTo = stripped.findIndex((i) => i >= relEnd);
  if (rangeTo === -1) rangeTo = stripped.length;

  /** @type {string[]} */
  const stream = [];
  /** @type {number[]} */
  const syl = [];
  stripped.forEach((winIndex, s) => {
    for (const j of window[winIndex].normalize('NFD')) {
      stream.push(j);
      syl.push(s);
    }
  });

  /** @type {{ tag: string, first: number, last: number }[]} */
  const covered = [];
  let q = 0;
  for (const token of tokens ?? []) {
    if (q >= stream.length || syl[q] >= rangeTo) break;
    const jamo = tokenJamo(String(token?.str ?? '')).filter((ch) => isAlignChar(ch) || COMPAT_TO_FINAL[ch]);
    if (jamo.length === 0) continue;
    for (let k = 0; k < jamo.length; k += 1) {
      if (stream[q + k] !== jamo[k]) return null;
    }
    const first = syl[q];
    const last = syl[q + jamo.length - 1];
    q += jamo.length;
    if (last >= rangeFrom && first < rangeTo) {
      covered.push({ tag: String(token?.tag ?? ''), first, last });
    }
  }
  const reached = q >= stream.length || syl[q] >= rangeTo;
  if (!reached || covered.length === 0) return null;
  return { covered, rangeFrom, rangeTo };
}

/**
 * @typedef {'join' | 'drop'} MorphVerdict
 */

/**
 * @param {string} window
 * @param {number} relStart
 * @param {number} relEnd
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @returns {{ covered: { tag: string, first: number, last: number }[], rangeFrom: number, rangeTo: number } | null}
 */
function coveringForRange(window, relStart, relEnd, analyzed) {
  const tokens = analyzed?.tokens;
  if (!Array.isArray(tokens) || tokens.length === 0) return null;
  if (hasCharPositions(window, tokens)) {
    const covered = tokensCoveringRangeByPosition(tokens, relStart, relEnd);
    if (covered.length === 0) return null;
    return { covered, rangeFrom: relStart, rangeTo: relEnd };
  }
  const found = tokensCoveringRange(window, tokens, relStart, relEnd);
  if (!found) return null;
  return found;
}

/**
 * 문장 분석에서 지적 구간 전체가 명사(NNG·NNP)+명사인지.
 * 분석이 없거나 관형사·용언이 섞이면 아니다.
 * @param {string} window
 * @param {number} relStart
 * @param {number} relEnd
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 */
export function spanIsNounNounReading(window, relStart, relEnd, analyzed) {
  const found = coveringForRange(window, relStart, relEnd, analyzed);
  if (!found) return false;
  return isNounsJoinedReading(found.covered.map((row) => ({ tag: row.tag })));
}

/**
 * 마지막 조각만 보고 붙임 제안을 남길지 판정한다.
 * relStart·relEnd는 창 안에서 마지막 조각의 시작·끝이다.
 * - join: 마지막 조각을 덮는 형태소가 명사(접사 포함)이고 조각 끝에서 끝난다.
 * - drop: 분석이 없거나, 관형사·수사·용언·관형형이거나, 명사가 조각 끝을 넘어간다.
 * @param {string} window
 * @param {number} relStart
 * @param {number} relEnd
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @returns {MorphVerdict}
 */
export function judgeNounJoinByMorph(window, relStart, relEnd, analyzed) {
  const found = coveringForRange(window, relStart, relEnd, analyzed);
  if (!found) return 'drop';

  const { covered, rangeFrom, rangeTo } = found;
  if (covered.some((t) => isUncertainTag(t.tag))) return 'drop';
  for (const t of covered) {
    if (t.first < rangeFrom || t.last >= rangeTo) return 'drop';
    if (!isNominalMorphTag(t.tag) && !isNominalAffixTag(t.tag)) return 'drop';
  }
  return 'join';
}

const VERB_FRONT_TAGS = new Set(['VV', 'VA', 'VX', 'VCP', 'VCN', 'XSV', 'XSA']);

/** @param {string | undefined} tag */
function isVerbFrontTag(tag) {
  return VERB_FRONT_TAGS.has(tagBase(tag));
}

/** @param {string | undefined} tag */
function isEtmTag(tag) {
  return tagBase(tag) === 'ETM';
}

/** @param {string | undefined} tag */
function isDeterminerNumeralTag(tag) {
  const base = tagBase(tag);
  return base === 'MM' || base === 'NR';
}

/**
 * 앞 조각이 관형사·수사(MM·NR)이거나 용언+관형형(ETM)이면 뜻 갈림 검토로 남긴다.
 * 분석이 없거나 조각 밖으로 이어지면 버린다.
 * @param {string} window
 * @param {number} relStart
 * @param {number} relEnd
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @returns {MorphVerdict}
 */
export function judgeFrontPieceMeaningSplit(window, relStart, relEnd, analyzed) {
  const found = coveringForRange(window, relStart, relEnd, analyzed);
  if (!found) return 'drop';

  const { covered, rangeFrom, rangeTo } = found;
  if (covered.some((t) => isUncertainTag(t.tag))) return 'drop';
  for (const t of covered) {
    if (t.first < rangeFrom || t.last >= rangeTo) return 'drop';
  }
  if (covered.every((t) => isDeterminerNumeralTag(t.tag))) return 'join';
  const attributive = covered.every(
    (t) => isVerbFrontTag(t.tag) || isEtmTag(t.tag) || tagBase(t.tag) === 'EP',
  );
  if (
    attributive &&
    covered.some((t) => isVerbFrontTag(t.tag)) &&
    covered.some((t) => isEtmTag(t.tag))
  ) {
    return 'join';
  }
  return 'drop';
}

/** 지시 관형사·첫. 수 관형사 거르기에서 빼 둔다. */
const MEANING_SPLIT_KEEP_MM = new Set(['이', '그', '저', '첫']);

/** 수 관형사·한글 수량. 한·두·세…·몇·여러·천·만 */
const QUANTITY_MM = new Set([
  '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열',
  '한두', '두세', '서너', '네댓', '너댓', '대여섯', '예닐곱',
  '스무', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔',
  '석', '넉', '몇', '여러',
  '일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십', '백', '천', '만', '억',
]);

const TIME_LAST_NOUNS = new Set(['후', '때', '전', '뒤', '동안', '다음']);

/** @param {{ tag: string, first: number, last: number }[]} covered */
function lastCovered(covered) {
  let last = covered[0];
  for (const token of covered) {
    if (token.last > last.last || (token.last === last.last && token.first >= last.first)) {
      last = token;
    }
  }
  return last;
}

/**
 * 뜻 갈림 소음. 앞이 수사·수 관형사이거나, 관형형 뒤 의존 명사·때 명사면 카드를 내지 않는다.
 * 이·그·저·첫은 그대로 둔다.
 * @param {string} window
 * @param {number} frontStart
 * @param {number} frontEnd
 * @param {number} lastStart
 * @param {number} lastEnd
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 */
export function isMeaningSplitNoise(window, frontStart, frontEnd, lastStart, lastEnd, analyzed) {
  const front = coveringForRange(window, frontStart, frontEnd, analyzed);
  if (!front) return false;
  const frontSurface = String(window ?? '').slice(frontStart, frontEnd);
  if (!MEANING_SPLIT_KEEP_MM.has(frontSurface)) {
    if (front.covered.some((t) => tagBase(t.tag) === 'NR')) return true;
    if (
      front.covered.some((t) => tagBase(t.tag) === 'MM') &&
      QUANTITY_MM.has(frontSurface)
    ) {
      return true;
    }
  }
  if (!isEtmTag(lastCovered(front.covered).tag)) return false;
  const lastSurface = String(window ?? '').slice(lastStart, lastEnd);
  if (TIME_LAST_NOUNS.has(lastSurface)) return true;
  const last = coveringForRange(window, lastStart, lastEnd, analyzed);
  if (!last) return false;
  return last.covered.some((t) => tagBase(t.tag) === 'NNB');
}
