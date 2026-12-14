/**
 * 짝 맞춤 기호 판정 (문장부호). 설계: project-docs/punctuation-pair-design-2026-12-01.md
 *
 * - 입력은 책 한 권의 쪽 텍스트 배열이다. 짝은 쪽을 넘어 잇되, 여는 쪽과 그 다음 1쪽 안에서만 닫힌다.
 *   그 안에 닫히지 않은 열린 기호는 짝 없는 열림이다. 앞 1쪽 안의 열린 기호만 「앞에 열린 기호」로 본다.
 * - 모양 오류는 자리 기준이다. 여는 자리에 닫는 모양이 오거나, 닫는 자리에 여는 모양이 오면 모양 카드로 올린다.
 *   기호는 종류대로 짝을 세고, 모양 카드와 겹치는 짝 없는 카드는 따로 올리지 않는다.
 *   닫는 모양이 여는 자리에 왔을 때 앞에 열린 기호가 없으면 여는 기호로 보고 뒤의 닫는 기호와 짝을 잇는다.
 * - ASCII " ' 는 판정하지 않는다 (설계 §4). 아포스트로피(’97, 라틴 앞 ’)는 짝에서 뺀다 (r4).
 * - 목차·조항 번호 닫힘 `1)` `가)` `ㄱ)` `A)` 는 여는 짝이 없을 때만 뺀다. `(1)` `(가)` 는 그대로 짝을 잇는다.
 * - 자동 수정은 하지 않는다. 카드만 돌려준다.
 */

export const PUNCTUATION_PAIRS = Object.freeze([
  { id: '큰따옴표', open: '“', close: '”', nest: false },
  { id: '작은따옴표', open: '‘', close: '’', nest: false },
  { id: '낫표', open: '「', close: '」', nest: false },
  { id: '겹낫표', open: '『', close: '』', nest: false },
  { id: '괄호', open: '(', close: ')', nest: true },
  { id: '대괄호', open: '[', close: ']', nest: true },
  { id: '중괄호', open: '{', close: '}', nest: true },
  { id: '꺾은괄호', open: '<', close: '>', nest: true },
  { id: '꺾쇠', open: '〈', close: '〉', nest: true },
]);

export const CARD_KIND = Object.freeze({
  UNPAIRED_OPEN: 'unpaired-open',
  UNPAIRED_CLOSE: 'unpaired-close',
  SHAPE_OPENER_AT_CLOSE: 'shape-opener-at-close',
  SHAPE_CLOSER_AT_OPEN: 'shape-closer-at-open',
});

const LOOKAHEAD = 30;
const CONTEXT_RADIUS = 25;
// 「앞에 열린 기호」를 거슬러 볼 범위. 현재 쪽과 그 앞 1쪽까지만 본다 (문단은 구분하지 않는다).
const RECENT_PAGES = 1;
// 열린 기호는 여는 쪽과 그 다음 1쪽 안에서 닫혀야 한다. 넘기면 짝 없는 열림이다.
const CLOSE_WITHIN_PAGES = 1;

const pairByOpen = new Map(PUNCTUATION_PAIRS.map((p) => [p.open, p]));
const pairByClose = new Map(PUNCTUATION_PAIRS.map((p) => [p.close, p]));
const OPEN_GLYPHS = '([{<〈“‘「『';

// 닫는 모양 바로 뒤에 오면 여는 자리가 아니라 조사·어미로 본다 (r3).
const JOSA_ENDING_PREFIX = [
  '라고', '라는', '라서', '라며', '라', '이라고', '이라는', '이라서', '이라며', '이라',
  '이다', '였다', '입니다', '처럼', '에서', '으로', '이나', '이며', '이고', '이란', '이든',
  '하고', '하는', '한', '할', '했', '된', '되', '지', '고', '며', '면', '요', '든',
  '의', '이', '가', '은', '는', '을', '를', '에', '와', '과', '도', '만', '로', '인',
].sort((a, b) => b.length - a.length);

const isHangul = (ch) => ch >= '\uAC00' && ch <= '\uD7A3';
const isAlnum = (ch) => /[A-Za-z0-9]/.test(ch || '');
const isLatin = (ch) => /[A-Za-z]/.test(ch || '');
const isSpace = (ch) => /\s/.test(ch || '');
const isSentencePunct = (ch) => ch !== undefined && ch !== '' && '.?!…,、'.includes(ch);
const startsWithJosa = (text, i) => JOSA_ENDING_PREFIX.some((j) => text.startsWith(j, i));

/** 가나다라… 항 번호. 단어 끝 `했다)` 와 구분하려고 앞이 공백·줄 시작일 때만 쓴다. */
const LIST_HANGUL = '가나다라마바사아자차카타파하';
const LIST_JAMO = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';

function isListBoundary(ch) {
  return ch === '' || isSpace(ch);
}

/**
 * 여는 `(` 없이 쓰인 항 번호 닫힘인가. `1)` `12)` `가)` `ㄱ)` `A)`.
 * 앞에 열린 괄호가 있으면 호출하지 않는다 — `(1)` 은 짝으로 남긴다.
 */
