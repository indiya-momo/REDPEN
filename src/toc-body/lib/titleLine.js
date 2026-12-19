/**
 * 제목 줄 떼기 — 목차·본문 검사 전용.
 *
 * 줄 글자는 PDF 글을 범위로 잘라 오지 않고, 그 줄에 실제로 놓인 글자 조각만 이어 붙인다.
 * - 같은 높이라도 가로로 크게 떨어진 조각(펼침면 반대쪽·옆 단)은 다른 줄로 본다.
 * - 찾은 제목이 걸친 줄들(한 줄이든 「Chapter 2」/「경고를 무시하다」/「라틴아메리카의 위기」처럼
 *   여러 줄이든)에 제목 말고 다른 글자가 없으면 「제목 줄」이다.
 *
 * 공용 `getLineContextAtTextIndex`(맞춤법·일관성 검사도 씀)는 건드리지 않는다.
 * 순수 규칙(도메인) — React·화면 상태를 모른다.
 */
import { getTextItemFontSize } from '../../lib/pdfHeadingExtract.js';
import { titleLooseKey } from './titleNotation.js';

/** 같은 줄로 보는 높이 차 — 두 조각 중 작은 글씨 크기의 비율 (큰 워터마크에 딸려 가지 않게) */
const SAME_LINE_Y_RATIO = 0.45;
/** 같은 줄 안에서 이 간격(글씨 크기 배수)보다 멀면 다른 단·다른 쪽 */
const COLUMN_GAP_RATIO = 2.5;
/** 같은 줄 조각 사이 띄어쓰기로 보는 간격 — 글씨 크기 배수 */
const WORD_GAP_RATIO = 0.4;

/** @typedef {{ itemIndexes: number[], text: string, x0: number, x1: number, y: number, fs: number }} VisualLine */

/** @typedef {{ text: string, firstItemIndex: number, itemIndexes: number[], large: boolean, fs: number }} LineChain */

/** @type {WeakMap<object, VisualLine[]>} */
const visualLineCache = new WeakMap();

/** @type {WeakMap<object, LineChain[]>} */
const lineChainCache = new WeakMap();
/** 쪽 → 책 전체 본문 글씨 크기 (rememberBookBodyFont가 넣는다) */
const bookBodyFontByPage = new WeakMap();

/**
 * @param {{ str?: string, width?: number, transform?: number[] }} item
 */
function itemBox(item) {
  const fs = getTextItemFontSize(item);
  const x0 = item.transform?.[4] ?? 0;
  const w = (item.width ?? 0) > 0 ? item.width : fs * (item.str?.length ?? 1) * 0.5;
  return { x0, x1: x0 + w, y: item.transform?.[5] ?? 0, fs };
}

/**
 * 쪽 하나의 눈에 보이는 줄들
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {VisualLine[]}
 */
export function buildVisualLines(page) {
  const hit = visualLineCache.get(page);
  if (hit) return hit;

  const boxes = (page.items ?? [])
    .map((item, index) => ({ index, item, ...itemBox(item) }))
    .filter((b) => b.item.str)
    // 기울어진 글자(워터마크·세로 장식)는 줄에서 뺀다
    .filter((b) => {
      const t = b.item.transform ?? [];
      return Math.abs(t[1] ?? 0) < 0.01 * b.fs && Math.abs(t[2] ?? 0) < 0.01 * b.fs;
    });

  // 1) 높이로 묶기
  boxes.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  /** @type {{ y: number, minFs: number, members: typeof boxes }[]} */
  const bands = [];
  for (const b of boxes) {
    const band = bands.find(
      (row) =>
        Math.abs(row.y - b.y) <= SAME_LINE_Y_RATIO * Math.min(row.minFs, b.fs),
    );
    if (band) {
      band.members.push(b);
      band.minFs = Math.min(band.minFs, b.fs);
    } else {
      bands.push({ y: b.y, minFs: b.fs, members: [b] });
    }
  }

  // 2) 같은 높이 안에서 크게 떨어진 조각은 다른 줄(펼침면 반대쪽·옆 단)
  /** @type {VisualLine[]} */
  const lines = [];
  for (const band of bands) {
    const sorted = [...band.members].sort((a, b) => a.x0 - b.x0);
    /** @type {typeof boxes} */
    let run = [];
    const flush = () => {
      if (run.some((b) => b.item.str.trim())) {
        lines.push({
          itemIndexes: run.map((b) => b.index),
          text: joinRunText(run),
          x0: Math.min(...run.map((b) => b.x0)),
          x1: Math.max(...run.map((b) => b.x1)),
          y: band.y,
          fs: Math.max(...run.map((b) => b.fs)),
        });
      }
      run = [];
    };
    for (const b of sorted) {
      const prev = run[run.length - 1];
      if (prev && b.x0 - prev.x1 > COLUMN_GAP_RATIO * Math.max(prev.fs, b.fs)) {
        flush();
      }
      run.push(b);
    }
    flush();
  }

  visualLineCache.set(page, lines);
  return lines;
}

