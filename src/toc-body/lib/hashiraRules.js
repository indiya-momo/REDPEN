/**
 * 면주 판단 규칙 — 가장자리 줄이 면주인지, 면주 자리가 한결같은지, 기대 장과 맞는지 판단하고 결과를 묶는다.
 * PDF를 직접 읽지 않는다(가장자리 읽기가 넘겨준 글과 자리만 본다).
 */
import { romanToAscii } from './titleNotation.js';
import { tocSectionLabelPrefix } from './tocEntries.js';
import {
  chapterLabelPrefix,
  compactTitleText,
  expectedChapterRange,
  normSpace,
  sameLabel,
} from './chapterRanges.js';

/** @typedef {import('./hashiraCheck.js').HashiraIssue} HashiraIssue */
/** @typedef {import('./hashiraCheck.js').HashiraSlot} HashiraSlot */
/** @typedef {import('./hashiraCheck.js').TocBodyGroup} TocBodyGroup */
/** @typedef {import('./hashiraCheck.js').ChapterRange} ChapterRange */

const PAGE_NUM_ONLY_RE = /^\s*\d{1,4}\s*$/u;

const PAGE_PAIR_ONLY_RE =
  /^\s*\d{1,4}\s*[•·・∙\-–—|/]\s*\d{1,4}\s*$/u;

const TRAILING_PAGE_RE =
  /(?:\s|[•·・∙\-–—|/])*\d{1,4}\s*$/u;

const LEADING_PAGE_RE =
  /^\d{1,4}(?:\s|[•·・∙\-–—|/])+(?=\D)/u;

/**
 * @param {string} a
 * @param {string} b
 */
// 「Ⅰ. 바다」「2. 산책」처럼 앞에 붙은 번호
const LEADING_ENUM_RE = /^\s*([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVX]{1,5}|\d{1,2})\s*[.．]\s+(?=\S)/u;

/**
 * @param {string} text
 * @returns {{ num: string, rest: string } | null}
 */
function splitLeadingEnum(text) {
  const m = String(text ?? '').match(LEADING_ENUM_RE);
  if (!m) return null;
  return { num: romanToAscii(m[1]).toUpperCase(), rest: normSpace(text.slice(m[0].length)) };
}

function sameText(a, b) {
  const na = normSpace(a);
  const nb = normSpace(b);
  if (na === nb) return true;
  // PDF가 면주 띄어를 전부 붙여 뽑은 경우, 이름표와 제목 사이 장식(◆ 등)
  const bare = (x) => x.replace(HASHIRA_ORNAMENT_RE, '').replace(/\s+/g, '');
  return bare(na) === bare(nb);
}

/** 면주에서 이름표와 제목 사이 장식(「제 1 장 ◆ 산책」) — 비교할 때 뺀다 */
const HASHIRA_ORNAMENT_RE = /[◆◇■□●○◎★☆▪▫•∙・|│｜]/gu;

/**
 * @param {string} text
 */
export function isPageNumberOnly(text) {
  const t = normSpace(text);
  return PAGE_NUM_ONLY_RE.test(t) || PAGE_PAIR_ONLY_RE.test(t);
}

/**
 * 면주 끝에 붙은 쪽 숫자만 뗀다
 * @param {string} text
 */
export function stripTrailingHashiraPage(text) {
  const t = normSpace(text);
  if (!t || isPageNumberOnly(t)) return t;
  // 쪽 번호와 면주가 한 줄로 붙어 뽑힌 경우(「41 제 1 장 ◆ 산책」) 앞 숫자도 뗀다
  const stripped = t
    .replace(TRAILING_PAGE_RE, '')
    .replace(LEADING_PAGE_RE, '')
    .trim();
  return stripped || t;
}

/**
 * @param {string} text
 * @param {string | null | undefined} expectedTitle
 */
