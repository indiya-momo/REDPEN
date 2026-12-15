/**
 * 맞춤법 탭 「띄어쓰기」 폴더 — 본(-아/-어) + 보조용언 아닌 경우 (맞춤법 제47항).
 *
 * 설계(2026-11-19 결정, 본조 탭에서 이관):
 * - 보조용언과 붙여 쓸 수 있는 것은 본용언이 -아/-어일 때뿐이다(한글 맞춤법 제47항).
 * - -다(가)·-(으)라·-(으)러·-(으)려·-지·-게·-고·-도록·-었다 같은 다른 연결 뒤에
 *   붙여 쓴 보조용언(먹지마·먹다보니·먹으러갔다·먹고버리다)은 「선택」이 아니라
 *   띄어쓰기 오류라서 본조 탭이 아니라 이 폴더에서 낸다.
 * - 판정은 본조와 같은 코드를 쓴다.
 *   연결형: `auxiliaryConnective.js` `classifyConnectiveBeforeAux`
 *   보조용언 onset: 시트 `bon-bojo-rules.json` 항목(`auxOnsetsForItem`)
 *   사전 한 단어(내다보다·들여다보다): `stdict-verb-forms.json`(`resolveSpaceRequiredLemma`)
 *   형태소: Kiwi(`analyzeLine`) — 본조와 같이 fail-closed
 * - 호출 지점만 다르다: 이 모듈은 페이지 텍스트를 직접 훑는 `findHits(text)`다.
 *   시트 규칙(본조 체크 on/off)과 상관없이 시트의 모든 보조용언 항목을 본다.
 *
 * 동기 `findHits`가 쓰는 사전·형태소는 검사 전에 `prepareNonAeoAuxSpacing`으로 채운다.
 * 사전 추출본이 아직 없으면 hit를 내지 않는다(사전 한 단어 오탐 방지).
 */
import { STEM_TAIL_BOUNDARY } from './compoundPatternCommon.js';
import {
  BON_BOJO_LONG_COMPOUND_SPLIT_ID,
  getBonBojoGroups,
  isBonBojoGateOnlyItem,
  isBonBojoLogicOnlyItem,
} from './bonBojoRules.js';
import {
  NON_AEO_ALLOW_GLUE_SURFACES,
  auxOnsetsForItem,
} from './auxiliaryNonAeoSpace.js';
import {
  NON_AEO_ENDINGS,
  classifyConnectiveBeforeAux,
} from './auxiliaryConnective.js';
import { auxiliaryBaseForm } from './auxiliaryDictSolid.js';
import {
  ensureStdictVerbFormsLoaded,
  resolveSpaceRequiredLemma,
  stdictVerbFormsLemmaCount,
} from './stdictVerbForms.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { warmAuxiliaryMorphCache } from './auxiliaryMorphFilter.js';

export const NON_AEO_AUX_SPACING_LABEL =
  '본(-아/-어) + 보조용언 아닌 경우 (47항)';
export const NON_AEO_AUX_SPACING_TIP =
  "「한글 맞춤법」 제47항: 보조용언은 본용언이 -아/-어일 때만 붙여 씀. ('들여다보다'처럼 한 단어인 경우는 잡지 않음)";

/**
 * '-다' + '가…'는 연결어미 -다가(먹다가·놀다간)와 겹친다. 보조 가다로 보지 않는다.
 * '놀다갔다'처럼 '가' 뒤에 다른 어미가 붙은 것만 후보로 둔다.
 * @type {ReadonlySet<string>}
 */
const DA_GA_CONNECTIVE_TAILS = new Set(['가', '가는', '간', '가도', '가요']);

const HANGUL_RUN = /[\uAC00-\uD7A3]+/g;
const LATIN_DIGIT = /[A-Za-z0-9]/;

/**
 * 어절만 보면 Kiwi가 「일라나는」을 나다로 쪼갠다. 뒤 한글 한 어절을 붙이면
 * 인명+는(NNP+JX)으로 본다.
 * @param {string} text
 * @param {number} wordStart
 * @param {number} wordEnd
 */
function morphContextWindow(text, wordStart, wordEnd) {
  const t = String(text ?? '');
  const word = t.slice(wordStart, wordEnd);
  if (!word) return word;
  let i = wordEnd;
  while (i < t.length && /[\s\n\r]/.test(t[i] ?? '')) i += 1;
  if (i >= t.length || !/[\uAC00-\uD7A3]/.test(t[i] ?? '')) return word;
  let j = i;
  while (j < t.length && /[\uAC00-\uD7A3]/.test(t[j] ?? '')) j += 1;
  return `${word} ${t.slice(i, j)}`;
}

/**
 * @param {{ end: number, index: number, morphSurface?: string, matchedText?: string }} c
 * @param {string} text
 */