/**
 * 같은 줄 조각을 잇는다. 조각 사이가 띄어 쓴 만큼 벌어져 있으면 한 칸 넣는다
 * (위첨자 각주 번호가 다른 줄로 빠져 「산책 기록」이 「산책기록」이 되지 않게).
 * @param {{ item: { str: string }, x0: number, x1: number, fs: number }[]} run
 */
function joinRunText(run) {
  let text = '';
  for (let k = 0; k < run.length; k += 1) {
    const b = run[k];
    const prev = run[k - 1];
    if (
      prev &&
      b.x0 - prev.x1 > WORD_GAP_RATIO * Math.max(prev.fs, b.fs) &&
      !/\s$/u.test(text) &&
      !/^\s/u.test(b.item.str)
    ) {
      text += ' ';
    }
    text += b.item.str;
  }
  return text;
}

/**
 * 찾은 글자가 「제목만 있는 줄」인가 — 찾은 글자가 걸친 줄들을 위에서 아래로 이어 붙였을 때
 * 찾은 글자와 같으면(기호·로마 숫자 표기·띄어쓰기 무시) 제목 줄이다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @param {number} index page.text 기준 시작 위치
 * @param {string} matchedText
 */
export function isStandaloneTitleAt(page, index, matchedText, leadMarkers = []) {
  const want = titleLooseKey(matchedText);
  if (!want) return false;
  const end = index + matchedText.length;
  const touchedItems = new Set(
    (page.itemRefs ?? [])
      .filter((r) => r.start < end && r.end > index)
      .map((r) => r.itemIndex),
  );
  if (!touchedItems.size) return false;
  const touched = buildVisualLines(page)
    .filter((l) => l.itemIndexes.some((i) => touchedItems.has(i)))
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
  let lineText = touched.map((l) => l.text).join(' ').trim();
  // 목차에서 찾은 글머리 표시(• → 「2022」)가 본문 제목 줄 맨 앞에 붙어 있으면 뗀다
  for (const marker of leadMarkers) {
    if (lineText.startsWith(marker) && lineText.length > marker.length) {
      lineText = lineText.slice(marker.length);
      break;
    }
  }
  return titleLooseKey(lineText) === want;
}

/** 줄 묶음에서 다음 줄로 보는 높이 차 — 글씨 크기 배수 */
const NEXT_LINE_GAP_RATIO = 2.2;

/**
 * 작게 올린 이름표. 본문보다 작아도 제목 묶음에서 빼지 않는다.
 * @param {string} text
 */
function isSectionKickerLine(text) {
  const compact = String(text ?? '')
    .replace(/\s+/g, '')
    .replace(/\.+$/g, '');
  return /^(?:PART|CHAPTER|CHAPER)$/i.test(compact);
}
/** 본문 글씨보다 이 배수 이상 크면 제목 글씨 */
const TITLE_FONT_RATIO = 1.15;
/** 한 묶음 최대 줄 수 */
const MAX_CHAIN_LINES = 4;

/**
 * 쪽 본문 글씨 크기 — 글자 수가 가장 많은 크기
 * @param {VisualLine[]} lines
 */
function bodyFontOf(lines) {
  /** @type {Map<number, number>} */
  const chars = new Map();
  for (const l of lines) {
    const k = Math.round(l.fs * 2) / 2;
    chars.set(k, (chars.get(k) ?? 0) + l.text.length);
  }
  let best = 0;
  let bestChars = -1;
  for (const [k, n] of chars) {
    if (n > bestChars) {
      best = k;
      bestChars = n;
    }
  }
  return best;
}

