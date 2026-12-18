import { manualGlyphShape } from './manuscriptWorkbench/findingsSink.js';
import { checkIdFromOrigin } from './manuscriptWorkbench/manualCheckOrigin.js';

/** 맞춤법 오버레이와 같은 붙임·띄움 표시 */
const AUX_GLUE_MARK = '\u2040';
const SPACE_INSERT_MARK = '\u2228';

/**
 * 한 오버레이에 고칠 말이 둘이면 나눈다. 이미 `→수정형`이면 나누지 않는다.
 * @param {unknown} overlay
 * @returns {string[]}
 */
export function splitOverlayForms(overlay) {
  const raw = String(overlay ?? '').trim();
  if (!raw) return [];
  if (raw.startsWith('→')) return [raw];
  if (raw.includes(',')) {
    return raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  if (raw.includes(SPACE_INSERT_MARK) && raw.includes(AUX_GLUE_MARK)) {
    return raw
      .split(/\s+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [raw];
}

/**
 * @param {string} form
 * @returns {string}
 */
export function stripOverlayArrow(form) {
  const t = String(form ?? '').trim();
  if (t.startsWith('→')) return t.slice(1).trim();
  return t;
}

/** 수정 리스트에 넣을 때 어미 「다」를 떼는 검토 후보. 카드 displayLabel은 그대로 둔다. */
const LIST_DA_STEM_PHRASES = new Set([
  '놓아 주다',
  '놓아주다',
  '찾아 보다',
  '찾아보다',
  '잘 하다',
  '잘하다',
  '안 되다',
  '안되다',
  '들어 주다',
  '들어주다',
  '귀신 같다',
  '귀신같다',
  '지각 없다',
  '지각없다',
  '먹고 살다',
  '먹고살다',
  '못되다',
  '못 하다',
  '못하다',
  '늘이다',
  '늘리다',
  '덥히다',
  '데우다',
  '맞추다',
  '맞히다',
  '바라다',
  '바래다',
  '뺏다',
  '뺐다',
  '붙이다',
  '부치다',
]);

/**
 * 시트 표시용 앞 붙임표(-던지)는 원고에 없으므로 리스트에 넣지 않는다.
 * 목록 용언은 기본형 어미 「다」를 떼 어간만 넣는다.
 * @param {unknown} text
 * @param {unknown} [matchedText]
 */
export function stripListGrammarHyphen(text, matchedText) {
  const raw = String(text ?? '')
    .replaceAll(SPACE_INSERT_MARK, ' ')
    .replaceAll(AUX_GLUE_MARK, '');
  let out = raw;
  if (raw.startsWith('-') && !String(matchedText ?? '').startsWith('-')) {
    const rest = raw.slice(1);
    if (/^[\uAC00-\uD7A3]/.test(rest)) out = rest;
  }
  if (LIST_DA_STEM_PHRASES.has(out) && out.endsWith('다')) {
    return out.slice(0, -1);
  }
  return out;
}

const HANGUL_BASE = 0xac00;
const HANGUL_CHO = 21 * 28;
/** 아/어가 붙으며 모음이 바뀌는 쌍. 하→해, 되→돼, 오→와, 우→워, 으→어, 이→여. */
const CONTRACTED_JUNG = new Map([
  [0, 1],
  [4, 6],
  [8, 9],
  [11, 10],
  [13, 14],
  [18, 4],
  [20, 6],
]);

/**
 * @param {string} ch
 * @returns {{ cho: number, jung: number, jong: number } | null}
 */
function syllableParts(ch) {
  const code = ch.codePointAt(0);
  if (code == null || code < HANGUL_BASE || code > 0xd7a3) return null;
  const n = code - HANGUL_BASE;
  return {
    cho: Math.floor(n / HANGUL_CHO),
    jung: Math.floor((n % HANGUL_CHO) / 28),
    jong: n % 28,
  };
}

/**
 * 어간 음절과 활용 음절이 같은 말인지. 하·했·한, 되·돼·된.
 * @param {string} stemSyl
 * @param {string} surfaceSyl
 */
function isConjugatedSyllable(stemSyl, surfaceSyl) {
  const stem = syllableParts(stemSyl);
  const surface = syllableParts(surfaceSyl);
  if (!stem || !surface || stem.cho !== surface.cho) return false;
  const contracted = CONTRACTED_JUNG.get(stem.jung);
  if (surface.jung !== stem.jung && surface.jung !== contracted) return false;
  if (surface.jong === stem.jong) return true;
  return stem.jong === 0;
}

/**
 * `궁금해하`와 `궁금해했`처럼 끝음절만 활용으로 다른지.
 * @param {string} stem
 * @param {string} glued
 */
function isConjugatedSurface(stem, glued) {
  const stemChars = [...stem];
  const gluedChars = [...glued];
  if (stemChars.length < 2 || stemChars.length !== gluedChars.length) return false;
  for (let i = 0; i < stemChars.length - 1; i += 1) {
    if (stemChars[i] !== gluedChars[i]) return false;
  }
  return isConjugatedSyllable(
    stemChars[stemChars.length - 1],
    gluedChars[gluedChars.length - 1],
  );
}

/**
 * 사전 어간·표제어 대신, 원고에 있는 말을 붙인 형태.
 * `궁금해하`·`궁금해하다`와 원고 `궁금해 했` → `궁금해했`.
 * 글자가 바뀌는 고침(몇 일→며칠)은 그대로 둔다.
 * @param {unknown} matchedText
 * @param {unknown} suggested
 */
export function manuscriptGluedReplace(matchedText, suggested) {
  const matched = String(matchedText ?? '').trim();
  const raw = String(suggested ?? '').trim();
  if (!matched || !raw || raw.includes(',') || /\s/.test(raw)) return raw;
  if (!/\s/.test(matched)) return raw;
  const glued = matched.replace(/\s+/g, '');
  if (!glued || glued === raw) return raw;
  const stem =
    raw.endsWith('다') && [...raw].length === [...glued].length + 1
      ? raw.slice(0, -1)
      : raw;
  if (stem === glued || isConjugatedSurface(stem, glued)) return glued;
  return raw;
}

/**
 * 상자 위 고칠 말 → 사전 링크에 쓸 표제어.
 * 후보가 하나면 suggestedText, 쉼표로 여러 개면 지금 보이는 오버레이 글자.
 * @param {string} overlayReplace
 * @param {string} [suggestedText]
 */
export function overlayDictLookupWord(overlayReplace, suggestedText) {
  const suggested = String(suggestedText ?? '').trim();
  if (suggested && !suggested.includes(',')) return suggested;
  const fromOverlay = stripOverlayArrow(overlayReplace)
    .replaceAll(SPACE_INSERT_MARK, ' ')
    .replaceAll(AUX_GLUE_MARK, '')
    .trim();
  return fromOverlay || suggested;
}

/**
 * 맞춤법 수정형 — 붙임(⁀)·띄움(∨)을 뺀 넣을 글자. 후보가 둘이면 빈 문자열.
 * @param {{ overlayReplace?: string | null } | null | undefined} highlight
 * @param {{ overlayForm?: string, overlayReplace?: string } | null | undefined} [layer]
 * @param {{ suggestedText?: string, replace?: string } | null | undefined} [base]
 */
function finishSuggestedReplace(text, matched) {
  return stripListGrammarHyphen(manuscriptGluedReplace(matched, text), matched);
}

export function spellingSuggestedReplace(highlight, layer, base) {
  const matched = highlight?.matchedText ?? base?.matchedText;
  if (layer) {
    return finishSuggestedReplace(
      overlayDictLookupWord(
        layer.overlayReplace || layer.overlayForm,
        layer.overlayForm,
      ),
      matched,
    );
  }
  const overlay = String(highlight?.overlayReplace ?? '').trim();
  if (!overlay.startsWith('→')) {
    const fromBase = String(base?.suggestedText ?? base?.replace ?? '').trim();
    if (fromBase && !fromBase.includes(',')) {
      return finishSuggestedReplace(fromBase, matched);
    }
    return '';
  }
  return finishSuggestedReplace(
    overlayDictLookupWord(
      overlay,
      base?.suggestedText ?? base?.replace,
    ),
    matched,
  );
}

/**
 * 말풍선에 사전 링크를 붙일 강조인가. 결과 카드(맞춤법 탭)와 같은 범위다.
 * 일관성·편집자 검토·외래어·직접 입력·띄어쓰기 폴더는 카드에서도 링크가 없으므로 말풍선에도 붙이지 않는다.
 * @param {string | undefined} source 'spelling' | 'consistency'
 * @param {string | undefined} category 결과 그룹의 category
 */
export function isDictLinkableHighlight(source, category) {
  if (source !== 'spelling') return false;
  if (String(category ?? '').startsWith('spacing')) return false;
  return category !== 'caution' && category !== 'loanword' && category !== 'manual';
}

/**
 * 말풍선 옆 사전 링크에 쓸 표제어. 큰 소리 → 큰소리처럼 고칠 말을 붙인 형태.
 * @param {{ overlayReplace?: string, suggestedText?: string, matchedText?: string }} parts
 */
export function tipDictLinkWord(parts) {
  const fromLookup = overlayDictLookupWord(
    parts?.overlayReplace,
    parts?.suggestedText,
  );
  if (fromLookup) return fromLookup;
  return String(parts?.matchedText ?? '').replace(/\s+/g, '').trim();
}

/**
 * 공통 `→` 옆에 둘 말. 띄어쓰기는 기존 오버레이와 같이 ∨.
 * @param {string} form
 * @returns {string}
 */
export function overlayChoiceLabel(form) {
  const t = stripOverlayArrow(form);
  if (!t) return '';
  return t.replaceAll(' ', SPACE_INSERT_MARK);
}

/**
 * @param {string} form
 * @returns {string | null}
 */
export function formatOverlayAsReplace(form) {
  const raw = String(form ?? '').trim();
  if (!raw) return null;
  if (raw.startsWith('→')) return raw;
  return `→ ${raw}`;
}

/**
 * 수정 추가 원본 = PDF 하이라이트 상자 구간.
 * 맞춤법 수정형은 화면에 제안된 꼴(머지않)을 기본으로 넣는다. 메모는 비운다.
 * @param {{
 *   start?: number,
 *   end?: number,
 *   matchedText?: string,
 *   overlayReplace?: string,
 *   tip?: string,
 *   editPayload?: {
 *     pageNum?: number,
 *     index?: number,
 *     start?: number,
 *     end?: number,
 *     matchedText?: string,
 *     find?: string,
 *     suggestedText?: string,
 *     replace?: string,
 *     tip?: string,
 *   },
 * } | null | undefined} highlight
 * @param {{ pageNum?: number, text?: string, visualText?: string } | null | undefined} pageData
 * @param {{ overlayForm?: string, overlayReplace?: string } | null | undefined} [layer]
 */
export function highlightToManualEditPayload(highlight, pageData, layer) {
  if (!highlight) return null;
  const text = String(pageData?.text ?? pageData?.visualText ?? '');
  const start = Number(highlight.start);
  const end = Number(highlight.end);
  const slice =
    Number.isFinite(start) && Number.isFinite(end) && end > start
      ? text.slice(start, end)
      : '';
  const base = highlight.editPayload ?? {};
  const fromFind = String(base.find ?? '').trim();
  let matchedText =
    slice ||
    String(base.matchedText ?? highlight.matchedText ?? fromFind);
  if (!matchedText) return null;
  const compact = (value) => String(value).replace(/\s+/g, '');
  if (
    fromFind &&
    compact(fromFind) === compact(matchedText) &&
    fromFind.includes(' ') &&
    !String(matchedText).includes(' ')
  ) {
    matchedText = fromFind;
  }
  const pageNum = Number(base.pageNum ?? pageData?.pageNum);
  if (!Number.isFinite(pageNum)) return null;
  const indexRaw = Number(base.index);
  const rangeStart = Number.isFinite(start)
    ? start
    : Number.isFinite(Number(base.start))
      ? Number(base.start)
      : indexRaw;
  if (!Number.isFinite(rangeStart)) return null;
  const rangeEnd =
    Number.isFinite(end) && end > rangeStart
      ? end
      : rangeStart + matchedText.length;
  const replace = spellingSuggestedReplace(highlight, layer, base);
  const checkId = checkIdFromOrigin({
    ...base,
    category: base.category ?? highlight.category,
    patternKind: base.patternKind ?? highlight.patternKind,
    pillarTone: highlight.pillarTone,
    fromUnify: base.fromUnify === true || highlight.fromUnify === true,
    isUnify: base.isUnify === true || highlight.isUnify === true,
  });
  return {
    pageNum,
    index: Number.isFinite(indexRaw) ? indexRaw : rangeStart,
    start: rangeStart,
    end: rangeEnd,
    matchedText,
    find: String(fromFind || matchedText),
    suggestedText: replace,
    replace,
    tip: '',
    fromHighlight: true,
    ...(checkId ? { checkId } : {}),
    ...(base.fromUnify === true || highlight.fromUnify === true
      ? { fromUnify: true }
      : {}),
    ...manualGlyphShape({
      itemIndexes: highlight.itemIndexes ?? base.itemIndexes,
      highlightRound:
        highlight.highlightRound === true ||
        base.highlightRound === true ||
        highlight.category === 'toc-body' ||
        base.category === 'toc-body',
    }),
  };
}

/**
 * 하이라이트는 하나. 고칠 말이 둘이면 그 위 레이어만 둘로 연다.
 * @param {{ id?: string, overlayReplace?: string | null, start?: number, end?: number, primary?: boolean }} highlight
 */
export function expandHighlightOverlayLayers(highlight) {
  const source =
    highlight?.overlayReplace ?? highlight?.overlayChoiceSource ?? '';
  const forms = splitOverlayForms(source);
  const baseId = String(highlight?.id ?? '');
  if (forms.length < 2) {
    return [
      {
        ...highlight,
        baseId,
      },
    ];
  }
  const choiceSource =
    String(highlight?.overlayChoiceSource ?? '').trim() ||
    forms.map((form) => stripOverlayArrow(form)).join(', ');
  return [
    {
      ...highlight,
      baseId,
      overlayReplace: undefined,
      overlayChoiceSource: choiceSource,
      overlayLayers: forms.map((form, i) => {
        const label = overlayChoiceLabel(form);
        return {
          id: `${baseId}#${i}`,
          overlayLabel: label,
          overlayForm: stripOverlayArrow(form),
          overlayReplace: formatOverlayAsReplace(label),
        };
      }),
    },
  ];
}

/**
 * 이중 후보 레이어. 이미 전개됐으면 그대로, 아니면 라벨·오버레이 문자열에서 만든다.
 * @param {{ id?: string, overlayLayers?: object[], overlayReplace?: string, overlayChoiceSource?: string } | null | undefined} highlight
 */
export function resolveOverlayChoiceLayers(highlight) {
  const existing = highlight?.overlayLayers ?? [];
  if (existing.length >= 2) return existing;
  const source =
    highlight?.overlayChoiceSource ?? highlight?.overlayReplace ?? '';
  const forms = splitOverlayForms(source);
  if (forms.length < 2) return existing;
  const baseId = String(highlight?.baseId ?? highlight?.id ?? '');
  return forms.map((form, i) => {
    const label = overlayChoiceLabel(form);
    return {
      id: `${baseId}#${i}`,
      overlayLabel: label,
      overlayForm: stripOverlayArrow(form),
      overlayReplace: formatOverlayAsReplace(label),
    };
  });
}

/** @param {{ start?: number, end?: number }} a @param {{ start?: number, end?: number }} b */
function rangesOverlap(a, b) {
  const a0 = Number(a?.start);
  const a1 = Number(a?.end);
  const b0 = Number(b?.start);
  const b1 = Number(b?.end);
  if (![a0, a1, b0, b1].every(Number.isFinite)) return false;
  return a0 < b1 && b0 < a1;
}

/**
 * 같은 자리 발견은 목록에서 고른 것만 남긴다. 두 형태는 하이라이트 하나·레이어만 둘.
 * @param {object[]} highlights
 */
export function applyHighlightOverlayLayers(highlights) {
  const expanded = [];
  for (const row of highlights ?? []) {
    if (!row) continue;
    expanded.push(...expandHighlightOverlayLayers(row));
  }
  const used = new Set();
  /** @type {object[]} */
  const out = [];
  for (let i = 0; i < expanded.length; i += 1) {
    if (used.has(i)) continue;
    const clusterIdx = [i];
    used.add(i);
    for (let j = i + 1; j < expanded.length; j += 1) {
      if (used.has(j)) continue;
      if (clusterIdx.some((ci) => rangesOverlap(expanded[ci], expanded[j]))) {
        clusterIdx.push(j);
        used.add(j);
      }
    }
    const cluster = clusterIdx.map((ci) => expanded[ci]);
    const manualHit = cluster.find(
      (h) =>
        h.strikeReplace === true ||
        h.category === 'manual' ||
        h.editPayload?.category === 'manual',
    );
    const primary = cluster.find((h) => h.primary);
    if (manualHit) {
      if (primary && primary !== manualHit) {
        out.push({
          ...primary,
          overlayReplace: manualHit.overlayReplace ?? primary.overlayReplace,
          overlayLayers: undefined,
          overlayChoiceSource: undefined,
          matchedText: manualHit.matchedText ?? primary.matchedText,
          ...(manualHit.strikeReplace ? { strikeReplace: true } : {}),
          category: 'manual',
          editPayload: {
            ...(primary.editPayload ?? {}),
            ...(manualHit.editPayload ?? {}),
            category: 'manual',
          },
        });
      } else {
        out.push(manualHit);
      }
      continue;
    }
    if (primary && cluster.length > 1) {
      out.push(primary);
      continue;
    }
    out.push(...cluster);
  }
  return out;
}

function pickedLayerIds(picked) {
  const ids = new Set();
  if (typeof picked === 'string' && picked) ids.add(picked);
  else if (picked && typeof picked === 'object') {
    for (const value of Object.values(picked)) {
      if (value) ids.add(String(value));
    }
  }
  return ids;
}

/**
 * PDF에서 고른 레이어만 남긴다. 하이라이트는 그대로 둔다.
 * 항목마다 고른 값을 기억해서, 다른 항목을 골라도 이미 고른 것은 둘로 돌아가지 않는다.
 * @param {object[]} highlights
 * @param {string | Record<string, string> | null | undefined} picked
 */
export function filterPickedHighlightLayers(highlights, picked) {
  const list = highlights ?? [];
  const ids = pickedLayerIds(picked);
  if (!ids.size) return list;
  return list.map((h) => {
    if (
      h?.strikeReplace === true ||
      h?.category === 'manual' ||
      h?.editPayload?.category === 'manual'
    ) {
      return h;
    }
    const layers = resolveOverlayChoiceLayers(h);
    const found = layers.find((layer) => ids.has(layer.id));
    if (!found) return h;
    return {
      ...h,
      overlayLayers: undefined,
      overlayReplace: found.overlayReplace,
    };
  });
}