function candidateMorphWindow(c, text) {
  const morphSurface = c.morphSurface ?? c.matchedText ?? '';
  const morphStart = c.morphSurface
    ? c.end - String(c.morphSurface).length
    : c.index;
  return morphContextWindow(text, morphStart, c.end) || morphSurface;
}

/** @type {{ onset: string, itemId: string }[] | null} */
let onsetIndexCache = null;

/** 테스트·시트 교체 후 */
export function clearNonAeoAuxSpacingCache() {
  onsetIndexCache = null;
}

/**
 * 시트의 보조용언 항목(게이트·로직 전용·3음절 칸 제외) onset → itemId. 긴 onset 우선.
 * 같은 onset이 두 항목에 있으면 먼저 나온 항목을 쓴다(기본형은 사전 질의에만 쓰임).
 */
export function listNonAeoAuxOnsets() {
  if (onsetIndexCache) return onsetIndexCache;
  /** @type {Map<string, string>} */
  const byOnset = new Map();
  for (const group of getBonBojoGroups()) {
    for (const item of group.items ?? []) {
      const id = String(item?.id ?? '').trim();
      if (
        !id ||
        isBonBojoGateOnlyItem(id) ||
        isBonBojoLogicOnlyItem(id) ||
        id === BON_BOJO_LONG_COMPOUND_SPLIT_ID
      ) {
        continue;
      }
      for (const onset of auxOnsetsForItem(id)) {
        if (onset && !byOnset.has(onset)) byOnset.set(onset, id);
      }
    }
  }
  onsetIndexCache = [...byOnset.entries()]
    .map(([onset, itemId]) => ({ onset, itemId }))
    .sort(
      (a, b) =>
        b.onset.length - a.onset.length || a.onset.localeCompare(b.onset, 'ko'),
    );
  return onsetIndexCache;
}

/**
 * 본용언 어절이 명시적 비아/어 연결어미로 끝나는가.
 * `classifyConnectiveBeforeAux`가 non-aeo여도 연결어미 꼴이 없으면(학교·사고) 후보가 아니다.
 * @param {string} head
 * @param {string} [auxItemId]
 */
export function hasExplicitNonAeoConnective(head, auxItemId = '') {
  const h = String(head ?? '');
  if (h.length < 2) return false;
  if (classifyConnectiveBeforeAux(h, auxItemId) !== 'non-aeo') return false;
  if (h.endsWith('라') || h.endsWith('러') || h.endsWith('려')) return true;
  return NON_AEO_ENDINGS.some((ending) => h.endsWith(ending));
}

/**
 * '서'로 끝나는 본용언 어절 — -아서/-어서(먹어서·해서)일 수도, 서다 계열 + -어(일어서·나서)일 수도 있다.
 * 글자만으로는 못 가르므로 후보로만 두고, 형태소에서 어미 '어서/아서'가 확인될 때만 잡는다.
 * @param {string} head
 */
export function isSeoEndingHead(head) {
  const h = String(head ?? '');
  return h.length >= 2 && h.endsWith('서');
}

/** @param {string} surface */
function isAllowGlueSurface(surface) {
  return NON_AEO_ALLOW_GLUE_SURFACES.some((key) => surface.includes(key));
}

/**
 * @param {string} text
 * @param {number} end
 */
function isTailBoundary(text, end) {
  const re = new RegExp(STEM_TAIL_BOUNDARY, 'y');
  re.lastIndex = end;
  return re.test(text);
}

/**
 * 형태소 확인 — 본용언 어미(E*)가 head 끝에서 끝나고, 그 자리에서 용언(VV/VX)이 시작해야 한다.
 * 먹지가(지/EC 가/JX)·바다보다(보다/JKB)·했다나(다나/EF)·다가가다(다가가/VV) 같은 것은 떨어진다.
 * 분석이 없으면 false(fail-closed, 본조 `pruneAuxiliaryFalseMorph`와 같음).
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {number} headLength
 * @param {{ requireSeoEnding?: boolean }} [opts] — '서' 어절: 끝 어미가 '아서/어서'여야 한다(일어서/VV+어/EC는 아님)
 */
export function isConfirmedNonAeoAuxMorph(analyzed, headLength, opts = {}) {
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return false;
  let endingEndsAtHead = false;
  for (const t of tokens) {
    const tag = String(t?.tag ?? '');
    const pos = Number(t?.position);
    const len = Number(t?.length);
    if (!Number.isFinite(pos)) continue;
    if (
      tag.startsWith('E') &&
      pos + (Number.isFinite(len) ? len : 0) === headLength &&
      (!opts.requireSeoEnding || String(t?.str ?? '').endsWith('서'))
    ) {
      endingEndsAtHead = true;
      continue;
    }
    if (pos === headLength && endingEndsAtHead) {
      const base = tag.split('-')[0];
      if (base === 'VV' || base === 'VX') return true;
    }
  }
  return false;
}

