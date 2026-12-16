import {
  applyReplaceTemplate,
  compileRuleRegex,
  ruleDisplayLabel,
} from './regexFromFind.js';
import {
  isGloballyExcluded,
  resolveEojeolMatch,
  shouldSkipMatch,
} from './matchFilters.js';
import { getLineContextAtTextIndex } from '../toc-body/lib/pdfHeadingExtract.js';
import { isMatchSpatiallyCoherent } from './matchSpatial.js';
import {
  buildPageByNum,
  sortInstancesReadingOrder,
} from './matchReadingOrder.js';
import { cautionHighlightSpan } from './cautionRules.js';
import { isHangulSyllable } from './spellingRuleEntry.js';
import { isDictBundleGroup } from './stdictLinkPairs.js';
import {
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  bonBojoListItem,
} from './bonBojoRules.js';
import {
  compileSpellingFindReplacesRegex,
  formatVariantPairsLabel,
  hasSpellingFindReplaces,
  isSpellingCategoryLabelRule,
  resolveSpellingLabelPair,
  resolveSpellingVariant,
} from './spellingFindReplaces.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import {
  isMorphConnectionFailed,
  markMorphConnectionFailure,
  MORPH_CONNECTION_FAILED_MESSAGE,
} from './kiwiMorph/morphConnectionGate.js';
import { isSpellingKiwiBoundaryEnabled } from './featureFlags.js';
import {
  dictAutoSearchMorphWindow,
  judgeNounJoinByMorph,
} from './dictAutoSearchMorph.js';
import { hangulSyllableCount } from './unifyHangulBasics.js';

export { MORPH_CONNECTION_FAILED_MESSAGE };

/**
 * @typedef {Object} PageText
 * @property {number} pageNum
 * @property {string} text
 */

/**
 * @typedef {Object} MatchInstance
 * @property {string} find
 * @property {string} replace
 * @property {string} matchedText
 * @property {string} suggestedText
 * @property {string} [highlightText] — PDF 하이라이트만 이 구간 (matchedText는 결과 표시용)
 * @property {number} [highlightIndex] — highlightText 시작 위치 (없으면 matchedText 안에서 유도)
 * @property {number} pageNum
 * @property {number} index
 * @property {string} [variantFind] — findReplaces 행: 매칭된 시트 변형(예: 갯수)
 * @property {string} [variantReplace] — findReplaces 행: 그 변형의 고칠 말(예: 개수)
 * @property {string} [pairFind] — 분류 이름 행(display_label에 → 없음): 매칭된 변형(예: 부재 중)
 * @property {string} [pairReplace] — 분류 이름 행: 그 고칠 말(예: 부재중)
 */

/**
 * @typedef {'spelling' | 'consistency' | 'caution' | 'custom'} RuleCategory
 *
 * @typedef {Object} GroupedResult
 * @property {string} find
 * @property {string} replace
 * @property {string} label
 * @property {RuleCategory} [category]
 * @property {string} [cautionId]
 * @property {string} [spellingRuleId]
 * @property {string} [tip]
 * @property {import('./ruleTypes.js').RuleKind} [patternKind]
 * @property {string} [tailWord]
 * @property {string} [groupDisplayLabel]
 * @property {string} [bonBojoItemId] — 본용언+보조용언 시트 item_id(필수 뱃지 등)
 * @property {string} [dividerGroup] — 맞춤법 묶음 키(엑셀 묶음 열 정렬·병합용)
 * @property {string} [dividerLabel] — 묶음 표시 이름(엑셀 묶음 열 표시용)
 * @property {string} [overlayReplace] — PDF 하이라이트 위 표시 문구(표기 통일 추천 등)
 * @property {boolean} [variantPairsLabel] — findReplaces·분류 이름 행: label을 실제로 찾은 쌍으로 바꿈
 * @property {MatchInstance[]} instances
 */

const DEFAULT_CHECK_CHUNK_PAGES = 10;

/** @param {string} ch */
function isLetterOrDigit(ch) {
  return /\p{L}|\p{N}/u.test(ch);
}

/**
 * 통일형 붙임 표기는 「통일신라시대」 안의 「신라시대」처럼 앞글자 붙은 부분일치를 제외한다.
 * @param {import('./ruleTypes.js').Rule} rule
 */