function isListMarkerCloser(text, i) {
  if (text[i] !== ')') return false;
  let k = i - 1;
  if (k < 0) return false;
  if (/\d/.test(text[k])) {
    while (k >= 0 && /\d/.test(text[k])) k -= 1;
    return true;
  }
  if (/[A-Za-z]/.test(text[k])) {
    while (k >= 0 && /[A-Za-z]/.test(text[k])) k -= 1;
    const left = k >= 0 ? text[k] : '';
    return isListBoundary(left);
  }
  const label = text[k];
  if (!LIST_HANGUL.includes(label) && !LIST_JAMO.includes(label)) return false;
  const left = k > 0 ? text[k - 1] : '';
  return isListBoundary(left);
}

function isApostrophe(text, i) {
  if (text[i] !== '’') return false;
  const prev = i > 0 ? text[i - 1] : '';
  const n1 = text[i + 1] || '';
  const n2 = text[i + 2] || '';
  if (/\d/.test(n1) && /\d/.test(n2)) return true;
  return isLatin(prev);
}

function hasMatchingCloserAhead(text, i, closeCh) {
  const end = Math.min(text.length, i + 1 + LOOKAHEAD);
  return text.slice(i + 1, end).includes(closeCh);
}

/** 현재 쪽 기준 범위 안에 같은 쌍의 열린 기호가 있는가. */
function hasRecentOpen(stack, pageIndex) {
  return stack.some((e) => e.pageIndex >= pageIndex - RECENT_PAGES);
}

/** 범위 안의 가장 가까운 열린 기호를 스택에서 꺼낸다. 없으면 null. */
function takeRecentOpen(stack, pageIndex) {
  for (let k = stack.length - 1; k >= 0; k -= 1) {
    if (stack[k].pageIndex >= pageIndex - RECENT_PAGES) return stack.splice(k, 1)[0];
  }
  return null;
}

function contextAt(text, i) {
  return text
    .slice(Math.max(0, i - CONTEXT_RADIUS), Math.min(text.length, i + CONTEXT_RADIUS + 1))
    .replace(/\s+/g, ' ');
}

function nextNonSpaceChar(text, i) {
  let k = i + 1;
  while (k < text.length && isSpace(text[k])) k += 1;
  return k < text.length ? text[k] : '';
}

/** 줄머리 글머리 기호. */
const BULLET_GLYPHS = '♥♡●○■□◆◇▶▷▪▫※•★☆';

/** 여는 기호가 닫는 자리에 쓰였는가 (r5 규칙: 앞이 한글·영숫자, 뒤가 공백·문장부호·줄 끝). */
function isOpenerAtCloseSlot(text, i, pair, hasOpenSameKind) {
  const prev = i > 0 ? text[i - 1] : '';
  const next = i + 1 < text.length ? text[i + 1] : '';
  // 괄호류: 공백·줄바꿈 뒤에 글자·숫자가 오면 여는 주석 `(2003년`이지, 닫는 자리의 여는 모양이 아니다.
  if (pair.nest) {
    const after = nextNonSpaceChar(text, i);
    if (isHangul(after) || isAlnum(after)) return false;
    // 줄 끝 「(」 다음 줄이 글머리 기호(♥ 등)로 시작하면, 뒤따를 「8장 참고)」 조각이
    // 다른 글꼴로 갈라져 밀려난 것이지 닫는 자리의 여는 모양이 아니다.
    if (BULLET_GLYPHS.includes(after) && /[\r\n]/.test(text.slice(i + 1, text.indexOf(after, i + 1)))) {
      return false;
    }
  }
  // 따옴표·낫표는 중첩하지 않으므로, 앞에 열린 기호가 있는데 한글 뒤에 같은 여는 기호가 오면 닫는 자리의 오류다 (예: `‘여기‘다`).
  const nestingNotAllowedHere = !pair.nest && hasOpenSameKind && (isHangul(next) || isAlnum(next));
  const slot = i > 0 && (isHangul(prev) || isAlnum(prev))
    && (next === '' || isSpace(next) || isSentencePunct(next) || nestingNotAllowedHere);
  return slot && !hasMatchingCloserAhead(text, i, pair.close);
}

/**
 * 닫는 기호가 여는 자리에 쓰였는가. 뒤가 한글·영숫자이고 조사·어미가 아니어야 한다.
 * 앞이 쪽 시작·공백·여는 기호이면 여는 자리다. 앞이 한글·영숫자이면 앞 1쪽 안에 열린 짝이 없을 때만 여는 자리로 본다
 * (예: `개개’미망인’`에서 앞의 ’는 짝 없이 닫는 기호라 여는 자리의 오류로 본다).
 */