/**
 * 책 전체 본문 글씨 크기를 쪽마다 기억해 둔다 — 글자 수가 가장 많은 크기.
 * 장 표제지처럼 글이 적은 쪽은 영문 장식 제목 같은 큰 글씨가 그 쪽 「본문」이 되어 버리므로,
 * 줄 묶음의 「본문보다 큰 글씨」는 쪽 본문과 책 본문 가운데 작은 쪽으로 따진다.
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 */
export function rememberBookBodyFont(pages) {
  /** @type {Map<number, number>} */
  const chars = new Map();
  for (const page of pages ?? []) {
    for (const item of page.items ?? []) {
      const str = String(item?.str ?? '').replace(/\s+/g, '');
      if (!str) continue;
      const fs = getTextItemFontSize(item);
      if (!(fs > 0)) continue;
      const k = Math.round(fs * 2) / 2;
      chars.set(k, (chars.get(k) ?? 0) + str.length);
    }
  }
  let best = 0;
  let bestChars = -1;
  for (const [k, n] of chars) {
    if (n > bestChars) {
      best = k;
      bestChars = n;
    }
  }
  if (!(best > 0)) return;
  for (const page of pages ?? []) bookBodyFontByPage.set(page, best);
}

/**
 * rememberBookBodyFont로 기억해 둔 책 본문 글씨 크기 (없으면 null)
 * @param {import('../../lib/pdfService.js').PageData} page
 */
export function bookBodyFontOf(page) {
  return bookBodyFontByPage.get(page) ?? null;
}

/**
 * 같은 단에서 바로 아래 줄
 * @param {VisualLine[]} lines
 * @param {VisualLine} line
 */
function nextLineInColumn(lines, line) {
  let best = null;
  for (const c of lines) {
    if (c === line || c.y >= line.y) continue;
    if (line.y - c.y > NEXT_LINE_GAP_RATIO * Math.max(line.fs, c.fs)) continue;
    const overlap = Math.min(line.x1, c.x1) - Math.max(line.x0, c.x0);
    const sameStart = Math.abs(line.x0 - c.x0) < 2 * line.fs;
    if (overlap <= 0 && !sameStart) continue;
    if (!best || c.y > best.y) best = c;
  }
  return best;
}

/**
 * 눈에 보이는 줄 묶음 — 같은 단에서 위아래로 이어지는 1~4줄.
 * PDF 글 순서에서 제목 낱말 사이에 본문이 끼어 있어도 제목을 찾을 수 있게 한다.
 * @param {import('../../lib/pdfService.js').PageData} page
 * @returns {{ text: string, firstItemIndex: number, itemIndexes: number[], large: boolean, fs: number }[]}
 */
export function buildLineChains(page) {
  const bookFont = bookBodyFontByPage.get(page) ?? null;
  const cached = lineChainCache.get(page);
  if (cached && cached.bookFont === bookFont) return cached.chains;
  const lines = buildVisualLines(page);
  if (!lines.length) {
    lineChainCache.set(page, { bookFont, chains: [] });
    return [];
  }
  const pageFont = bodyFontOf(lines);
  const bodyFont = bookFont != null ? Math.min(pageFont, bookFont) : pageFont;
  /** @type {LineChain[]} */
  const chains = [];
  for (const start of lines) {
    let cur = start;
    const parts = [start];
    for (;;) {
      const itemIndexes = [];
      const seen = new Set();
      for (const line of parts) {
        for (const idx of line.itemIndexes) {
          if (seen.has(idx)) continue;
          seen.add(idx);
          itemIndexes.push(idx);
        }
      }
      chains.push({
        text: parts.map((l) => l.text.trim()).join(' '),
        firstItemIndex: itemIndexes[0] ?? start.itemIndexes[0],
        itemIndexes,
        fs: Math.max(...parts.map((l) => l.fs)),
        large:
          parts.some((l) => l.fs >= bodyFont * TITLE_FONT_RATIO) &&
          parts.every(
            (l) =>
              l.fs >= bodyFont * TITLE_FONT_RATIO ||
              isSectionKickerLine(l.text),
          ),
      });
      if (parts.length >= MAX_CHAIN_LINES) break;
      const next = nextLineInColumn(lines, cur);
      if (!next) break;
      parts.push(next);
      cur = next;
    }
  }
  lineChainCache.set(page, { bookFont, chains });
  return chains;
}
