/**
 * 목차·본문 일치 확인 — 목차 항목마다 본문에서 제목을 찾아 일치·누락·불일치·수정 권고로 나눈다.
 * 이 파일은 검사 진행만 맡고, 일은 아래 파일에 나뉘어 있다(여기서 함께 내보낸다).
 * - titleCompare.js: 제목 글자 비교(정규화·비슷한 정도)
 * - tocEntries.js: 목차 글 → 목차 항목
 * - tocSource.js: 목차 쪽 읽기, 검사할 쪽 고르기(설정값)
 * - titleSearch.js: 본문에서 제목 찾기
 * - titleJudge.js: 찾은 제목과 목차 비교·권고 나누기
 */
import { extractPdfHeadingLines } from '../../lib/pdfHeadingExtract.js';
import { locateTocTitle } from './locateTocTitle.js';
import { pageLeaves } from './spreadLeaves.js';
import { bookBodyFontOf, rememberBookBodyFont } from './titleLine.js';
import {
  isRunningHeadTextAtHome,
  readHashiraEdgesByPrintPage,
} from './hashiraEdges.js';
import { learnHashiraHome } from './hashiraCheck.js';
import {
  bookBodyFontSize,
  buildChapterRanges,
  chapterLabelPrefix,
  chapterSectionKind,
  findPartLabelHeadingPages,
  trimRangesBeforeToc,
} from './chapterRanges.js';
import { prepareTocBodyContext } from './tocBodyContext.js';
import {
  formatPrintStamp,
  getPrintStamp,
  printPageAtX,
  stampCoversPrint,
} from './printPageIndex.js';
import {
  findNotationOutliers,
  stripBodyFootnoteMarks,
  titleLooseKey,
} from './titleNotation.js';
import {
  normalizeCompareText,
  TOC_MISMATCH_SIMILARITY_THRESHOLD,
  tocTitleSimilarity,
} from './titleCompare.js';
import { classifyTocTitle, findCaseDifference } from './titleJudge.js';
import {
  TOC_NEAR_TITLE_SIMILARITY,
  buildTitleSearchRegex,
  diffTocWithPdfOutline,
  findBodyTitleExtension,
  findFirstValidTitleOnPages,
  findSimilarTitleInstance,
  matchedTextIsWholeLine,
  pickTocInstance,
  resolveTocTitleStatus,
  tocCompactKey,
} from './titleSearch.js';
import {
  isTocBoardLabelTitle,
  isTocSectionLabelHeadFragment,
  isTocSectionLabelTitle,
  wrapSpacingFit,
  wrapTitleCandidates,
} from './tocEntries.js';

/** @typedef {import('../../lib/pdfHeadingExtract.js').PdfHeadingLine} PdfHeadingLine */
/** @typedef {'match' | 'missing' | 'mismatch' | 'outline-extra'} TocBodyStatus */
/** @typedef {import('../../lib/ruleEngine.js').GroupedResult & {
 *   patternKind: 'toc-body',
 *   tocStatus: TocBodyStatus,
 *   tocLineIndex: number,
 *   outlineHint?: PdfHeadingLine | null,
 *   tocMismatchReason?: 'body-mention-only' | 'page-differs' | 'notation-inconsistent',
 *   tocNotationLabel?: string,
 *   tocAdvice?: 'case' | 'prefix' | 'suffix' | 'extra',
 *   tocAdviceDetail?: { toc: string, body: string },
 *   tocListedPage?: number | null,
 *   tocFoundPrintLabel?: string,
 * }} TocBodyGroup */
/** @typedef {{ title: string, tocPage: number | null, titleAlts?: string[], tocLeadMarker?: string, tocListItem?: boolean }} TocBodyEntry
 *  titleAlts — 줄바꿈을 이을 때 띄어 쓴 후보 (본문과 맞는 쪽을 고른다) */

export { stripBodyFootnoteMarks };

export * from './tocEntries.js';
export * from './tocSource.js';
export * from './titleSearch.js';
export * from './titleJudge.js';
export * from './titleCompare.js';

const TOC_STATUS_ORDER = /** @type {const} */ ({
  match: 0,
  missing: 1,
  mismatch: 2,
  'outline-extra': 3,
});