function ruleRequiresLeadingBoundary(rule) {
  if (rule.requireLeadingBoundary) return true;
  if (!rule.consistencyUnifyEntry) return false;
  const kind = rule.patternKind ?? '';
  if (
    kind !== 'compound-find' &&
    kind !== 'compound-tail' &&
    kind !== 'compound-spacing'
  ) {
    return false;
  }
  const tail = String(rule.tailWord ?? '').trim();
  return Boolean(tail) && !/\s/.test(tail);
}

/**
 * 등재 묶음 띄움 find의 마지막 어절이 한글 1음절일 때, 형태소상 명사로
 * 그 자리에서 끝나지 않으면 뺀다(경제 계\n속 → 계속 오접합 방지).
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {string} matchedText
 */
/**
 * 등재(명사) 한 글자 꼬리 드롭.
 * display_label이 `경제^`처럼 ^로 끝나는 묶음만: 같은 줄 뒤 한글·줄바꿈 뒤 라틴/숫자.
 * 「한 몫」처럼 낱말 확정 행에는 라틴/숫자·같은 줄 한글 드롭을 쓰지 않는다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {string} matchedText
 * @param {string} [displayLabel]
 */
function shouldDropDictBundleOneCharTail(
  text,
  start,
  end,
  matchedText,
  displayLabel,
) {
  const surface = String(matchedText ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/\s/.test(surface)) return false;
  const parts = surface.split(' ');
  const last = parts[parts.length - 1] ?? '';
  if (hangulSyllableCount(last) !== 1) return false;

  let pieceEnd = end;
  while (pieceEnd > start && !isHangulSyllable(text[pieceEnd - 1])) {
    pieceEnd -= 1;
  }
  let pieceStart = pieceEnd;
  while (pieceStart > start && isHangulSyllable(text[pieceStart - 1])) {
    pieceStart -= 1;
  }
  if (pieceEnd - pieceStart !== 1) return false;

  const isCaretBundle = /\^$/.test(String(displayLabel ?? '').trim());
  if (isCaretBundle) {
    // 경제 성+과… — 한 글자 꼬리 바로 뒤 한글이면 어절 중간 끊김.
    if (isHangulSyllable(text[end] ?? '')) return true;
    // 경제 전⏎systemic — 매치 끝과 라틴·숫자 사이에 줄바꿈이 있을 때만.
    let after = end;
    let sawNewline = false;
    while (after < text.length && /[\n\r\s]/.test(text[after] ?? '')) {
      if (/[\n\r]/.test(text[after] ?? '')) sawNewline = true;
      after += 1;
    }
    const next = text[after] ?? '';
    if (sawNewline && next && /[A-Za-z0-9]/.test(next)) return true;
  }

  // 매치 안 줄바꿈 꼬리(경제 전\n반)만 형태소 이음 판정.
  if (!/[\n\r]/.test(String(text ?? '').slice(start, end))) return false;

  const ctx = dictAutoSearchMorphWindow(text, start, end, pieceEnd);
  const windowFrom = start - ctx.relStart;
  const analyzed = analyzeLine(ctx.window);
  return (
    judgeNounJoinByMorph(
      ctx.window,
      pieceStart - windowFrom,
      pieceEnd - windowFrom,
      analyzed,
    ) !== 'join'
  );
}

/**
 * 등재(명사) 「수 년」— 의존명사 수(할 수) + 다음 줄 년은 수년이 아니다.
 * @param {string} text
 * @param {number} start
 * @param {string} matchedText
 */