/** 차트 영문·숫자 줄(PDF 제어문자 포함) — 한글 soft-wrap 사이에 끼면 건너뛴다. */
const LATIN_ONLY_LINE =
  /^[\s\x00-\x1F0-9A-Za-z.,;:'"“”‘’`´\-–—_/\\()[\]%&@#+*=<>|!?·…°]*$/u;
const MAX_LATIN_SKIP_LINES = 6;

/**
 * 줄머리 soft-wrap 앞 1음절(의⏎존하려들기 → 의, 생⏎영문⏎존하려들기 → 생).
 * 형태소 확인은 줄 아래 조각만 쓰고, 표시·index만 잇는다.
 * @param {string} text
 * @param {number} start
 * @returns {{ prevStart: number, prev: string } | null}
 */
function softWrapPrevHangulChar(text, start) {
  if (!Number.isFinite(start) || start <= 0) return null;
  if (!/[\n\r]/.test(text[start - 1] ?? '')) return null;

  let cursor = start - 1;
  let skippedLatin = 0;
  while (cursor >= 0) {
    while (cursor >= 0 && /[\n\r]/.test(text[cursor] ?? '')) cursor -= 1;
    if (cursor < 0) return null;

    const lineEnd = cursor;
    while (cursor >= 0 && !/[\n\r]/.test(text[cursor] ?? '')) cursor -= 1;
    const line = text.slice(cursor + 1, lineEnd + 1);

    if (/[\uAC00-\uD7A3]/u.test(line)) {
      let i = lineEnd;
      while (i > cursor && !/[\uAC00-\uD7A3]/u.test(text[i] ?? '')) i -= 1;
      if (!/[\uAC00-\uD7A3]/u.test(text[i] ?? '')) return null;
      const after = text.slice(i + 1, lineEnd + 1);
      if (after && !/^\s*$/u.test(after)) return null;
      let j = i;
      while (j > cursor && /[\uAC00-\uD7A3]/u.test(text[j] ?? '')) j -= 1;
      if (i - j !== 1) return null;
      return { prevStart: i, prev: text[i] };
    }

    if (!LATIN_ONLY_LINE.test(line) || skippedLatin >= MAX_LATIN_SKIP_LINES) {
      return null;
    }
    skippedLatin += 1;
  }
  return null;
}

/**
 * 붙여 쓴 비아/어 + 보조용언 후보(형태소·사전 확인 전).
 * 한 어절에서 여러 자리가 걸리면 긴 본용언부터 둔다(먹다가보니 → 먹다가|보니 먼저).
 * @param {string} text
 * @returns {{ index: number, end: number, matchedText: string, suggestedText: string, head: string, itemId: string, requireSeoEnding?: boolean, morphSurface?: string, morphHeadLength?: number }[]}
 */
export function collectNonAeoAuxCandidates(text) {
  const t = String(text ?? '');
  /** @type {{ index: number, end: number, matchedText: string, suggestedText: string, head: string, itemId: string, requireSeoEnding?: boolean, morphSurface?: string, morphHeadLength?: number }[]} */
  const out = [];
  if (!t) return out;
  const onsets = listNonAeoAuxOnsets();
  if (!onsets.length) return out;

  HANGUL_RUN.lastIndex = 0;
  let m;
  while ((m = HANGUL_RUN.exec(t)) !== null) {
    const word = m[0];
    const start = m.index;
    const end = start + word.length;
    if (word.length < 3) continue;
    if (start > 0 && LATIN_DIGIT.test(t[start - 1])) continue;
    if (!isTailBoundary(t, end)) continue;
    if (isAllowGlueSurface(word)) continue;
    const softPrev = softWrapPrevHangulChar(t, start);

    for (let cut = word.length - 1; cut >= 2; cut -= 1) {
      const head = word.slice(0, cut);
      const tail = word.slice(cut);
      const hit = onsets.find(({ onset }) => tail.startsWith(onset));
      if (!hit) continue;
      const seoHead = isSeoEndingHead(head);
      if (!seoHead && !hasExplicitNonAeoConnective(head, hit.itemId)) continue;
      if (head.endsWith('다') && DA_GA_CONNECTIVE_TAILS.has(tail)) continue;
      // 「-서가」(체언+서가)·「-어지다」계는 제47항 비아/어 보조가 아님
      if (seoHead && tail === '가') continue;
      if (head.endsWith('게') && tail === '가') continue;
      if (/(?:어|아)지$/.test(head)) continue;
      const displayHead = softPrev ? `${softPrev.prev}${head}` : head;
      const displayWord = softPrev ? `${softPrev.prev}${word}` : word;
      out.push({
        index: softPrev ? softPrev.prevStart : start,
        end,
        matchedText: displayWord,
        suggestedText: `${displayHead} ${tail}`,
        head,
        itemId: hit.itemId,
        ...(seoHead ? { requireSeoEnding: true } : {}),
        ...(softPrev
          ? { morphSurface: word, morphHeadLength: head.length }
          : {}),
      });
    }
  }
  return out;
}

/**
 * 붙인 전체가 사전 한 단어인가(본조 `reclassifyNonAeoAuxInstances`와 같은 질의).
 * @param {string} head
 * @param {string} itemId
 * @param {string} surface
 */
export function isNonAeoAuxDictionaryWord(head, itemId, surface) {
  const aux = auxiliaryBaseForm(itemId);
  const lemma = head && aux ? `${head}${aux}` : '';
  return Boolean(resolveSpaceRequiredLemma(lemma, surface));
}

/**
 * @param {string} text
 * @param {{
 *   analyze?: (text: string) => ({ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null),
 *   requireDictionary?: boolean,
 * }} [opts]
 * @returns {{ index: number, matchedText: string, suggestedText: string }[]}
 */
export function findNonAeoAuxSpacingHits(text, opts = {}) {
  // 사전 추출본이 없으면 내다보다 같은 한 단어를 잘못 띄우라고 할 수 있어 내지 않는다.
  if (opts.requireDictionary !== false && stdictVerbFormsLemmaCount() === 0) {
    return [];
  }
  const analyze = opts.analyze ?? analyzeLine;
  /** @type {{ index: number, matchedText: string, suggestedText: string }[]} */
  const hits = [];
  /** @type {Set<number>} */
  const doneWords = new Set();
  for (const c of collectNonAeoAuxCandidates(text)) {
    if (doneWords.has(c.index)) continue;
    // 줄바꿈으로 갈린 어절(올⏎려다보고)은 이은 표면(올려다보고)으로도 사전을 본다.
    const joinedHead = String(c.suggestedText ?? '').split(/\s+/)[0] ?? '';
    if (
      isNonAeoAuxDictionaryWord(
        c.head,
        c.itemId,
        c.morphSurface ?? c.matchedText,
      ) ||
      (joinedHead !== c.head &&
        isNonAeoAuxDictionaryWord(joinedHead, c.itemId, c.matchedText))
    ) {
      // 사전 한 단어면 어절 전체를 건너뛴다(본조 탭 solid 처리가 맡음).
      doneWords.add(c.index);
      continue;
    }
    const morphHeadLength = c.morphHeadLength ?? c.head.length;
    const morphWindow = candidateMorphWindow(c, text);
    let analyzed = null;
    try {
      analyzed = analyze(morphWindow);
    } catch {
      analyzed = null;
    }
    if (
      !isConfirmedNonAeoAuxMorph(analyzed, morphHeadLength, {
        requireSeoEnding: Boolean(c.requireSeoEnding),
      })
    ) {
      continue;
    }
    doneWords.add(c.index);
    hits.push({
      index: c.index,
      matchedText: c.matchedText,
      suggestedText: c.suggestedText,
    });
  }
  return hits;
}

/**
 * 맞춤법 검사 전에 사전 추출본·형태소 캐시를 채운다. 실패해도 throw하지 않는다.
 * @param {readonly { text?: string }[]} pageTexts
 * @param {{
 *   bootKiwi?: () => Promise<unknown>,
 *   fetchImpl?: typeof fetch,
 *   morphPrefetchMaxMs?: number,
 * }} [opts]
 */
export async function prepareNonAeoAuxSpacing(pageTexts, opts = {}) {
  try {
    await ensureStdictVerbFormsLoaded({ fetchImpl: opts.fetchImpl });
  } catch {
    /* findHits가 빈 결과로 처리 */
  }
  try {
    if (opts.bootKiwi) await opts.bootKiwi();
  } catch {
    /* 서버 prefetch로 */
  }
  try {
    const instances = [];
    for (const page of pageTexts ?? []) {
      const pageText = String(page?.text ?? '');
      for (const c of collectNonAeoAuxCandidates(pageText)) {
        const window = candidateMorphWindow(c, pageText);
        instances.push({ matchedText: window });
        const surface = c.morphSurface ?? c.matchedText;
        if (surface && surface !== window) {
          instances.push({ matchedText: surface });
        }
      }
    }
    if (instances.length) {
      await warmAuxiliaryMorphCache(
        [{ patternKind: 'auxiliary-verb', instances }],
        { morphPrefetchMaxMs: opts.morphPrefetchMaxMs },
      );
    }
  } catch {
    /* fail-closed */
  }
}