export function isHashiraCandidate(text, expectedTitle = null) {
  const t = stripTrailingHashiraPage(text);
  if (!t || isPageNumberOnly(t)) return false;
  // 마침표로 끝나는 줄은 본문(「주 손을 아래로 … 자극한다.」) — 면주가 아니다
  if (/[.。]\s*$/u.test(t)) return false;
  if (chapterLabelPrefix(t)) return true;
  if (expectedTitle && sameText(t, expectedTitle)) return true;
  // 이름표 없이 기대 제목의 뒤쪽만 면주에 있는 경우
  if (expectedTitle) {
    const label = tocSectionLabelPrefix(expectedTitle);
    const rest = label
      ? normSpace(expectedTitle.slice(expectedTitle.indexOf(label) + label.length))
      : expectedTitle;
    if (rest && sameText(t, rest)) return true;
  }
  // 짧은·문장 아닌 이름표 없는 가장자리 → 책 제목 후보 (판정에서 통과)
  // 앞 번호의 마침표(「Ⅰ. 바다」)는 문장 부호로 보지 않는다
  const body = splitLeadingEnum(t)?.rest ?? t;
  // 제목 끝의 느낌표·물음표(「핵심 문제는 해결되었습니다!」)는 제목 부호로 본다.
  // 안쪽에 문장 부호가 있거나 마침표로 끝나는 줄(「… 자극한다.」)은 본문으로 본다
  const bodyCore = body.replace(/[!?？！]+$/u, '');
  const compact = t.replace(/\s+/g, '');
  return (
    compact.length >= 2 &&
    compact.length <= 48 &&
    !/[.。?!？]/.test(bodyCore)
  );
}

/**
 * 장 구간에 기대하는 면주 이름 — 목차 제목에서 이름표(「Chapter 1」·「1장」)를 뗀 나머지.
 * 이름표가 없거나 떼고 나면 비면 제목 그대로.
 * @param {{ title: string, label?: string }} range
 */
export function expectedHashiraName(range) {
  const title = normSpace(range?.title);
  const label = normSpace(range?.label);
  if (!label) return title;
  const pos = title.toLowerCase().indexOf(label.toLowerCase());
  if (pos < 0) return title;
  const rest = normSpace(title.slice(pos + label.length)).replace(/^[\s.:：·-]+/, '');
  return rest || title;
}

/**
 * 한 쪽 가장자리 줄 가운데 판단에 쓸 면주 하나를 고른다.
 * 같은 쪽: 기대 제목과 같은 면주 > 이름표 있는 쪽 > 더 긴 글(머리 「바다」보다 면주 전체)
 * @param {string[]} edgeTexts 그 인쇄 쪽 가장자리 줄(쪽 번호 뗀 글), 읽은 차례대로
 * @param {string | null} expected 그 쪽의 기대 장 제목
 * @returns {string | null}
 */
export function pickPageHashira(edgeTexts, expected) {
  /** @type {string | null} */
  let picked = null;
  for (const text of edgeTexts) {
    if (!isHashiraCandidate(text, expected)) continue;
    const prev = picked;
    const textLen = text.replace(/\s+/g, '').length;
    const prevLen = prev ? prev.replace(/\s+/g, '').length : 0;
    const better =
      prev == null ||
      (expected && sameText(text, expected) && !sameText(prev, expected)) ||
      (!chapterLabelPrefix(prev) && !!chapterLabelPrefix(text)) ||
      textLen > prevLen;
    if (better) picked = text;
  }
  return picked;
}

const H_WORD = { left: '왼쪽', center: '가운데', right: '오른쪽', unknown: '' };

/**
 * 「홀수쪽 위 오른쪽」
 * @param {'odd' | 'even' | 'both'} parity
 * @param {'top' | 'bottom'} v
 * @param {HashiraSlot['h']} h
 */
export function describeHashiraSlot(parity, v, h) {
  const side = parity === 'odd' ? '홀수쪽' : parity === 'even' ? '짝수쪽' : '모든 쪽';
  return [side, v === 'top' ? '위' : '아래', H_WORD[h]].filter(Boolean).join(' ');
}

/**
 * @param {string} text
 * @param {ChapterRange[]} ranges
 */