function shouldDropDictBundleDependentSu(text, start, matchedText) {
  const first =
    String(matchedText ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')[0] ?? '';
  if (first !== '수') return false;
  const from = Math.max(0, start - 16);
  const slice = String(text ?? '')
    .slice(from, start + 1)
    .replace(/[\n\r]+/g, ' ');
  const tokens = analyzeLine(slice)?.tokens ?? [];
  return tokens.some((t) => {
    const str = String(t?.str ?? '');
    const base = String(t?.tag ?? '').split('-')[0];
    return str === '수' && base === 'NNB';
  });
}

function yieldToMain() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * 인스턴스가 차지하는 문자 구간 [start, end).
 * @param {MatchInstance} inst
 */
function instanceSpan(inst) {
  const start =
    typeof inst.highlightIndex === 'number' ? inst.highlightIndex : inst.index;
  const text = inst.highlightText || inst.matchedText || '';
  return { start, end: start + text.length };
}

/**
 * 본조 행의 줄기 길이. 오르다(오르)가 오다(오)보다 길다.
 * @param {GroupedResult | null | undefined} group
 */
function auxiliaryStemLength(group) {
  if (group?.patternKind !== 'auxiliary-verb') return 0;
  const id = String(group?.bonBojoItemId ?? '').trim();
  if (!id || id === BON_BOJO_LONG_COMPOUND_SPLIT_ID) return 0;
  return String(bonBojoListItem(id)?.primaryTail ?? '').trim().length;
}

/**
 * 같은 페이지에서 구간이 겹치면 더 긴 표기를 남긴다.
 * 길이가 같으면 본조끼리만 줄기가 긴 행을 남긴다.
 * @param {GroupedResult[]} groups
 * @returns {WeakSet<MatchInstance>}
 */
function overlappedInstanceDropSet(groups) {
  /** @type {{ inst: MatchInstance, aux: boolean, stemLen: number, start: number, end: number, len: number }[]} */
  const flat = [];
  for (const group of groups) {
    if (group?.auxSplitLongCompound) continue;
    const stemLen = auxiliaryStemLength(group);
    const aux = group?.patternKind === 'auxiliary-verb';
    for (const inst of group?.instances ?? []) {
      const { start, end } = instanceSpan(inst);
      if (end <= start) continue;
      flat.push({
        inst,
        aux,
        stemLen,
        start,
        end,
        len: end - start,
      });
    }
  }

  /** @type {Map<number, typeof flat>} */
  const byPage = new Map();
  for (const row of flat) {
    const page = row.inst.pageNum;
    if (!byPage.has(page)) byPage.set(page, []);
    byPage.get(page).push(row);
  }

  /** @type {WeakSet<MatchInstance>} */
  const drop = new WeakSet();
  for (const rows of byPage.values()) {
    rows.sort((a, b) => {
      if (b.len !== a.len) return b.len - a.len;
      if (a.aux && b.aux && b.stemLen !== a.stemLen) return b.stemLen - a.stemLen;
      return a.start - b.start;
    });
    /** @type {{ start: number, end: number }[]} */
    const claimed = [];
    for (const row of rows) {
      const overlaps = claimed.some(
        (c) => row.start < c.end && c.start < row.end,
      );
      if (overlaps) {
        drop.add(row.inst);
        continue;
      }
      claimed.push({ start: row.start, end: row.end });
    }
  }
  return drop;
}

/**
 * 같은 페이지에서 구간이 겹치면 더 긴(전체) 표기만 남긴다.
 * 예: 「맥도날드」와 그 안의 「도날드」→ 「맥도날드」만.
 * 길이가 같으면 본조는 줄기가 긴 행을 남긴다. 「부풀어 오르기」는 오르다.
 * @param {Map<string, GroupedResult>} byKey
 */
function suppressContainedOverlaps(byKey) {
  const drop = overlappedInstanceDropSet([...byKey.values()]);
  for (const [key, group] of byKey) {
    group.instances = group.instances.filter((inst) => !drop.has(inst));
    if (group.instances.length === 0) byKey.delete(key);
  }
}

/**
 * 붙임으로 나중에 붙은 발견도 같은 겹침 기준으로 줄기가 긴 행만 남긴다.
 * 빈 카드는 지우지 않는다.
 * @param {GroupedResult[]} groups
 */
export function omitShorterOverlappingAuxStems(groups) {
  const list = groups ?? [];
  const drop = overlappedInstanceDropSet(list);
  return list.map((group) => ({
    ...group,
    instances: (group.instances ?? []).filter((inst) => !drop.has(inst)),
  }));
}

/**
 * @param {Map<string, GroupedResult>} byKey
 * @param {(PageText | import('./pdfService.js').PageData)[]} [pages]
 */
function finalizeResults(byKey, pages = []) {
  suppressContainedOverlaps(byKey);
  const pageByNum = buildPageByNum(pages);
  for (const group of byKey.values()) {
    group.instances = sortInstancesReadingOrder(group.instances, pageByNum);
    // findReplaces·분류 이름 행: 결과 카드·엑셀은 display_label 대신 실제로 찾은 쌍(갯수 → 개수)만
    if (group.variantPairsLabel) {
      const pairs = formatVariantPairsLabel(group.instances);
      if (pairs) group.label = pairs;
    }
  }
  return [...byKey.values()].sort((a, b) => {
    const pa = a.instances[0]?.pageNum ?? 0;
    const pb = b.instances[0]?.pageNum ?? 0;
    return pa - pb || a.label.localeCompare(b.label, 'ko');
  });
}

/**
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {(PageText | import('./pdfService.js').PageData)[]} pages
 * @param {Map<string, GroupedResult>} byKey
 * @param {string[]} globalExcludePhrases
 * @param {string[]} errors
 */
/**
 * 문자열 찾기 — 줄 단위 검색(소제목·본문이 한 덩어리 page.text에 붙는 경우 방지)
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {import('./pdfService.js').PageData} page
 * @param {Map<string, GroupedResult>} byKey
 * @param {string[]} globalExcludePhrases
 */
/**
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {import('./pdfService.js').PageData} page
 * @param {Map<string, GroupedResult>} byKey
 * @param {number} globalIndex
 * @param {string} matchedText
 */
function pushCompoundFindInstance(rule, page, byKey, globalIndex, matchedText, match) {
  const key = `${rule.find}\0${rule.replace}\0${rule.pattern ?? 'literal'}`;
  const suggestedText =
    rule.auxSplitLongCompound && match
      ? applyReplaceTemplate(rule.replace, match)
      : matchedText;
  if (!byKey.has(key)) {
    const tip = String(rule.tip ?? '').trim();
    byKey.set(key, {
      find: rule.find,
      replace: rule.replace,
      label: ruleDisplayLabel(rule),
      category: rule.category ?? 'custom',
      ...(tip ? { tip } : {}),
      patternKind: rule.patternKind,
      ...(rule.tailWord ? { tailWord: rule.tailWord } : {}),
      ...(rule.patternKind === 'auxiliary-verb' && rule.label?.trim()
        ? { groupDisplayLabel: rule.label.trim() }
        : {}),
      ...(rule.bonBojoItemId?.trim()
        ? { bonBojoItemId: rule.bonBojoItemId.trim() }
        : {}),
      ...(rule.auxSplitLongCompound ? { auxSplitLongCompound: true } : {}),
      ...(rule.dividerGroup ? { dividerGroup: rule.dividerGroup } : {}),
      ...(rule.dividerLabel ? { dividerLabel: rule.dividerLabel } : {}),
      instances: [],
    });
  }
  byKey.get(key).instances.push({
    find: rule.find,
    replace: rule.replace,
    matchedText,
    suggestedText,
    pageNum: page.pageNum,
    index: globalIndex,
  });
}

/** @param {MatchInstance[]} instances @param {number} pageNum @param {number} index */
function hasNearbyInstance(instances, pageNum, index) {
  return instances.some(
    (i) => i.pageNum === pageNum && Math.abs(i.index - index) <= 4,
  );
}

/**
 * compound-find·본조 모두 page.text — PDF 추출 줄·어절 공백과 동일.
 * textLayout은 좁은 음절 gap을 붙여 띄움 stem(해 왔 등)이 빠지므로 본조에 쓰지 않음.
 * 관형어(통해 보) 오탐은 auxiliaryVerbMatchFilters로 제외.
 * @param {import('./pdfService.js').PageData} page
 */
function pageViewForCompoundFind(_rule, page) {
  return { text: page.text, itemRefs: page.itemRefs };
}

/**
 * 매치 안에 줄바꿈이 있고, 그 줄바꿈을 낀 공백 덩어리에 가로 공백이 한 칸 이상 있는지.
 * (「안아 ⏎줄거야」는 참, 「안아⏎주어야」는 거짓)
 * @param {string} matched
 */
function isSpacedLineBreakMatch(matched) {
  const runs = String(matched ?? '').match(/\s+/g) ?? [];
  return runs.some(
    (run) => /[\r\n]/.test(run) && /[^\S\r\n]/.test(run),
  );
}

function applyCompoundFindByLines(rule, page, byKey, globalExcludePhrases) {
  const regex = compileRuleRegex(rule);
  if (!regex) return;

  const { text: searchText, itemRefs: searchRefs } = pageViewForCompoundFind(
    rule,
    page,
  );
  /** @type {import('./pdfService.js').PageData} */
  const searchPage = { ...page, text: searchText, itemRefs: searchRefs };

  const scanChunks =
    rule.patternKind === 'compound-find'
      ? [{ line: searchText, lineStart: 0 }]
      : (() => {
          const chunks = [];
          let offset = 0;
          for (const line of searchText.split('\n')) {
            chunks.push({ line, lineStart: offset });
            offset += line.length + 1;
          }
          // 본용언+보조용언: 줄 끝 공백 뒤 줄이 바뀐 「안아 ⏎줄거야」는 줄 단위로는 못 찾는다.
          // 쪽 전체를 한 번 더 훑어 줄바꿈을 낀 매치만 받는다(아래 crossLineOnly).
          if (rule.patternKind === 'auxiliary-verb') {
            chunks.push({ line: searchText, lineStart: 0, crossLineOnly: true });
          }
          return chunks;
        })();
  for (const { line, lineStart, crossLineOnly } of scanChunks) {
    if (!line) continue;

    const re = new RegExp(regex.source, regex.flags);
    let match;
    while ((match = re.exec(line)) !== null) {
      if (!match[0]) {
        re.lastIndex += 1;
        continue;
      }
      // 같은 줄 매치는 줄 단위에서 이미 받았다. 줄바꿈 앞뒤에 공백이 없으면(「안아⏎주어야」)
      // 한 어절이 줄에서 갈린 것이라 띄어 쓴 꼴로 세지 않는다.
      if (crossLineOnly && !isSpacedLineBreakMatch(match[0])) continue;
      const globalIndex = lineStart + match.index;
      // 본조 필터(앞 어절·의존명사)가 윗줄을 보도록 페이지 좌표로 넘긴다.
      const matchEnd = globalIndex + match[0].length;
      // 표시용 앞줄 이음은 형태소 2차(upgradeInstWithPrevLine)가 맡는다.
      // 여기서 이으면 matchedText가 바뀌어 형태소 확인이 어긋날 수 있다.
      const resolved = resolveEojeolMatch(searchText, globalIndex, matchEnd);
      const joined = resolved
        ? resolved.joined
        : match[0].replace(/[\n\r]+/g, '');
      const instIndex = resolved ? resolved.start : globalIndex;
      // skip 판정은 줄바꿈 앞 원위치(globalIndex). 이은 뒤면 soft-wrap 필터가 깨진다.
      const matchForSkip = Object.assign([match[0], match[1], match[2]], {
        index: globalIndex,
        input: searchText,
        groups: match.groups,
      });
      if (
        isGloballyExcluded(joined, globalExcludePhrases) ||
        shouldSkipMatch(rule, matchForSkip, searchText)
      ) {
        continue;
      }
      if (ruleRequiresLeadingBoundary(rule) && instIndex > 0) {
        let atLineStart = false;
        if (searchRefs?.length) {
          const ctx = getLineContextAtTextIndex(searchPage, instIndex);
          if (ctx && instIndex <= ctx.lineStart + 2) {
            // 같은 줄 lineStart~match 사이 한글이면 줄머리 예외 금지(켄터키).
            const between = searchText.slice(ctx.lineStart, instIndex);
            if (!/[\uAC00-\uD7A3]/.test(between)) atLineStart = true;
          }
        }
        if (!atLineStart) {
          const prevChar = searchText[instIndex - 1] ?? '';
          if (prevChar && isLetterOrDigit(prevChar)) continue;
        }
      }
      pushCompoundFindInstance(rule, page, byKey, instIndex, joined, match);
    }
  }

}

function applyRuleToPages(rule, pages, byKey, globalExcludePhrases, errors) {
  const regex = compileSpellingFindReplacesRegex(rule) ?? compileRuleRegex(rule);
  if (!regex) {
    errors.push(`규칙 문법 오류: ${ruleDisplayLabel(rule)}`);
    return;
  }

  if (
    rule.patternKind === 'compound-find' ||
    rule.patternKind === 'auxiliary-verb'
  ) {
    for (const page of pages) {
      applyCompoundFindByLines(rule, page, byKey, globalExcludePhrases);
    }
    return;
  }

  for (const page of pages) {
    const text = page.text;
    const re = new RegExp(regex.source, regex.flags);
    let match;
    while ((match = re.exec(text)) !== null) {
      if (match[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      if (
        isGloballyExcluded(match[0], globalExcludePhrases) ||
        shouldSkipMatch(rule, match, text)
      ) {
        continue;
      }
      const matchEnd = match.index + match[0].length;
      // 맞춤법 띄어쓰기 규칙: 「건물 속」「작품 속」처럼 앞 한글 음절이 붙은 부분일치 제외.
      // lookbehind 대신 매칭 후 앞 글자 검사 — 규칙별 opt-out·구형 Safari 호환.
      if (
        rule.spellingLeadingHangulBoundary &&
        match.index > 0 &&
        isHangulSyllable(text[match.index - 1])
      ) {
        continue;
      }
      const preserveBreakAsSpace =
        /\s/.test(String(rule.find ?? '')) ||
        Boolean(rule.spellingLeadingHangulBoundary) ||
        (Array.isArray(rule.spellingFinds) &&
          rule.spellingFinds.some((f) => /\s/.test(String(f ?? ''))));
      const resolved = resolveEojeolMatch(text, match.index, matchEnd, {
        preserveBreakAsSpace,
      });
      const instanceMatchedText = resolved
        ? resolved.joined
        : match[0].replace(/[\n\r]+/g, preserveBreakAsSpace ? ' ' : '');
      const instanceIndex = resolved ? resolved.start : match.index;
      if (ruleRequiresLeadingBoundary(rule) && instanceIndex > 0) {
        let atLineStart = false;
        if (page.itemRefs?.length) {
          const ctx = getLineContextAtTextIndex(page, instanceIndex);
          if (ctx && instanceIndex <= ctx.lineStart + 2) {
            // 같은 줄 lineStart~match 사이 한글이면 줄머리 예외 금지(켄터키).
            const between = text.slice(ctx.lineStart, instanceIndex);
            if (!/[\uAC00-\uD7A3]/.test(between)) atLineStart = true;
          }
        }
        if (!atLineStart) {
          const prevChar = text[instanceIndex - 1] ?? '';
          if (prevChar && isLetterOrDigit(prevChar)) continue;
        }
      }
      // 표준국어대사전 등재(명사) 묶음(경제^): 한 글자 꼬리는 형태소로 명사 끝인지 확인
      if (
        /등재\(명사\)/.test(String(rule.dividerLabel ?? '')) &&
        (shouldDropDictBundleOneCharTail(
          text,
          instanceIndex,
          matchEnd,
          instanceMatchedText,
          rule.displayLabel,
        ) ||
          shouldDropDictBundleDependentSu(
            text,
            instanceIndex,
            instanceMatchedText,
          ))
      ) {
        continue;
      }
      const matchSlice = text.slice(match.index, matchEnd);
      const isAuxiliaryVerb = rule.patternKind === 'auxiliary-verb';
      const isCompoundRule =
        rule.patternKind === 'compound-find' ||
        rule.patternKind === 'compound-tail' ||
        rule.patternKind === 'compound-spacing' ||
        rule.patternKind === 'phrase-slot-find' ||
        isAuxiliaryVerb;
      let maxLineGap = isCompoundRule ? 1.35 : 2.8;
      if (isAuxiliaryVerb) {
        maxLineGap = matchSlice.includes('\n') ? 6 : 2.5;
      }
      if (
        page.itemRefs?.length &&
        !isMatchSpatiallyCoherent(page, match.index, matchEnd, maxLineGap)
      ) {
        continue;
      }
      const variant =
        rule.category !== 'caution' && hasSpellingFindReplaces(rule)
          ? resolveSpellingVariant(rule, instanceMatchedText)
          : null;
      // display_label이 분류 이름(→ 없음)인 행: 결과엔 찾은 말 → 고칠 말 쌍
      const labelPair =
        !variant &&
        rule.category !== 'caution' &&
        isSpellingCategoryLabelRule(rule)
          ? (resolveSpellingLabelPair(rule, instanceMatchedText) ?? {
              find: instanceMatchedText.replace(/\s+/g, ' ').trim(),
              replace: String(rule.replace ?? '').trim(),
            })
          : null;
      const suggested = variant
        ? variant.replace
        : labelPair
          ? labelPair.replace
          : rule.category === 'caution'
          ? match[0]
          : rule.pattern === 'regex'
            ? applyReplaceTemplate(rule.replace, match)
            : rule.replace;
      const key =
        rule.category === 'caution' && rule.cautionId
          ? `caution:${rule.cautionId}`
          : rule.spellingRuleId
            ? `spelling:${rule.spellingRuleId}`
            : `${rule.find}\0${rule.replace}\0${rule.pattern ?? 'literal'}`;
      if (!byKey.has(key)) {
        const tip = String(rule.tip ?? '').trim();
        byKey.set(key, {
          find: rule.find,
          replace: rule.replace,
          label: ruleDisplayLabel(rule),
          category: rule.category ?? (rule.builtIn ? 'spelling' : 'custom'),
          ...(rule.cautionId ? { cautionId: rule.cautionId } : {}),
          ...(rule.matchMode ? { matchMode: rule.matchMode } : {}),
          ...(rule.spellingRuleId ? { spellingRuleId: rule.spellingRuleId } : {}),
          ...(tip ? { tip } : {}),
          ...(rule.patternKind ? { patternKind: rule.patternKind } : {}),
          ...(rule.tailWord ? { tailWord: rule.tailWord } : {}),
          ...(rule.patternKind === 'auxiliary-verb' && rule.label?.trim()
            ? { groupDisplayLabel: rule.label.trim() }
            : {}),
          ...(rule.auxSplitLongCompound ? { auxSplitLongCompound: true } : {}),
          ...(rule.bonBojoItemId?.trim()
            ? { bonBojoItemId: rule.bonBojoItemId.trim() }
            : {}),
          ...(rule.dividerGroup ? { dividerGroup: rule.dividerGroup } : {}),
          ...(rule.dividerLabel ? { dividerLabel: rule.dividerLabel } : {}),
          ...(String(rule.overlayReplace ?? '').trim() && !variant
            ? { overlayReplace: String(rule.overlayReplace).trim() }
            : {}),
          // 표준국어대사전 등재 묶음은 display_label(경제^)을 카드 이름으로 쓴다(쌍 목록으로 덮지 않음)
          ...(variant || (labelPair && !isDictBundleGroup(rule))
            ? { variantPairsLabel: true }
            : {}),
          instances: [],
        });
      }
      let highlightText;
      let highlightIndex;
      if (rule.category === 'caution' && rule.cautionStems?.length) {
        const span = cautionHighlightSpan(match[0], rule.cautionStems);
        highlightText = span.text;
        highlightIndex = match.index + span.indexOffset;
      }
      byKey.get(key).instances.push({
        find: rule.find,
        replace: rule.replace,
        matchedText: instanceMatchedText,
        suggestedText: suggested,
        pageNum: page.pageNum,
        index: instanceIndex,
        ...(variant ? { variantFind: variant.find, variantReplace: variant.replace } : {}),
        ...(labelPair ? { pairFind: labelPair.find, pairReplace: labelPair.replace } : {}),
        ...(highlightText ? { highlightText, highlightIndex } : {}),
      });
    }
  }
}

/**
 * @param {(PageText | import('./pdfService.js').PageData)[]} pages
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {{ globalExcludePhrases?: string[] }} [options]
 * @returns {{ results: GroupedResult[], errors: string[] }}
 */
export function runRuleCheck(pages, rules, options = {}) {
  const { globalExcludePhrases = [] } = options;
  const active = rules.filter((r) => r.enabled);
  const byKey = new Map();
  const errors = [];

  for (const rule of active) {
    applyRuleToPages(rule, pages, byKey, globalExcludePhrases, errors);
  }

  return { results: finalizeResults(byKey, pages), errors: [...new Set(errors)] };
}

/**
 * 페이지 청크마다 메인 스레드에 양보 — UI 멈춤 완화
 * @param {(PageText | import('./pdfService.js').PageData)[]} pages
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {{
 *   globalExcludePhrases?: string[],
 *   pagesPerChunk?: number,
 *   onProgress?: (current: number, total: number) => void,
 * }} [options]
 * @returns {Promise<{ results: GroupedResult[], errors: string[] }>}
 */
export async function runRuleCheckAsync(pages, rules, options = {}) {
  const {
    globalExcludePhrases = [],
    pagesPerChunk = DEFAULT_CHECK_CHUNK_PAGES,
    onProgress,
  } = options;
  const active = rules.filter((r) => r.enabled);
  const byKey = new Map();
  const errors = [];
  const total = pages.length;

  if (total === 0) {
    onProgress?.(0, 0);
    return { results: [], errors };
  }

  // 시나리오 C: 맞춤법 Kiwi 경계 — 줄·페이지 텍스트 prefetch (매칭 로직 변경 없음)
  const morphPrefetch = await prefetchKiwiBoundaryForRuleCheck(pages);
  if (morphPrefetch?.ok === false) {
    return {
      results: [],
      errors: [morphPrefetch.error || MORPH_CONNECTION_FAILED_MESSAGE],
    };
  }

  for (let start = 0; start < total; start += pagesPerChunk) {
    const chunk = pages.slice(start, start + pagesPerChunk);
    for (const rule of active) {
      applyRuleToPages(rule, chunk, byKey, globalExcludePhrases, errors);
    }
    const current = Math.min(start + pagesPerChunk, total);
    onProgress?.(current, total);
    if (current < total) {
      await yieldToMain();
    }
  }

  return { results: finalizeResults(byKey, pages), errors: [...new Set(errors)] };
}

/**
 * @param {{ text?: string }[]} pages
 * @returns {Promise<{ ok: true } | { ok: false, error: string } | void>}
 */
async function prefetchKiwiBoundaryForRuleCheck(pages) {
  const boundaryOn = isSpellingKiwiBoundaryEnabled();
  /** @type {string[]} */
  let surfaces = [];
  try {
    const { collectRuleCheckKiwiPrefetchSurfaces } = await import(
      './kiwiMorph/prefetchSurfaces.js'
    );
    surfaces = collectRuleCheckKiwiPrefetchSurfaces(pages);
    if (!surfaces.length) return { ok: true };

    // 서버 모드 여부와 무관 — 로컬 키위 비면 서버·바른(fillMorphRemoteCache)으로 채운다.
    // fill이 일부만 채워도 남은 어절이 있으면 morphConnectionGate에 실패를 남긴다.
    const { fillMorphRemoteCache } = await import(
      './kiwiMorph/fillRemoteCache.js'
    );
    await fillMorphRemoteCache(surfaces);
    if (isMorphConnectionFailed()) {
      // 경계 플래그 ON일 때만 ①을 중단한다. OFF(배포 기본)면 키위→바른은
      // 최선을 다하고, 미완이어도 맞춤법 검수는 이어 간다(④ 등은 각자 채움).
      if (boundaryOn) {
        return { ok: false, error: MORPH_CONNECTION_FAILED_MESSAGE };
      }
      reportMorphFillIncomplete(pages, surfaces);
    }
    return { ok: true };
  } catch {
    if (boundaryOn) {
      return { ok: false, error: MORPH_CONNECTION_FAILED_MESSAGE };
    }
    reportMorphFillIncomplete(pages, surfaces);
    markMorphConnectionFailure();
    return { ok: true };
  }
}

/**
 * @param {{ pageNum?: number, text?: string }[]} pages
 * @param {string[]} surfaces
 */
function reportMorphFillIncomplete(pages, surfaces) {
  try {
    const missingEojeolCount = (surfaces ?? []).filter((t) => {
      const r = analyzeLine(t);
      return !(r && Array.isArray(r.tokens) && r.tokens.length > 0);
    }).length;
    void import('./analytics.js')
      .then((m) => {
        m.trackMorphFillIncomplete({
          pageCount: pages?.length ?? 0,
          missingEojeolCount,
        });
      })
      .catch(() => {});
  } catch {
    /* 검수를 끊지 않는다 */
  }
}

/**
 * @param {MatchInstance[]} instances
 * @returns {string}
 */
export function formatPagesSummary(instances) {
  const byPage = new Map();
  for (const inst of instances) {
    byPage.set(inst.pageNum, (byPage.get(inst.pageNum) ?? 0) + 1);
  }
  return [...byPage.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([p, n]) => (n > 1 ? `${p}P (${n})` : `${p}P`))
    .join(', ');
}