function isCloserAtOpenSlot(text, i, noRecentOpen) {
  const prev = i > 0 ? text[i - 1] : '';
  const next = i + 1 < text.length ? text[i + 1] : '';
  const afterSpaceOrOpener = i === 0 || isSpace(prev) || OPEN_GLYPHS.includes(prev);
  const afterWordWithoutOpen = noRecentOpen && (isHangul(prev) || isAlnum(prev));
  return (afterSpaceOrOpener || afterWordWithoutOpen)
    && (isHangul(next) || isAlnum(next))
    && !startsWithJosa(text, i + 1);
}

/**
 * 한 책의 쪽 텍스트들을 판정한다.
 * @param {string[]} pages 쪽 순서대로 쪽 텍스트
 * @returns {{ cards: Array<{kind: string, pairId: string, pageIndex: number, offset: number, context: string}> }}
 */
export function checkPunctuationPairs(pages) {
  const cards = [];
  const stacks = new Map(PUNCTUATION_PAIRS.map((p) => [p.id, []]));

  const pushCard = (kind, pair, entry) => {
    cards.push({ kind, pairId: pair.id, pageIndex: entry.pageIndex, offset: entry.offset, context: entry.context });
  };

  const open = (pair, entry) => {
    const stack = stacks.get(pair.id);
    if (!pair.nest && stack.length > 0) {
      // 따옴표·낫표는 중첩하지 않는다. 앞의 여는 기호는 짝 없이 남은 것이다.
      const displaced = stack.pop();
      if (!displaced.shape) pushCard(CARD_KIND.UNPAIRED_OPEN, pair, displaced);
    }
    stack.push(entry);
  };

  const close = (pair, entry) => {
    const stack = stacks.get(pair.id);
    if (stack.length > 0) {
      stack.pop();
    } else {
      pushCard(CARD_KIND.UNPAIRED_CLOSE, pair, entry);
    }
  };

  // 여는 쪽 다음 1쪽을 넘긴 열린 기호는 짝 없는 열림으로 올리고 스택에서 뺀다 (모양 카드로 이미 올린 기호는 제외).
  const expireOpens = (pageIndex) => {
    for (const pair of PUNCTUATION_PAIRS) {
      const stack = stacks.get(pair.id);
      const kept = [];
      for (const e of stack) {
        if (e.pageIndex < pageIndex - CLOSE_WITHIN_PAGES) {
          if (!e.shape) pushCard(CARD_KIND.UNPAIRED_OPEN, pair, e);
        } else {
          kept.push(e);
        }
      }
      stack.splice(0, stack.length, ...kept);
    }
  };

  pages.forEach((text, pageIndex) => {
    expireOpens(pageIndex);
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"' || ch === "'") continue;
      if (ch === '’' && isApostrophe(text, i)) continue;

      const entry = { pageIndex, offset: i, context: contextAt(text, i), shape: false };

      if (pairByOpen.has(ch)) {
        const pair = pairByOpen.get(ch);
        const stack = stacks.get(pair.id);
        const recent = hasRecentOpen(stack, pageIndex);
        if (isOpenerAtCloseSlot(text, i, pair, recent)) {
          // 모양 오류: 닫는 자리의 여는 모양. 앞 1쪽 안에 열린 기호가 있으면 둘 다 여는 기호인 오류이므로 그 짝으로 보고 카드 하나만 남긴다.
          // 없으면 여는 기호로 올려 뒤의 닫는 기호와 짝을 잇는다. 짝 없는 카드는 모양 카드와 겹치므로 따로 올리지 않는다.
          pushCard(CARD_KIND.SHAPE_OPENER_AT_CLOSE, pair, entry);
          if (recent) takeRecentOpen(stack, pageIndex);
          else open(pair, { ...entry, shape: true });
        } else {
          open(pair, entry);
        }
      } else if (pairByClose.has(ch)) {
        const pair = pairByClose.get(ch);
        const stack = stacks.get(pair.id);
        const recent = hasRecentOpen(stack, pageIndex);
        if (!recent && isListMarkerCloser(text, i)) continue;
        if (isCloserAtOpenSlot(text, i, !recent)) {
          // 모양 오류: 여는 자리의 닫는 모양. 앞 1쪽 안에 열린 기호가 있으면 그 짝으로 보고,
          // 없으면 여는 기호로 올려 뒤의 닫는 기호와 짝을 잇는다 (모양 카드 하나만 남긴다).
          pushCard(CARD_KIND.SHAPE_CLOSER_AT_OPEN, pair, entry);
          if (recent) takeRecentOpen(stack, pageIndex);
          else stack.push({ ...entry, shape: true });
        } else {
          close(pair, entry);
        }
      }
    }
  });

  for (const pair of PUNCTUATION_PAIRS) {
    for (const entry of stacks.get(pair.id)) {
      if (!entry.shape) pushCard(CARD_KIND.UNPAIRED_OPEN, pair, entry);
    }
  }

  return { cards };
}

/**
 * 쪽 하나짜리 편의 함수. 책 단위 판정과 같은 규칙을 쓴다.
 * @param {string} text
 */
export function checkPunctuationPairsInText(text) {
  return checkPunctuationPairs([text]);
}