export const TOC_STATUS_LABELS = {
  match: '일치',
  missing: '누락',
  mismatch: '불일치 예상',
  'outline-extra': 'PDF 제목만',
};

/**
 * 결과 카드에 붙일 쪽수 — 목차에 적힌 숫자만. 파일 쪽·쪽 맞추기 값으로 바꾸지 않는다.
 * @param {TocBodyGroup} group
 */
export function tocResultPageNumber(group) {
  if (group?.tocListedPage != null) return Math.floor(group.tocListedPage);
  return null;
}

/**
 * 결과 알약에 쓸 인쇄 쪽. 펼침면 6-7에서 목차 7이면 7. 파일 쪽이 아니다.
 * @param {TocBodyGroup} group
 * @returns {string | null}
 */
export function tocResultDisplayPage(group) {
  if (group?.tocMismatchReason === 'page-differs' && group.tocFoundPrintLabel) {
    const found = String(group.tocFoundPrintLabel).trim();
    return found || null;
  }
  const listed = tocResultPageNumber(group);
  return listed != null ? String(listed) : null;
}

function instanceItemX(page, inst) {
  const ref = page?.itemRefs?.find((r) => r.start <= inst.index && inst.index < r.end);
  const x = page?.items?.[ref?.itemIndex]?.transform?.[4];
  return Number.isFinite(x) ? x : null;
}

