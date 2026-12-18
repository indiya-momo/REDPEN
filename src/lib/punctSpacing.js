/**
 * 한글 맞춤법 — 문장부호와 붙임·띄어.
 * - 종결·쉼표 뒤 한글은 한 칸
 * - 닫는 부호·따옴표와 조사·이다(라고 포함)는 붙임
 * - 닫는 따옴표와 하고·하며·하는는 띄움
 * - 쌍점은 앞말에 붙임(앞이 숫자인 시간·대비는 건너뜀)
 * - 여는 따옴표 앞은 한 칸
 * - 가운뎃점 뒤 불필요 공백 제거
 * - 소수+단위 사이 중복 점 제거
 * ruleEngine·시트 핫패스에 붙이지 않는다.
 * 「이」 조사 판정만 Kiwi 품사를 쓴다 (지시 관형사 「이 시점」 오판 방지).
 */
import { analyzeLine } from './kiwiMorph/analyze.js';
import { isJosaTag } from './kiwiMorph/tokens.js';

export const PUNCT_SPACING_CATEGORY = '문장부호';
export const PUNCT_SPACING_LABEL = '문장부호 띄어쓰기';
export const PUNCT_SPACING_TIP =
  '「한글 맞춤법」 부록(문장 부호): 문장 부호 뒤는 띄고, 닫는 부호·따옴표와 조사(라고)는 붙여 씀';

const UNIT_ALT = '킬로미터|센티미터|밀리미터|킬로그램|밀리그램|퍼센트|그램|리터|미터|센티|밀리|cm|mm|kg|km|m|g';

/** 닫는 부호 뒤 붙임 — 긴 것 먼저(이/가보다 입니다·인가요). */
const AFTER_CLOSE_ALT =
  '으로부터|으로|부터|까지|입니다|인가요|인가|인지|이며|이고|이면|이에요|예요|이었다|였다|이다|은|는|이|가|을|를|의|에|도|만|와|과|께|로';

/** 닫는 따옴표·겹낫표 (직선·둥근·」』) — 문자 클래스 안쪽만 */
const CLOSE_QUOTE_CHARS = `"'”’」』`;
const CLOSE_QUOTE_CLASS = `[${CLOSE_QUOTE_CHARS}]`;
/** 일반 조사·이다 붙임용 — 따옴표 + 》 ) 】 */
const CLOSE_MARK_CLASS = `[${CLOSE_QUOTE_CHARS}》\\)】]`;
/** 여는 따옴표·낧표 (직선 " ' 는 개·폐 구분이 애매해 제외) */
const OPEN_QUOTE_CLASS = `[‘“「『]`;

/** 「이」 판정용 짧은 창 — 뒤 명사까지만 보면 품사가 정해진다. */
const DETACHED_I_WINDOW = 24;

/**
 * 닫는 따옴표 뒤 띄어 쓴 「이」가 조사인지 가린다. 지시 관형사 「이 시점」은 조사가 아니다.
 * Kiwi 토큰의 품사(J*)로만 조사를 확정한다. 분석이 없거나 애매하면 false(카드 안 만듦).
 * @param {string} text
 * @param {number} start 「이」의 위치
 * @param {(s: string) => { str: string, tag: string, position: number }[] | null} analyzeTokens
 * @returns {boolean}
 */
function isDetachedJosaI(text, start, analyzeTokens) {
  const tokens = analyzeTokens(text.slice(start, start + DETACHED_I_WINDOW));
  if (!tokens) return false;
  const head = tokens.find((t) => t.position === 0);
  return head?.str === '이' && isJosaTag(head.tag);
}

/** 기본 분석기: 인디야 Kiwi (로드되지 않았으면 null). */
function defaultAnalyzeTokens(s) {
  return analyzeLine(s)?.tokens ?? null;
}

/**
 * 닫는 부호 뒤 띄어 쓴 「이」 판정에 쓰는 창만 모은다.
 * @param {string} text
 * @returns {string[]}
 */
export function collectPunctMorphWindows(text) {
  const s = String(text ?? '');
  /** @type {string[]} */
  const out = [];
  const re = new RegExp(
    `(${CLOSE_MARK_CLASS})[ \\t]+(${AFTER_CLOSE_ALT})(?![가-힣])`,
    'g',
  );
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m[2] !== '이') continue;
    const iStart = m.index + m[0].length - m[2].length;
    out.push(s.slice(iStart, iStart + DETACHED_I_WINDOW));
  }
  return out;
}

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string }[]}
 */
export function findPunctSpacingHits(text) {
  return findPunctSpacingHitsWith(text, defaultAnalyzeTokens);
}

/**
 * 분석기를 바꿔 끼울 수 있는 본체 (테스트·주입용).
 * @param {string} text
 * @param {(s: string) => { str: string, tag: string, position: number }[] | null} analyzeTokens
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string }[]}
 */