export function matchesAnyRangeTitle(text, ranges) {
  const en = splitLeadingEnum(text);
  return ranges.some((r) => {
    if (r.kind === 'gap' || r.kind === 'dovira') return false;
    if (sameText(text, r.title)) return true;
    const rest = r.label
      ? normSpace(r.title.slice(r.title.indexOf(r.label) + r.label.length))
      : '';
    if (rest && sameText(text, rest)) return true;
    // 책 제목 + 부·장 제목이 한 줄(「바다 이야기 1부 산책」)인 면주
    const c = compactTitleText(text);
    const ct = compactTitleText(r.title);
    if (ct.length >= 4 && c.length > ct.length && c.endsWith(ct)) return true;
    // 「Ⅱ. 산책」 ↔ 「PART Ⅱ 산책」: 번호와 뒤 제목이 모두 같아야 한다
    if (en && rest && sameText(en.rest, rest)) {
      const labelNum = String(r.label ?? '').match(/([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+|[IVX]{1,5}|\d{1,3})\s*$/u);
      return !labelNum || romanToAscii(labelNum[1]).toUpperCase() === en.num.replace(/^0+/, '');
    }
    return false;
  });
}

/**
 * @template T
 * @param {T[]} list
 * @returns {T | null}
 */
function mostCommon(list) {
  /** @type {Map<T, number>} */
  const counts = new Map();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = null;
  let n = 0;
  for (const [v, c] of counts) {
    if (c > n) {
      best = v;
      n = c;
    }
  }
  return best;
}

/**
 * 찾은 면주를 종류별로 모으고(장 이름 / 늘 같은 글), 자리가 다르거나 빠진 쪽을 찾는다.
 * @param {Map<number, { pageNum: number, slots: HashiraSlot[], hasText: boolean, hasFolio?: boolean }>} byPrint
 * @param {ChapterRange[]} ranges
 * @returns {TocBodyGroup[]}
 */
export function surveyHashiraPlacement(byPrint, ranges) {
  const all = [...byPrint.keys()].sort((a, b) => a - b);
  if (!all.length) return [];
  // 쪽 번호를 대부분 읽었으면 쪽 번호 없는 쪽(판권·도비라·전면 그림)은 뺀다
  const withText = all.filter((p) => byPrint.get(p).hasText);
  const withFolio = withText.filter((p) => byPrint.get(p).hasFolio);
  const prints =
    withText.length && withFolio.length >= withText.length * 0.5 ? withFolio : all;

  /** @type {Map<string, { key: string, chapter: boolean, text: string, hits: { print: number, pageNum: number, slot: HashiraSlot }[] }>} */
  const roles = new Map();
  /** @type {Map<string, number>} */
  const textPages = new Map();
  for (const p of prints) {
    const seen = new Set();
    for (const slot of byPrint.get(p).slots) {
      const c = compactTitleText(slot.text);
      if (seen.has(c)) continue;
      seen.add(c);
      textPages.set(c, (textPages.get(c) ?? 0) + 1);
    }
  }
  for (const p of prints) {
    const cell = byPrint.get(p);
    const used = new Set();
    for (const slot of cell.slots) {
      // 이름표 인식은 띄어쓰기가 살아 있는 shown 글 우선 (붙여 뽑힌 「에필로그지금의…」도 이름표로 보이게)
      const word = slot.shown || slot.text;
      // 「3부」처럼 이름표만 있는 줄은 장 시작 쪽 큰 제목이다
      const onlyLabel = chapterLabelPrefix(word);
      if (
        onlyLabel &&
        /[\dⅠ-Ⅻ]|^[IVX]+$|[^A-Z][IVX]+$/u.test(compactTitleText(onlyLabel)) &&
        compactTitleText(onlyLabel) === compactTitleText(word)
      ) {
        continue;
      }
      const chapter =
        !!chapterLabelPrefix(word) || matchesAnyRangeTitle(word, ranges);
      const c = compactTitleText(word);
      if (!chapter && (textPages.get(c) ?? 0) < 3) continue;
      const key = chapter ? 'chapter' : `fixed:${c}`;
      if (used.has(key)) continue;
      used.add(key);
      let role = roles.get(key);
      if (!role) {
        role = { key, chapter, text: slot.text, hits: [] };
        roles.set(key, role);
      }
      role.hits.push({ print: p, pageNum: cell.pageNum, slot });
    }
  }

  /** @param {{ print: number }} h */
  const parityOf = (h) => (h.print % 2 ? 'odd' : 'even');
  /**
   * 홀수쪽·짝수쪽이 둘 다 넉넉하면(각 20% 이상) 쪽마다 자리를 따로 본다
   * (짝수쪽 왼쪽 부 이름 · 홀수쪽 오른쪽 장 이름). 아니면 많은 쪽 하나로 본다.
   * @param {{ print: number, pageNum: number, slot: HashiraSlot }[]} hits
   * @returns {{ parity: 'odd' | 'even', hits: typeof hits, all: typeof hits }[]}
   */
  const splitByParity = (hits) => {
    const odd = hits.filter((h) => parityOf(h) === 'odd');
    const even = hits.filter((h) => parityOf(h) === 'even');
    if (odd.length >= hits.length * 0.2 && even.length >= hits.length * 0.2) {
      return [
        { parity: 'odd', hits: odd, all: odd },
        { parity: 'even', hits: even, all: even },
      ];
    }
    return [{ parity: odd.length >= even.length ? 'odd' : 'even', hits, all: hits }];
  };
  /** @param {{ slot: HashiraSlot }[]} hits */
  const domSlotOf = (hits) => ({
    v: mostCommon(hits.map((h) => h.slot.v)),
    h:
      mostCommon(hits.map((x) => x.slot.h).filter((x) => x !== 'unknown')) ??
      'unknown',
  });
  /** @param {{ print: number, slot: HashiraSlot }[]} hits */
  const slotKeys = (hits) =>
    new Set(
      splitByParity(hits).map((part) => {
        const own = part.hits.filter((h) => parityOf(h) === part.parity);
        const d = domSlotOf(own);
        return `${part.parity}|${d.v}|${d.h}`;
      }),
    );

  // 장 이름과 같은 자리에 늘 같은 글(「부록」)이 오면 그것도 장 이름으로 본다
  const chapterRole = roles.get('chapter');
  if (chapterRole) {
    const keys = slotKeys(chapterRole.hits);
    for (const role of [...roles.values()]) {
      if (role.chapter) continue;
      const own = slotKeys(role.hits);
      if (![...own].every((k) => keys.has(k))) continue;
      const have = new Set(chapterRole.hits.map((h) => h.print));
      for (const h of role.hits) if (!have.has(h.print)) chapterRole.hits.push(h);
      roles.delete(role.key);
    }
    chapterRole.hits.sort((a, b) => a.print - b.print);
  }

  // 장 시작 쪽·도비라·구간 밖은 면주가 빠져도 괜찮다
  const starts = new Set(ranges.filter((r) => r.kind !== 'gap').map((r) => r.start));
  /** @param {number} p */
  const exempt = (p) => {
    if (starts.has(p)) return true;
    const covering = ranges.filter(
      (r) => r.kind !== 'gap' && r.start <= p && (r.end == null || p <= r.end),
    );
    if (!covering.length) return true;
    // 도비라 쪽은 부 구간 안에 겹쳐 있어도 면주가 없거나 직전 장 이름이 남아도 괜찮다
    return covering.some((r) => r.kind === 'dovira');
  };

  /** @type {TocBodyGroup[]} */
  const groups = [];
  for (const role of roles.values()) {
    const parts = splitByParity(role.hits);
    for (const part of parts) {
      const hits = part.hits;
      const domParity = part.parity;
      const own = hits.filter((h) => parityOf(h) === domParity);
      const { v: domV, h: domH } = domSlotOf(own);
      const first = hits[0].print;
      const last = hits.at(-1).print;
      const keySuffix = parts.length > 1 ? `:${domParity}` : '';

      // 늘 같은 글인데 띄엄띄엄(그 쪽들의 절반 미만)이면 면주가 아니라 본문 되풀이로 본다
      if (!role.chapter) {
        const slotsInSpan = prints.filter(
          (p) =>
            p >= first &&
            p <= last &&
            (p % 2 ? 'odd' : 'even') === domParity &&
            !exempt(p),
        ).length;
        if (own.length < Math.max(3, slotsInSpan * 0.5)) continue;
      }

      const slotDesc = describeHashiraSlot(domParity, domV, domH);
      const label = role.chapter ? '장 이름' : role.text;
      const names = role.chapter
        ? [...new Set(hits.map((h) => normSpace(h.slot.shown ?? h.slot.text)))]
        : [];
      const instOf = (h, text) => ({
        pageNum: h.pageNum,
        matchedText: text,
        startIndex: 0,
        endIndex: 0,
        // 펼침면은 한 파일 쪽에 두 쪽 — 쪽마다 따로 숨기고 고를 수 있게
        index: h.print,
        printPage: h.print,
      });
      groups.push({
        find: `toc-hashira:listed:${role.key}${keySuffix}`,
        label,
        patternKind: 'toc-body',
        tocStatus: 'match',
        tocLineIndex: -1,
        tocHashira: true,
        hashiraIssue: 'listed',
        hashiraSlot: slotDesc,
        hashiraParity: domParity,
        hashiraSpan: { first, last, count: hits.length },
        hashiraNames: names,
        tocListedPage: first,
        instances: hits.map((h) => instOf(h, normSpace(h.slot.text))),
      });

      const off = hits.filter((h) => {
        // 장 시작 쪽의 큰 제목은 면주가 아니다
        if (starts.has(h.print)) return false;
        if (parityOf(h) !== domParity) return true;
        if (h.slot.v !== domV) return true;
        return h.slot.h !== 'unknown' && domH !== 'unknown' && h.slot.h !== domH;
      });
      if (off.length) {
        // 장 이름 묶음은 기대 장 구간으로 나눠, 어느 장의 면주가 잘못 놓였는지 그 장 이름으로 보여 준다
        /** @type {Map<string, { range: ChapterRange | null, hits: typeof off }>} */
        const byChapter = new Map();
        for (const h of off) {
          const range = role.chapter ? expectedChapterRange(ranges, h.print) : null;
          const key = range ? `${range.start}:${range.title}` : '';
          if (!byChapter.has(key)) byChapter.set(key, { range, hits: [] });
          byChapter.get(key).hits.push(h);
        }
        for (const chunk of byChapter.values()) {
          groups.push({
            find: `toc-hashira:position:${role.key}${keySuffix}${chunk.range ? `:${chunk.range.start}` : ''}`,
            label: chunk.range ? expectedHashiraName(chunk.range) : label,
            patternKind: 'toc-body',
            tocStatus: 'mismatch',
            tocLineIndex: -1,
            tocHashira: true,
            hashiraIssue: 'position',
            hashiraSlot: slotDesc,
            tocListedPage: chunk.hits[0].print,
            instances: chunk.hits.map((h) =>
              instOf(
                h,
                `${normSpace(h.slot.text)} · ${describeHashiraSlot(
                  parityOf(h),
                  h.slot.v,
                  h.slot.h,
                )}`,
              ),
            ),
          });
        }
      }

      const have = new Set(hits.map((h) => h.print));
      const lacking = prints.filter(
        (p) =>
          p > first &&
          p < last &&
          (p % 2 ? 'odd' : 'even') === domParity &&
          !have.has(p) &&
          byPrint.get(p).hasText &&
          !exempt(p),
      );
      if (lacking.length) {
        // 목차에는 있는데 면주에서 빠진 장의 이름을 묶음 제목으로 쓴다
        /** @type {Map<string, { range: ChapterRange | null, pages: number[] }>} */
        const byChapter = new Map();
        for (const p of lacking) {
          const range = role.chapter ? expectedChapterRange(ranges, p) : null;
          const key = range ? `${range.start}:${range.title}` : '';
          if (!byChapter.has(key)) byChapter.set(key, { range, pages: [] });
          byChapter.get(key).pages.push(p);
        }
        for (const chunk of byChapter.values()) {
          groups.push({
            find: `toc-hashira:missing-page:${role.key}${keySuffix}${chunk.range ? `:${chunk.range.start}` : ''}`,
            label: chunk.range ? expectedHashiraName(chunk.range) : label,
            patternKind: 'toc-body',
            tocStatus: 'missing',
            tocLineIndex: -1,
            tocHashira: true,
            hashiraIssue: 'missing-page',
            hashiraSlot: slotDesc,
            tocListedPage: chunk.pages[0],
            instances: chunk.pages.map((p) => ({
              pageNum: byPrint.get(p).pageNum,
              matchedText: '',
              startIndex: 0,
              endIndex: 0,
              index: p,
              printPage: p,
            })),
          });
        }
      }
    }
  }
  return groups;
}

/**
 * @param {string} hashira
 * @param {{ title: string, label: string }} expected
 * @returns {HashiraIssue | null} null = 통과 (면주 글이 없으면 판단하지 않는다)
 */
export function judgeHashira(hashira, expected) {
  if (hashira == null || !normSpace(hashira)) return null;
  const found = normSpace(hashira);
  const foundLabel = chapterLabelPrefix(found);
  if (foundLabel && !sameLabel(foundLabel, expected.label)) {
    return 'chapter';
  }
  if (sameText(found, expected.title)) return null;
  const rest = normSpace(
    expected.title.slice(
      expected.title.toLowerCase().indexOf(expected.label.toLowerCase()) >= 0
        ? expected.title.indexOf(expected.label) + expected.label.length
        : 0,
    ),
  );
  if (rest && sameText(found, rest)) return null;
  // 하시라에서 이름표를 떼고 남은 제목(「1장. E.A.S.Y…」 → 「E.A.S.Y…」)
  const labelEsc = foundLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const foundRest = normSpace(
    found
      .replace(new RegExp(`^${labelEsc}\\.?\\s*`, 'u'), '')
      .replace(/^[\s.:：·\-—]+/u, ''),
  );
  // 주제목만 찍고 목차 제목의 부제를 뺀 하시라면 통과 (예: 목차 「1장 E.A.S.Y.가 … 규칙적인 일과에 적응하기」 ↔ 하시라 「1장. E.A.S.Y.가 …」)
  if (foundRest && rest) {
    const rWords = normSpace(rest).split(' ');
    const fWords = normSpace(foundRest).split(' ');
    if (fWords.length <= rWords.length && fWords.every((w, i) => w === rWords[i])) {
      return null;
    }
  }
  if (foundRest && sameText(foundRest, rest)) return null;
  // 이름표 없음 → 책 제목 등으로 보고 통과
  if (!foundLabel) return null;
  // 이름표는 맞는데 뒤가 다름
  return 'text';
}

/**
 * @param {{
 *   printPage: number,
 *   pageNum: number,
 *   issue: HashiraIssue,
 *   expected: { title: string, tocPage: number, label: string },
 *   found: string | null,
 *   foundShown?: string | null,
 * }[]} findings
 * @returns {TocBodyGroup[]}
 */
export function groupHashiraFindings(findings) {
  /** @type {Map<string, TocBodyGroup>} */
  const map = new Map();
  for (const f of findings) {
    const key = `${f.issue}|${f.expected.title}`;
    const shown = f.foundShown ?? f.found;
    let group = map.get(key);
    if (!group) {
      group = {
        find: `toc-hashira:${f.issue}:${f.expected.title}`,
        label: shown || f.expected.title,
        patternKind: 'toc-body',
        tocStatus: 'mismatch',
        tocLineIndex: -1,
        tocHashira: true,
        hashiraIssue: f.issue,
        tocListedPage: f.printPage,
        tocAdviceDetail: { toc: f.expected.title, body: shown ?? '' },
        instances: [],
      };
      map.set(key, group);
    }
    group.instances.push({
      pageNum: f.pageNum,
      matchedText: shown ?? '',
      startIndex: 0,
      endIndex: 0,
      index: f.printPage,
      printPage: f.printPage,
    });
    // 묶음 표시 쪽수는 첫 문제 쪽
    if (
      group.tocListedPage == null ||
      f.printPage < /** @type {number} */ (group.tocListedPage)
    ) {
      group.tocListedPage = f.printPage;
    }
  }
  return [...map.values()].sort(
    (a, b) => (a.tocListedPage ?? 0) - (b.tocListedPage ?? 0),
  );
}