function pageMidX(page) {
  const xs = (page?.items ?? [])
    .map((it) => it.transform?.[4])
    .filter((n) => Number.isFinite(n));
  if (xs.length < 2) return null;
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * 제목이 있는 그 장 아래 인쇄 쪽(동그라미 친 숫자).
 * 한 장이 펼침면(6-7)이면 제목 가로 위치로 왼쪽·오른쪽을 고른다. 모르면 null.
 * @param {import('./printPageIndex.js').PrintPageStamp} stamp
 * @param {import('../../lib/pdfService.js').PageData | undefined} page
 * @param {import('../../lib/ruleEngine.js').MatchInstance} inst
 * @returns {number | null}
 */
export function printedLeafOfTitle(stamp, page, inst) {
  if (stamp.printStart === stamp.printEnd) return stamp.printStart;
  const x = instanceItemX(page, inst);
  if (x == null) return null;
  const split = stamp.splitX ?? pageMidX(page);
  if (split == null) return null;
  return printPageAtX({ ...stamp, splitX: split }, x);
}

/**
 * @param {import('../../lib/pdfService.js').PageData[]} pages
 * @param {string} tocBodyText
 * @param {number | null | undefined} [bodyStartPage] 본문 시작 인쇄 쪽
 * @param {unknown} [excludePdfTocPages] 목차판 인쇄 쪽(검색 제외)
 * @param {(pageNum: number) => string} [filePageToPrintLabel]
 *   파일 쪽 → 인쇄 쪽 글자(`"24-25"`). 없으면 파일 쪽 = 인쇄 쪽.
 * @param {{ sheetRanges?: import('./editorialSheet.js').EditorialRange[], joinAcrossLines?: boolean, context?: import('./tocBodyContext.js').TocBodyContext }} [options]
 *   context: 원고 준비를 이미 했으면 그대로 쓴다
 * @returns {TocBodyGroup[]}
 */
export function runTocBodyCheck(
  pages,
  tocBodyText,
  bodyStartPage = null,
  excludePdfTocPages = undefined,
  filePageToPrintLabel = undefined,
  options = {},
) {
  const tocCompactText = tocCompactKey(tocBodyText);
  const context =
    options.context ??
    prepareTocBodyContext(
      pages,
      tocBodyText,
      bodyStartPage,
      excludePdfTocPages,
      filePageToPrintLabel,
      options,
    );
  const entries = context.entries.filter((e) => !isTocBoardLabelTitle(e.title));
  if (!entries.length) return [];

  const { index } = context;
  const searchPages = context.searchPagesFrom(entries);
  const tocPageNums = new Set(context.tocSourcePages.map((p) => p.pageNum));
  const allBodyPages = context.bookPages.filter((p) => !tocPageNums.has(p.pageNum));

  // 줄 묶음의 「본문보다 큰 글씨」를 책 전체 본문으로도 따지게 한다 (장 표제지 대비)
  rememberBookBodyFont(searchPages);
  const bodyFontForPartHeading = bookBodyFontSize(searchPages);
  const headingLines = extractPdfHeadingLines(searchPages);
  /** 목차에서 지운 글머리 표시 — 본문 제목 줄 앞에 붙어 있어도 제목 줄로 본다 */
  const leadMarkers = [...new Set(entries.map((e) => e.tocLeadMarker).filter((m) => m != null))];
  const { hints } = diffTocWithPdfOutline(entries, headingLines);

  /**
   * 편집배열표(표)가 있으면 제목은 그 항목의 구간 안에서만 찾는다 (표가 기준).
   * 표에 없는 항목(이름표 없는 소제목 등)은 지금처럼 책 전체에서 찾는다.
   */
  const sheetRanges = Array.isArray(options?.sheetRanges)
    ? options.sheetRanges
    : [];
  /**
   * 이 책의 면주 홈 자리 — 면주 검사(runHashiraCheck)와 같은 기준·같은 구간으로 배운다.
   * 자리를 못 배우면(null) 예전 기준(작은 글씨 + 본문 바깥)만으로 면주를 가른다.
   */
  const hashiraHome = (() => {
    const ranges = sheetRanges.length
      ? sheetRanges
      : trimRangesBeforeToc(
          buildChapterRanges(context.entries, searchPages, index),
          context.tocSourcePages,
          index,
        );
    if (!ranges.length) return null;
    /** @type {Map<number, import('./hashiraCheck.js').HashiraPageEdges>} */
    const byPrint = new Map();
    for (const page of searchPages) {
      const stamp = getPrintStamp(index, page.pageNum);
      for (const [p, cell] of readHashiraEdgesByPrintPage(page, stamp)) {
        if (!byPrint.has(p)) byPrint.set(p, cell);
      }
    }
    return learnHashiraHome(byPrint, ranges);
  })();
  const normRangeTitle = (t) =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  const windowPagesFor = (entryTitle) => {
    if (!sheetRanges.length) return searchPages;
    const matched = sheetRanges.filter(
      (r) => normRangeTitle(r.title) === normRangeTitle(entryTitle),
    );
    if (!matched.length) return searchPages;
    return searchPages.filter((p) => {
      const stamp = getPrintStamp(index, p.pageNum);
      return matched.some(
        (r) =>
          stamp.printEnd >= r.start &&
          (r.end == null || stamp.printStart <= r.end),
      );
    });
  };

  /**
   * 쪽수 없는 꼭지의 검색 범위 — 앞 이름표(장 등) 쪽 ~ 다음 이름표 쪽 직전.
   * 책 전체에서 찾아 앞쪽 본문의 같은 말을 잘못 집지 않게 한다.
   * @param {number} idx
   */
  const pagelessWindowPages = (idx) => {
    let lo = null;
    let hi = null;
    for (let j = idx - 1; j >= 0; j -= 1) {
      const p = entries[j].tocPage;
      if (p != null && Number.isFinite(p)) {
        lo = Math.floor(p);
        break;
      }
    }
    for (let j = idx + 1; j < entries.length; j += 1) {
      const p = entries[j].tocPage;
      if (p != null && Number.isFinite(p)) {
        hi = Math.floor(p);
        break;
      }
    }
    if (lo == null && hi == null) return null;
    const pages = searchPages.filter((pg) => {
      const st = getPrintStamp(index, pg.pageNum);
      return (lo == null || st.printEnd >= lo) && (hi == null || st.printStart <= hi);
    });
    return pages.length ? pages : null;
  };

  /** @type {TocBodyGroup[]} */
  const groups = [];

  /**
   * 제목 후보 하나를 찾아 판정
   * @param {string} title
   * @param {number | null} tocPage
   * @param {import('../../lib/pdfService.js').PageData[]} windowPages
   */
  const evaluate = (title, tocPage, windowPages) => {
    const re = buildTitleSearchRegex(title);
    if (!re) return null;
    // 면주 홈 자리(홀/짝 × 위·아래 × 좌·우)에 놓인 작은 글씨는 제목 후보에서 뺀다
    /** @param {import('../../lib/pdfService.js').PageData} page @param {import('../../lib/ruleEngine.js').MatchInstance[]} hits */
    const notRunningHead = (page, hits) =>
      hits.filter(
        (inst) =>
          !isRunningHeadTextAtHome(
            page,
            inst,
            bookBodyFontOf(page),
            hashiraHome,
            getPrintStamp(index, page.pageNum),
          ),
      );
    const { found, onTitleLine } = locateTocTitle(
      windowPages,
      index,
      tocPage,
      // 글자까지 같은 제목 줄(글 순서 → 눈에 보이는 줄) → 제목 줄(같은 순서) → 본문 언급
      [
        (page) => notRunningHead(page, findFirstValidTitleOnPages([page], re, title, headingLines, 'exact-title-line', 'text', leadMarkers)),
        (page) => notRunningHead(page, findFirstValidTitleOnPages([page], re, title, headingLines, 'exact-title-line', 'visual', leadMarkers)),
        (page) => notRunningHead(page, findFirstValidTitleOnPages([page], re, title, headingLines, 'title-line', 'text', leadMarkers)),
        (page) => notRunningHead(page, findFirstValidTitleOnPages([page], re, title, headingLines, 'title-line', 'visual', leadMarkers)),
        (page) => notRunningHead(page, findFirstValidTitleOnPages([page], re, title, headingLines, undefined, 'both', leadMarkers)),
      ],
    );
    const rawStatus = classifyTocTitle(title, found);
    const resolved = resolveTocTitleStatus(title, rawStatus, found, windowPages, leadMarkers);
    /** @type {TocBodyStatus} */
    let status = resolved.status;
    /** @type {TocBodyGroup['tocMismatchReason']} */
    let tocMismatchReason = resolved.tocMismatchReason;
    // 후보 고르기는 제목 글자만으로 (쪽수는 아래에서 따로 따진다)
    const score =
      status === 'match' ? 3 : status === 'mismatch' && !tocMismatchReason ? 2
        : status === 'mismatch' ? 1 : 0;
    /** @type {string | undefined} */
    let tocFoundPrintLabel;
    if ((status === 'match' || (status === 'mismatch' && !tocMismatchReason)) && tocPage != null) {
      const listed = Math.floor(tocPage);
      const inst = found[0];
      const stamp = getPrintStamp(index, inst.pageNum);
      const page = pages.find((p) => p.pageNum === inst.pageNum);
      const leaf = printedLeafOfTitle(stamp, page, inst);
      // 목차 숫자 = 그 장 아래 인쇄 쪽. 펼침면 한 장에서 좌우를 모르면 범위에 있으면 일치.
      if (leaf != null ? leaf !== listed : !stampCoversPrint(stamp, listed)) {
        status = 'mismatch';
        tocMismatchReason = 'page-differs';
        tocFoundPrintLabel = leaf != null ? String(leaf) : formatPrintStamp(stamp);
      }
    }
    return { title, found, status, tocMismatchReason, tocFoundPrintLabel, score, onTitleLine };
  };

  /**
   * 제목 일부(이름표 — 「1부」·「1장」·「PART 1」…)라도 본문에 글자로 있으면 불일치(이표기)로 남긴다.
   * 부제가 그림이라 제목 전체가 없어도, 누락은 아예 아무것도 없을 때만이다.
   * 이름표가 큰 글씨로 놓인 도비라 쪽을 먼저 찾고, 없으면 크기와 상관없이 이름표 글자가 있는 쪽을 찾는다.
   * @param {string} title
   * @param {import('../../lib/pdfService.js').PageData[]} pagesToSearch
   */
  const partHeadingAsMismatch = (title, pagesToSearch) => {
    const label = chapterLabelPrefix(title);
    if (!label) return null;
    const re = buildTitleSearchRegex(label);
    if (!re) return null;
    /**
     * 검색 범위: 표 구간으로 좁힌 경우에는 그 안에서만(표가 기준).
     * 구간 제한이 없을 때만 목차 쪽을 뺀 책 전체까지 넓힌다.
     */
    const searchLists =
      pagesToSearch === searchPages && allBodyPages !== searchPages
        ? [pagesToSearch, allBodyPages]
        : [pagesToSearch];
    // 1) 도비라 쪽에 이름표가 큰 글씨로 제목처럼 놓여 있으면 그 쪽
    let page = null;
    let insts = [];
    for (const list of searchLists) {
      const hits = findPartLabelHeadingPages(
        { label, title },
        list,
        index,
        bodyFontForPartHeading,
      );
      const hitPage = hits.length
        ? list.find((pg) => pg.pageNum === hits[0].pageNum) ?? null
        : null;
      if (!hitPage) continue;
      page = hitPage;
      insts = findFirstValidTitleOnPages([hitPage], re, label, [], undefined, 'both', leadMarkers);
      break;
    }
    if (!page) {
      // 2) 크기와 상관없이 제목 일부(이름표 글자)라도 본문에 있으면 불일치(이표기) — 누락은 아예 없을 때만
      for (const list of searchLists) {
        for (const pg of list) {
          const got = findFirstValidTitleOnPages([pg], re, label, [], undefined, 'both', leadMarkers);
          if (got.length) {
            page = pg;
            insts = got;
            break;
          }
        }
        if (page) break;
      }
    }
    if (!page) return null;
    const found = insts.length
      ? insts.slice(0, 1)
      : [
          {
            find: label,
            replace: label,
            matchedText: label,
            suggestedText: label,
            pageNum: page.pageNum,
            index: 0,
          },
        ];
    return { title, found, status: 'mismatch', score: 1, onTitleLine: true };
  };

  entries.forEach(({ title: tocTitle, tocPage, titleAlts = [] }, tocLineIndex) => {
    // 편집배열표가 있으면 이 항목의 구간 안에서만 찾는다 (표가 기준)
    let windowPages = windowPagesFor(tocTitle);
    if (tocPage == null && windowPages === searchPages) {
      windowPages = pagelessWindowPages(tocLineIndex) ?? windowPages;
    }
    // 줄바꿈을 이은 항목은 붙여서 본문과 맞으면 붙임, 아니면 띄움
    const candidates = wrapTitleCandidates(tocTitle, titleAlts);
    let best = null;
    for (const candidate of candidates) {
      const r = evaluate(candidate, tocPage, windowPages);
      if (!r) continue;
      if (!best || r.score > best.score) {
        best = r;
        continue;
      }
      if (r.score < best.score) continue;
      const rFit = wrapSpacingFit(r.title, r.found?.[0]?.matchedText ?? '');
      const bFit = wrapSpacingFit(best.title, best.found?.[0]?.matchedText ?? '');
      if (rFit > bFit) best = r;
    }
    if (
      (!best || best.status === 'missing') &&
      /^PART\b/i.test(tocTitle) &&
      windowPages !== searchPages
    ) {
      for (const candidate of candidates) {
        const r = evaluate(candidate, tocPage, searchPages);
        if (!r || r.status === 'missing') continue;
        if (!best || r.score > best.score) best = r;
      }
    }
    if (!best) {
      best = {
        title: tocTitle,
        found: [],
        status: 'missing',
        score: 0,
        onTitleLine: false,
      };
    }
    // 통째로 못 찾으면 맨 앞 낱말(「대담」 같은 머리말)을 떼고 다시 — 찾으면 일치 + 수정 권고
    /** @type {string | null} */
    let droppedPrefix = null;
    if (best.status === 'missing') {
      for (const candidate of candidates) {
        const words = candidate.trim().split(/\s+/);
        if (words.length < 2) continue;
        if (isTocSectionLabelHeadFragment(words[0], candidate)) continue;
        const r = evaluate(words.slice(1).join(' '), tocPage, windowPages);
        if (r && (r.status === 'match' || r.tocMismatchReason === 'page-differs')) {
          best = { ...r, title: candidate };
          droppedPrefix = words[0];
          break;
        }
      }
    }
    const words = (best.title ?? tocTitle).trim().split(/\s+/);
    // 그래도 못 찾으면 「제목 + 덧붙은 말」(예: 글 제목 + 유물 이름)로 나눠 본다.
    // 제목은 제목 줄로 찾고, 덧붙은 말은 같은 쪽 어디에 있으면 일치 / 없으면 일치 + 수정 권고
    /** @type {string | null} */
    let missingSuffix = null;
    if (best.status === 'missing' && !droppedPrefix && words.length >= 2) {
      for (let k = words.length - 1; k >= 1; k--) {
        const head = words.slice(0, k).join(' ');
        const tail = words.slice(k).join(' ');
        if (titleLooseKey(head).length < 2) continue;
        if (isTocSectionLabelHeadFragment(head, tocTitle)) continue;
        const r = evaluate(head, tocPage, windowPages);
        if (!r?.found.length) continue;
        const headPage = windowPages.find((pg) => pg.pageNum === r.found[0].pageNum);
        // 글자 위치 정보가 있는 쪽이면 제목 줄이어야 한다
        if (!r.onTitleLine && headPage?.itemRefs?.length) continue;
        // 글만 있는 쪽 — 앞 낱말만 같은 줄이면 덧붙임이 아니라 제목 불일치
        if (!headPage?.itemRefs?.length && !matchedTextIsWholeLine(headPage, r.found[0])) {
          continue;
        }
        if (r.status !== 'match' && r.tocMismatchReason !== 'page-differs') continue;
        const tailRe = buildTitleSearchRegex(tail);
        const page = windowPages.find((pg) => pg.pageNum === r.found[0]?.pageNum);
        const tailFound =
          tailRe && page
            ? findFirstValidTitleOnPages([page], tailRe, tail, headingLines, undefined, 'both', leadMarkers)
            : [];
        // 덧붙은 말이 그 쪽에 없으면, 앞 낱말만 같은 제목을 잡기 전에
        // 다른 쪽의 거의 같은 제목(90% 이상)을 찾아 불일치로 둔다
        // (예: 목차 「6가지 원인 중에 무엇이 먼저인가?」 ↔ 본문 「6가지 원인 중 무엇이 먼저인가?」)
        if (!tailFound.length) {
          let nearFull = null;
          let nearFullSim = TOC_MISMATCH_SIMILARITY_THRESHOLD;
          let nearFullTitle = tocTitle;
          for (const cand of candidates) {
            for (const pg of windowPages) {
              if (pg.pageNum === r.found[0].pageNum) continue;
              const inst = findSimilarTitleInstance(pg, cand, headingLines);
              if (!inst) continue;
              if (
                isRunningHeadTextAtHome(
                  pg,
                  inst,
                  bookBodyFontOf(pg),
                  hashiraHome,
                  getPrintStamp(index, pg.pageNum),
                )
              ) {
                continue;
              }
              if (
                isTocSectionLabelTitle(inst.matchedText) &&
                !isTocSectionLabelTitle(cand)
              ) {
                continue;
              }
              if (isTocSectionLabelHeadFragment(inst.matchedText, cand)) continue;
              const sim = tocTitleSimilarity(cand, inst.matchedText);
              if (sim >= nearFullSim && (!nearFull || sim > nearFullSim)) {
                nearFull = inst;
                nearFullSim = sim;
                nearFullTitle = cand;
              }
            }
          }
          if (nearFull) {
            best = {
              title: nearFullTitle,
              found: [nearFull],
              status: 'mismatch',
              score: 1,
              onTitleLine: true,
            };
            break;
          }
        }
        best = { ...r, title: tocTitle };
        if (!tailFound.length) missingSuffix = tail;
        break;
      }
    }
    // 정확·제목 줄·본문 언급이 없을 때만: 글자가 60% 이상 같으면 불일치 예상
    if (best.status === 'missing') {
      let near = /** @type {import('../../lib/ruleEngine.js').MatchInstance | null} */ (null);
      let nearSim = TOC_NEAR_TITLE_SIMILARITY;
      let nearTitle = best.title;
      for (const candidate of candidates) {
        for (const page of windowPages) {
          const inst = findSimilarTitleInstance(page, candidate, headingLines);
          if (
            !inst ||
            isRunningHeadTextAtHome(
              page,
              inst,
              bookBodyFontOf(page),
              hashiraHome,
              getPrintStamp(index, page.pageNum),
            )
          ) {
            continue;
          }
          if (
            isTocSectionLabelTitle(inst.matchedText) &&
            !isTocSectionLabelTitle(candidate)
          ) {
            continue;
          }
          if (isTocSectionLabelHeadFragment(inst.matchedText, candidate)) {
            continue;
          }
          const sim = tocTitleSimilarity(candidate, inst.matchedText);
          if (sim >= nearSim) {
            nearSim = sim;
            near = inst;
            nearTitle = candidate;
          }
        }
      }
      if (near) {
        /** @type {TocBodyGroup['tocMismatchReason']} */
        let tocMismatchReason;
        /** @type {string | undefined} */
        let tocFoundPrintLabel;
        if (tocPage != null) {
          const listed = Math.floor(tocPage);
          const stamp = getPrintStamp(index, near.pageNum);
          const page = pages.find((p) => p.pageNum === near.pageNum);
          const leaf = printedLeafOfTitle(stamp, page, near);
          if (leaf != null ? leaf !== listed : !stampCoversPrint(stamp, listed)) {
            tocMismatchReason = 'page-differs';
            tocFoundPrintLabel =
              leaf != null ? String(leaf) : formatPrintStamp(stamp);
          }
        }
        // 각주 번호만 더 붙은 본문 제목(「산책1) 기록」)은 같은 제목 — 쪽만 따진다
        const footnoteOnly =
          normalizeCompareText(stripBodyFootnoteMarks(near.matchedText)) ===
          normalizeCompareText(nearTitle);
        best = {
          title: nearTitle,
          found: [near],
          status: footnoteOnly && !tocMismatchReason ? 'match' : 'mismatch',
          tocMismatchReason,
          tocFoundPrintLabel,
          score: tocMismatchReason ? 1 : 2,
          onTitleLine: true,
        };
      }
    }
    // 부제가 그림이라 목차 제목 전체 글자가 없어도 이름표가 큰 글씨로 있으면 불일치(이표기)
    if (best.status === 'missing') {
      const partHit = partHeadingAsMismatch(tocTitle, windowPages);
      if (partHit) best = partHit;
    }
    const { title, found, status, tocMismatchReason, tocFoundPrintLabel } = best;

    const chosen =
      status === 'missing' ? null : pickTocInstance(title, found, status);
    const instances = chosen ? [chosen] : [];
    const outlineHint =
      status === 'missing' ? hints.get(tocTitle) ?? null : null;
    const caseAdvice =
      status === 'match' && chosen && !droppedPrefix && !missingSuffix
        ? findCaseDifference(title, chosen.matchedText)
        : null;
    // 본문 제목 줄이 목차보다 길다(목차 「바다」 / 본문 「바다풍경」) → 수정 권고
    // 띄어쓰기만 다른 제목(「제8장」/「제 8 장」)도 글자가 더 있으면 함께 알린다
    let extraAdvice =
      (status === 'match' || (status === 'mismatch' && !tocMismatchReason)) &&
      chosen && !droppedPrefix && !missingSuffix && !caseAdvice
        ? findBodyTitleExtension(
            pages.find((p) => p.pageNum === chosen.pageNum),
            chosen,
          )
        : null;
    // 목차 줄바꿈으로 잘린 제목(「바다 산책의 의」 / 다음 줄 「미 103」)이면 목차 쪽 문제 — 권고하지 않는다
    if (
      extraAdvice &&
      tocCompactText.includes(tocCompactKey(`${title}${extraAdvice.body.slice(extraAdvice.toc.length)}`))
    ) {
      extraAdvice = null;
    }

    groups.push({
      find: `toc-body:${tocLineIndex}:${title}`,
      replace: title,
      label: title,
      category: 'consistency',
      patternKind: 'toc-body',
      tocStatus: status,
      tocLineIndex,
      groupDisplayLabel: TOC_STATUS_LABELS[status],
      instances,
      outlineHint,
      tocMismatchReason,
      tocListedPage: tocPage ?? null,
      tocFoundPrintLabel,
      tocAdvice: droppedPrefix
        ? 'prefix'
        : missingSuffix
          ? 'suffix'
          : caseAdvice
            ? 'case'
            : extraAdvice
              ? 'extra'
              : undefined,
      tocAdviceDetail: droppedPrefix
        ? { toc: droppedPrefix, body: '' }
        : missingSuffix
          ? { toc: missingSuffix, body: '' }
          : caseAdvice ?? extraAdvice ?? undefined,
    });
  });

  // 목차에 쪽수 없는 꼭지를 못 찾았으면, 앞뒤 꼭지 사이에서 낱말이 겹치는 제목 줄을 찾아
  // 누락 대신 「목차/본문 제목 다름」 불일치 후보로 둔다 (예: 「애덤, 악몽 같은 아기」 ↔ 「제 아기가 악몽이에요」)
  {
    const byIndex = new Map(groups.map((g) => [g.tocLineIndex, g]));
    /** @param {TocBodyGroup | undefined} g */
    const leafPrintPageOfGroup = (g) => {
      const inst = g?.instances?.[0];
      if (!inst) return null;
      const st = getPrintStamp(index, inst.pageNum);
      const pg = pages.find((p) => p.pageNum === inst.pageNum);
      return printedLeafOfTitle(st, pg, inst);
    };
    for (const g of groups) {
      if (g.tocStatus !== 'missing' || g.tocListedPage != null || g.instances.length) {
        continue;
      }
      let prevPage = null;
      let nextPage = null;
      for (let j = g.tocLineIndex - 1; j >= 0; j -= 1) {
        const p = leafPrintPageOfGroup(byIndex.get(j));
        if (p != null) {
          prevPage = p;
          break;
        }
      }
      for (let j = g.tocLineIndex + 1; j < entries.length; j += 1) {
        const p = leafPrintPageOfGroup(byIndex.get(j));
        if (p != null) {
          nextPage = p;
          break;
        }
      }
      if (prevPage == null && nextPage == null) continue;
      const TOKEN_STOPWORDS = new Set([
        '같은', '위한', '대한', '어떤', '이런', '그런', '저런', '모든', '가장',
        '다음', '여러', '통해', '관한', '관해', '대해', '따라', '때문',
      ]);
      const tokens = String(g.label ?? '')
        .split(/[\s,，·ㆍ:：;；?!?!"'“”‘’()[\]{}]+/u)
        .map((s) => s.replace(/\s+/g, ''))
        .filter((s) => [...s].length >= 2 && !TOKEN_STOPWORDS.has(s));
      if (tokens.length < 2) continue;
      /** @type {{ hits: number, page: import('../../lib/pdfService.js').PageData, text: string } | null} */
      let picked = null;
      for (const pg of searchPages) {
        const st = getPrintStamp(index, pg.pageNum);
        for (const leaf of pageLeaves(pg, st)) {
          if (prevPage != null && leaf.printPage <= prevPage) continue;
          if (nextPage != null && leaf.printPage >= nextPage) continue;
          for (const line of String(leaf.text ?? '').split('\n')) {
            const text = line.trim();
            if (text.length < 3 || text.length > 40) continue;
            const flat = text.replace(/\s+/g, '');
            let hits = 0;
            for (const tok of tokens) {
              if (flat.includes(tok)) hits += 1;
            }
            if (hits >= 2 && (!picked || hits > picked.hits)) {
              picked = { hits, page: pg, text };
            }
          }
        }
      }
      if (!picked) continue;
      const idxInPage = String(picked.page.text ?? '').indexOf(picked.text);
      g.tocStatus = 'mismatch';
      g.groupDisplayLabel = TOC_STATUS_LABELS.mismatch;
      g.instances = [
        {
          find: `toc-body:${picked.text}`,
          replace: picked.text,
          matchedText: picked.text,
          suggestedText: picked.text,
          pageNum: picked.page.pageNum,
          index: idxInPage >= 0 ? idxInPage : 0,
        },
      ];
      g.outlineHint = null;
    }
  }

  // 기호·로마 숫자 표기 — 책 한 권 안에서 섞여 있으면 소수 쪽만 불일치 예상
  for (const [group, kind] of findNotationOutliers(groups)) {
    group.tocStatus = 'mismatch';
    group.groupDisplayLabel = TOC_STATUS_LABELS.mismatch;
    group.tocMismatchReason = 'notation-inconsistent';
    group.tocNotationLabel = kind.label;
  }

  return groups.sort((a, b) => {
    const sa = TOC_STATUS_ORDER[a.tocStatus] ?? 9;
    const sb = TOC_STATUS_ORDER[b.tocStatus] ?? 9;
    if (sa !== sb) return sa - sb;
    return a.tocLineIndex - b.tocLineIndex;
  });
}