export function findPunctSpacingHitsWith(text, analyzeTokens) {
  if (!text) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string, kind: string }[]} */
  const hits = [];
  const occupied = [];

  const overlaps = (start, end) =>
    occupied.some(([a, b]) => start < b && end > a);

  const take = (start, end, matchedText, suggestedText, kind) => {
    if (matchedText === suggestedText) return;
    if (overlaps(start, end)) return;
    occupied.push([start, end]);
    hits.push({ index: start, matchedText, suggestedText, kind });
  };

  // 1) 한글 + 종결 + 한글 (같은 줄) → 한 칸
  {
    const re = /(?<=[가-힣])([.?!…])([가-힣])/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      take(
        m.index,
        m.index + m[0].length,
        m[0],
        `${m[1]} ${m[2]}`,
        'stop-space',
      );
    }
  }

  // 2) 한글 + 쉼표 + 한글 → 한 칸
  {
    const re = /(?<=[가-힣]),([가-힣])/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      take(m.index, m.index + m[0].length, m[0], `, ${m[1]}`, 'comma-space');
    }
  }

  // 3a) 닫는 따옴표 + 공백 + (이)라고 → 붙임
  {
    const re = new RegExp(
      `(${CLOSE_QUOTE_CLASS})[ \\t]+(이라고|라고)`,
      'g',
    );
    let m;
    while ((m = re.exec(text)) !== null) {
      take(
        m.index,
        m.index + m[0].length,
        m[0],
        `${m[1]}${m[2]}`,
        'quote-rago',
      );
    }
  }

  // 3b) 닫는 따옴표 + 붙여 쓴 하고|하며|하는 → 한 칸
  {
    const re = new RegExp(`(${CLOSE_QUOTE_CLASS})(하고|하며|하는)`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      take(
        m.index,
        m.index + m[0].length,
        m[0],
        `${m[1]} ${m[2]}`,
        'quote-hago',
      );
    }
  }

  // 3c) 닫는 부호·따옴표 + 공백 + 조사·이다 (뒤 한글 이어짐 제외)
  //     줄 끝 공백 없이 다음 줄로 이어지는 낱말(「’ 만⏎일」 = 만일)도 이어짐으로 본다.
  {
    const re = new RegExp(
      `(${CLOSE_MARK_CLASS})[ \\t]+(${AFTER_CLOSE_ALT})(?![가-힣]|\\r?\\n[가-힣])`,
      'g',
    );
    let m;
    while ((m = re.exec(text)) !== null) {
      // 띄어 쓴 「이」는 조사일 때만 붙임. 지시 관형사(「이 시점」)와 분석 불가는 건너뜀.
      if (m[2] === '이') {
        const iStart = m.index + m[0].length - m[2].length;
        if (!isDetachedJosaI(text, iStart, analyzeTokens)) continue;
      }
      take(m.index, m.index + m[0].length, m[0], `${m[1]}${m[2]}`, 'close-josa');
    }
  }

  // 4) 붙인 가운뎃점 뒤 공백 → 제거
  {
    const re = /(?<![ \t\n])·[ \t]+(?=[가-힣])/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      take(m.index, m.index + m[0].length, m[0], '·', 'middot-space');
    }
  }

  // 5) 소수 + 중복 점 + 단위
  {
    const re = new RegExp(`(\\d+\\.\\d+)\\.(${UNIT_ALT})\\b`, 'gi');
    let m;
    while ((m = re.exec(text)) !== null) {
      take(m.index, m.index + m[0].length, m[0], `${m[1]}${m[2]}`, 'unit-dot');
    }
  }

  // 6) 한글 + 붙여 쓴 여는 따옴표·낧표 → 한 칸
  {
    const re = new RegExp(`(?<=[가-힣])(${OPEN_QUOTE_CLASS})`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      take(
        m.index,
        m.index + m[0].length,
        m[0],
        ` ${m[1]}`,
        'open-quote-space',
      );
    }
  }

  // 7) 쌍점 앞 공백 → 앞말에 붙임 (「미숙아 : 자고」 → 「미숙아: 자고」)
  //    앞이 숫자인 시간·대비(7 : 00, 1 : 3)는 앞뒤를 모두 붙이는 다른 꼴이라 건너뜀.
  {
    const re = /(?<=[^\s\d])[ \t]+:([ \t]*)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const end = m.index + m[0].length;
      const next = text[end];
      const tail = m[1] || (next && !/\s/.test(next) ? ' ' : '');
      take(m.index, end, m[0], `:${tail}`, 'colon-space');
    }
  }

  hits.sort((a, b) => a.index - b.index);
  return hits.map((hit) => withVisibleContext(text, hit));
}

/**
 * 공백만 바뀌어 발견·수정안이 같아 보이면(「· 」→「·」) 앞뒤 한 글자씩 넣어 차이가 보이게 한다.
 * @param {string} text
 * @param {{ index: number, matchedText: string, suggestedText: string, kind: string }} hit
 */
function withVisibleContext(text, hit) {
  if (hit.matchedText.trim() !== hit.suggestedText.trim()) return hit;
  const end = hit.index + hit.matchedText.length;
  const before = hit.index > 0 && !/\s/.test(text[hit.index - 1]) ? text[hit.index - 1] : '';
  const after = end < text.length && !/\s/.test(text[end]) ? text[end] : '';
  return {
    ...hit,
    index: hit.index - before.length,
    matchedText: `${before}${hit.matchedText}${after}`,
    suggestedText: `${before}${hit.suggestedText}${after}`,
  };
}

/**
 * @param {{ pageNum: number, text?: string }[]} pages
 */
export function findPunctSpacingInPages(pages) {
  /** @type {{ pageNum: number, index: number, matchedText: string, suggestedText: string, kind: string }[]} */
  const out = [];
  for (const page of pages ?? []) {
    const text = String(page?.text ?? '');
    if (!text) continue;
    for (const hit of findPunctSpacingHits(text)) {
      out.push({ pageNum: page.pageNum, ...hit });
    }
  }
  return out;
}
