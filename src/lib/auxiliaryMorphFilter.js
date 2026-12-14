/**
 * 본조 2차 — 시트·regex로 후보를 잡은 뒤, 형태소로 **용언이 확인된 것만** 남긴다.
 * 1차 찾기는 그대로. 분석이 있으면 용언이 아닌 것만 버린다.
 * 분석이 없으면 1차를 유지한다(없으면 ④가 통째로 0이 된다).
 * 가·이(명사+조사 오탐)만 예외 — 토큰이 없어도 버린다.
 */

import {
  bonBojoDisplayLabelForItem,
  bonBojoItemIdForTail,
  bonBojoListItem,
} from './bonBojoRules.js';
import { analyzeLine } from './kiwiMorph/analyze.js';
import { fillMorphRemoteCache } from './kiwiMorph/fillRemoteCache.js';
import { noteEmptyMorphTokens } from './kiwiMorph/morphConnectionGate.js';
import { isJosaTag } from './kiwiMorph/tokens.js';
import { isAuxiliaryFragmentMatch } from './auxiliaryVerbPattern.js';
import {
  lookupStdictPosHits,
  stdictPosIndexBareKeyCount,
} from './stdictPosIndex.js';
import { isSpaceRequiredCompoundLemma } from './stdictVerbForms.js';

const HANGUL_SYLLABLE = /[\uAC00-\uD7A3]/;
const SPACE_NOT_BREAK = /[ \t\u00A0\u3000]/;
const STDICT_VERB_POS = new Set(['동사', '형용사', '보조 동사', '보조 형용사']);

/** @param {string | undefined} tag */
function tagBase(tag) {
  return String(tag ?? '').split('-')[0];
}

/** @param {string | undefined} tag */
function isNounTag(tag) {
  const base = tagBase(tag);
  return base === 'NNG' || base === 'NNP' || base === 'NNB';
}

/**
 * 본용언·보조용언 — 보조 결합 후보로 인정.
 * VA만(어두운)·VCP만(아들인)은 제외. VA/VCP 앞에 있어도 VV/VX/XSV가 있으면 통과.
 */
function isAuxiliaryPredicateTag(tag) {
  const base = tagBase(tag);
  return base === 'VV' || base === 'VX' || base === 'XSV';
}

/**
 * @param {{ bonBojoItemId?: string, label?: string, groupDisplayLabel?: string } | null | undefined} group
 */
export function isDeuldaAuxiliaryGroup(group) {
  if (group?.bonBojoItemId === 'verb-delda') return true;
  const label = `${group?.groupDisplayLabel ?? ''} ${group?.label ?? ''}`;
  return /\+\s*들다/.test(label);
}

/**
 * 보조 기본형이 주격·보조사와 동형 — 분석이 비면 명사+조사 1차가 남는다.
 * @param {string | undefined} lemma
 */
export function isNounJosaRiskAuxLemma(lemma) {
  const aux = String(lemma ?? '').trim();
  return aux === '가' || aux === '이';
}

/** @param {string | undefined} tag */
function isCheonTag(tag) {
  const base = tagBase(tag);
  return (
    base === 'NNG' ||
    base === 'NNP' ||
    base === 'NNB' ||
    base === 'NP' ||
    base === 'NR'
  );
}

/**
 * 행의 보조용언 기본형. 시트 label(가·들·버리·보…).
 * @param {{ bonBojoItemId?: string } | null | undefined} group
 */
export function auxiliaryLemmaFromGroup(group) {
  if (group?.auxSplitLongCompound) return '';
  const id = String(group?.bonBojoItemId ?? '').trim();
  if (!id) return '';
  return String(bonBojoListItem(id)?.primaryTail ?? '').trim();
}

/**
 * @param {{ position?: number, length?: number } | null | undefined} token
 */
function hasCharPos(token) {
  const pos = Number(token?.position);
  const len = Number(token?.length);
  return Number.isFinite(pos) && Number.isFinite(len) && len > 0;
}

/**
 * 기본형 토큰 뒤에, 같은 어절 안에서 또 용언이 시작하면 더 긴 말이다(가진 → 가+지).
 * 공백 다음 어절의 용언(가 버렸다, 가지 않는다)은 여기 넣지 않는다.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {number} headIdx
 */
function laterVerbInSameEojeol(tokens, headIdx) {
  const head = tokens[headIdx];
  if (!hasCharPos(head)) return false;
  let cursor = Number(head.position) + Number(head.length);
  for (let i = headIdx + 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!hasCharPos(token)) continue;
    const pos = Number(token.position);
    if (pos > cursor) return false;
    if (isAuxiliaryPredicateTag(token.tag)) return true;
    cursor = Math.max(cursor, pos + Number(token.length));
  }
  return false;
}

const AEO_ENDING = new Set(['아', '어', '여']);
const SURFACE_GAP = /[\s\u00A0\u200B\uFEFF]/u;
/** 줄바꿈 뒤 1음절 어미만 이음 — 끌어내⏎는 · 일어나⏎고 */
const NEXT_SOFT_ENDING = /^[는은이가을를도만과와다가고며면]$/u;
/** 문장 끝 부호 — 이 뒤로는 다음 줄 첫 글자를 잇지 않음 */
const SENTENCE_END_PUNCT = /[.。!?！？…‥]/u;
const TRAILING_CLOSER = /["'“”‘’」』）\]〉》]/u;

/**
 * `breakAt` 직전(닫는 따옴표·괄호 무시)이 마침표 등 문장부호이면 true.
 * @param {string} text
 * @param {number} breakAt
 */
function lineEndsWithSentencePunct(text, breakAt) {
  let i = breakAt - 1;
  while (i >= 0 && TRAILING_CLOSER.test(text[i] ?? '')) i -= 1;
  return i >= 0 && SENTENCE_END_PUNCT.test(text[i] ?? '');
}

/**
 * 줄바꿈 뒤 한글 어절이 어미 1음절뿐이면 그 끝 index, 아니면 -1.
 * 알아볼⏎다양한 처럼 다음 어절이 온전하면 잇지 않는다.
 * @param {string} text
 * @param {number} afterBreak
 */
function nextSoftEndingEnd(text, afterBreak) {
  let j = afterBreak;
  while (j < text.length && /[\n\r]/.test(text[j] ?? '')) j += 1;
  const nextCh = text[j] ?? '';
  if (!NEXT_SOFT_ENDING.test(nextCh)) return -1;
  let k = j + 1;
  while (k < text.length && HANGUL_SYLLABLE.test(text[k] ?? '')) k += 1;
  if (k !== j + 1) return -1;
  return k;
}

/**
 * 아·어·여 연결어미 바로 다음 토큰이 그 기본형(VV·VX·XSV)인가.
 * 같은 어절에 용언이 더 있으면 기본형이 아니다(가진 → 가+지).
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} lemma
 */
function aeoLinkedLemma(tokens, lemma) {
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const token = tokens[i];
    if (tagBase(token?.tag) !== 'EC') continue;
    if (!AEO_ENDING.has(String(token?.str ?? ''))) continue;
    const next = tokens[i + 1];
    if (!isAuxiliaryPredicateTag(next?.tag)) continue;
    if (String(next?.str ?? '') !== lemma) continue;
    if (laterVerbInSameEojeol(tokens, i + 1)) continue;
    return true;
  }
  return false;
}

/**
 * @param {string | undefined} surface
 * @param {{ str?: string, position?: number, length?: number }[]} tokens
 */
function surfaceHasSpace(surface, tokens) {
  if (surface != null && surface !== '') return SURFACE_GAP.test(String(surface));
  let prevEnd = null;
  let sawPos = false;
  for (const token of tokens) {
    if (!hasCharPos(token)) continue;
    sawPos = true;
    const pos = Number(token.position);
    if (prevEnd != null && pos > prevEnd) return true;
    prevEnd = Math.max(prevEnd ?? 0, pos + Number(token.length));
  }
  if (sawPos) return false;
  return tokens.some((token) => SURFACE_GAP.test(String(token?.str ?? '')));
}

/**
 * 붙임 기본형 토큰 바로 뒤에 다른 보조용언(EC + VX)이 이어지는 위치.
 * 「돌아가보자」의 가 뒤 어/EC+보/VX.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {number} index
 */
function linkedAuxIndexAfter(tokens, index) {
  const ec = tokens[index + 1];
  const vx = tokens[index + 2];
  if (tagBase(ec?.tag) !== 'EC') return -1;
  if (tagBase(vx?.tag) !== 'VX') return -1;
  return index + 2;
}

/**
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 * @param {number} index
 */
function tokenEndsWithLemma(tokens, lemma, index) {
  const token = tokens[index];
  const base = tagBase(token?.tag);
  if (base !== 'VV' && base !== 'VX') return false;
  const str = String(token?.str ?? '');
  return Boolean(str) && str.endsWith(lemma);
}

/**
 * 공백 없는 붙임에서, 기본형으로 끝나는 VV·VX.
 * 그 뒤에 EC+VX가 더 있으면 앞쪽 행이 아니다.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 */
function gluedLemmaToken(tokens, lemma) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (!tokenEndsWithLemma(tokens, lemma, i)) continue;
    if (linkedAuxIndexAfter(tokens, i) >= 0) continue;
    return true;
  }
  return false;
}

/**
 * (나)로 맞을 뻔한 앞쪽 행 뒤에 붙은 보조용언 기본형.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {string} lemma
 */
function laterAuxLemmaAfterGlued(tokens, lemma) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (!tokenEndsWithLemma(tokens, lemma, i)) continue;
    const vx = linkedAuxIndexAfter(tokens, i);
    if (vx < 0) continue;
    return String(tokens[vx]?.str ?? '').trim();
  }
  return '';
}

/**
 * 뒤쪽 행으로 옮길 때 맞출 형태소 VV·VX 기본형.
 * 연결 EC가 앞 기본형과 글자 위치가 겹치면(가진→가+어+지) 앞·뒤를 이은 말(가지).
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} laterLemma
 */
function morphAuxiliaryLemmaForRemap(tokens, laterLemma) {
  const stem = String(laterLemma ?? '').trim();
  if (!stem) return '';
  for (let h = 0; h < tokens.length; h += 1) {
    const laterIdx = linkedAuxIndexAfter(tokens, h);
    if (laterIdx < 0) continue;
    if (String(tokens[laterIdx]?.str ?? '') !== stem) continue;
    const head = tokens[h];
    const ec = tokens[h + 1];
    // EC가 앞 기본형과 같은 글자 위치에서 시작하면(가진→가+어+지) 이어 붙인다.
    // 돌아가보자처럼 EC가 앞 말 안쪽에만 겹치는 경우는 뒤 기본형 그대로.
    if (
      hasCharPos(head) &&
      hasCharPos(ec) &&
      Number(ec.position) <= Number(head.position)
    ) {
      return `${String(head.str ?? '')}${stem}`;
    }
    return stem;
  }
  return stem;
}

/**
 * 다시 정한 본조 항목 기본형이 형태소 VV·VX 기본형과 같은지.
 * @param {string | undefined} itemId
 * @param {string} morphLemma
 */
function remappedItemMatchesMorphLemma(itemId, morphLemma) {
  const stem = String(morphLemma ?? '').trim();
  if (!stem || !itemId) return false;
  const item = bonBojoListItem(itemId);
  if (!item) return false;
  if (String(item.primaryTail ?? '').trim() === stem) return true;
  return (item.variantTails ?? []).some((t) => String(t ?? '').trim() === stem);
}

/**
 * 위치 없는 대역 분석. 실 Kiwi(위치 있음)에는 쓰지 않는다.
 * @param {{ str?: string, tag?: string, position?: number, length?: number }[]} tokens
 * @param {string} lemma
 */
function positionlessLemma(tokens, lemma) {
  if (tokens.some((token) => hasCharPos(token))) return false;
  const preds = tokens.filter((token) => isAuxiliaryPredicateTag(token?.tag));
  if (preds.length === 1 && String(preds[0]?.str ?? '').includes(lemma)) return true;
  return preds.some((token) => {
    const str = String(token?.str ?? '');
    return str === lemma || str.startsWith(lemma) || str.endsWith(lemma);
  });
}

/**
 * (가) 아·어·여 바로 다음이 그 기본형(VV·VX·XSV)이거나
 * (나) 공백 없는 붙임이고 그 기본형으로 끝나는 VV·VX가 있으면 인정.
 * 기본형이 없으면 품사만 본다. 둘 다 아니면 제외.
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} [lemma]
 * @param {string} [surface]
 * @returns {boolean | null} true=인정, false=비용언, null=판단 불가
 */
export function isConfirmedAuxiliaryMorph(analyzed, lemma, surface) {
  if (!analyzed) return null;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length) return null;
  const stem = String(lemma ?? '').trim();
  if (!stem) return tokens.some((t) => isAuxiliaryPredicateTag(t.tag));
  if (aeoLinkedLemma(tokens, stem)) return true;
  if (!surfaceHasSpace(surface, tokens) && gluedLemmaToken(tokens, stem)) return true;
  if (positionlessLemma(tokens, stem)) return true;
  return false;
}

/**
 * 연결어미 앞 본용언 토큰.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {number} ecIndex
 */
function mainPredicateBeforeEc(tokens, ecIndex) {
  for (let i = ecIndex - 1; i >= 0; i -= 1) {
    const base = tagBase(tokens[i]?.tag);
    if (
      base === 'VV' ||
      base === 'VA' ||
      base === 'VX' ||
      base === 'XSV' ||
      base === 'XSA'
    ) {
      return tokens[i];
    }
  }
  return null;
}

/**
 * 동음 활용 닫힌 목록 — (앞조각, 보조기본형) → 본용언 어간.
 * 들어+가/오 → 들 (듣 아님). 들어+보/주 → 듣 유지.
 * 자아+내 → 잣. 불어+나 → 붇. 나아+가 → 나.
 * @type {ReadonlyArray<{ head: string, aux: string, stem: string }>}
 */
const HOMONYM_MAIN_STEMS = Object.freeze([
  { head: '들어', aux: '가', stem: '들' },
  { head: '들어', aux: '오', stem: '들' },
  { head: '들어', aux: '보', stem: '듣' },
  { head: '들어', aux: '주', stem: '듣' },
  { head: '나아', aux: '가', stem: '나' },
  { head: '자아', aux: '내', stem: '잣' },
  { head: '불어', aux: '나', stem: '붇' },
  // 쌓 — Kiwi가 단독 어간을 싸로 바꿔 싸다로 나감
  { head: '쌓아', aux: '', stem: '쌓' },
]);

/**
 * @param {string} head
 * @param {string} stem
 * @param {string} auxLemma
 */
function refineMainStemForAux(head, stem, auxLemma) {
  const h = String(head ?? '');
  const s = String(stem ?? '');
  const aux = String(auxLemma ?? '');
  for (const row of HOMONYM_MAIN_STEMS) {
    if (row.head !== h) continue;
    if (row.aux && row.aux !== aux) continue;
    return row.stem;
  }
  return s;
}


/**
 * 어간 조각 → 원형(…다).
 * 살펴·빌려처럼 연결이 음절에 녹은 말은 다시 분석해 살피다·빌리다를 얻는다.
 * @param {string} head
 * @param {typeof analyzeLine} [analyze]
 * @param {string} [auxLemma]
 */
function headToMainLemma(head, analyze = analyzeLine, auxLemma = '') {
  const h = String(head ?? '').trim();
  if (!h) return '';
  try {
    const tokens = analyze(h)?.tokens ?? [];
    for (let i = 0; i < tokens.length; i += 1) {
      const base = tagBase(tokens[i]?.tag);
      if (
        base !== 'VV' &&
        base !== 'VA' &&
        base !== 'VX' &&
        base !== 'XSV' &&
        base !== 'XSA'
      ) {
        continue;
      }
      let stem = String(tokens[i]?.str ?? '').trim();
      if (!stem) continue;
      stem = refineMainStemForAux(h, stem, auxLemma);
      const next = tokens[i + 1];
      if (
        next &&
        tagBase(next.tag) === 'EC' &&
        AEO_ENDING.has(String(next.str ?? ''))
      ) {
        return `${stem}다`;
      }
      // 토큰이 head 전체면 융합 표기 — 아래 연결음절 fallback
      if (stem === h || String(tokens[i]?.str ?? '') === h) break;
      return `${stem}다`;
    }
  } catch {
    /* analyze 실패 시 fallback */
  }
  if (h.endsWith('다')) return h;
  if (h.length >= 2 && AEO_ENDING.has(h.slice(-1))) {
    return `${h.slice(0, -1)}다`;
  }
  return `${h}다`;
}

const HANGUL_BASE = 0xac00;
/** 줄어든 모음 → 어간 끝 모음 (려→리, 겨→기, 워→우, 와→오, 해→하) */
const CONTRACTED_VOWEL = new Map([
  [6, 20], // ㅕ→ㅣ
  [14, 13], // ㅝ→ㅜ
  [9, 8], // ㅘ→ㅗ
  [1, 0], // ㅐ→ㅏ
  [10, 11], // ㅙ→ㅚ
]);
/** 불규칙 어간 — 표면 어간과 기본형이 달라 덮어쓰지 않는다(들어=듣, 지어=짓). */
const IRREGULAR_MAIN_STEMS = new Set([
  '듣', '걷', '묻', '싣', '깨닫', '붇', '일컫', '긷', '엿듣', '캐묻',
  '짓', '잇', '긋', '낫', '붓', '젓',
]);

/**
 * -아/-어 연결형 표면(날려·달아·숨겨·다잡아) → 어간 후보.
 * @param {string} seg
 */
function stemFromAeoSurface(seg) {
  const h = String(seg ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
  if (h.length < 1) return '';
  const last = h.charCodeAt(h.length - 1) - HANGUL_BASE;
  const ini = Math.floor(last / 588);
  const vow = Math.floor((last % 588) / 28);
  const fin = last % 28;
  if (fin !== 0) return '';
  if (ini === 11 && (vow === 0 || vow === 4) && h.length >= 2) {
    return h.slice(0, -1); // 아·어
  }
  const to = CONTRACTED_VOWEL.get(vow);
  if (to != null) {
    return h.slice(0, -1) + String.fromCharCode(HANGUL_BASE + ini * 588 + to * 28);
  }
  // 르 불규칙: 올라→오르, 굴러→구르, 따라→따르, 다다라→다다르
  if (ini === 5 && (vow === 0 || vow === 4) && h.length >= 2) {
    const prev = h.charCodeAt(h.length - 2) - HANGUL_BASE;
    const prevFin = prev % 28;
    if (prevFin === 8) {
      const stripped = String.fromCharCode(
        HANGUL_BASE + Math.floor(prev / 588) * 588 + Math.floor((prev % 588) / 28) * 28,
      );
      return h.slice(0, -2) + stripped + '르';
    }
    if (prevFin === 0) {
      return h.slice(0, -1) + '르';
    }
  }
  return '';
}

/**
 * 분석기가 낸 본용언 기본형이 표면과 어긋나면(날려→나다, 달아→닫다, 숨겨→숨다, 다잡아→잡다)
 * 표면에서 복원한 어간이 사전 용언일 때 그것으로 바꾼다. 어간이 짧아지는 쪽(따라→따다)과 불규칙은 두고 간다.
 * @param {string} seg
 * @param {string} analyzedMain
 */
function surfaceMainLemma(seg, analyzedMain) {
  const main = String(analyzedMain ?? '');
  if (!main.endsWith('다') || stdictPosIndexBareKeyCount() === 0) return main;
  const analyzedStem = main.slice(0, -1);
  if (IRREGULAR_MAIN_STEMS.has(analyzedStem)) return main;
  const cand = stemFromAeoSurface(seg);
  if (!cand || cand === analyzedStem || cand.length < analyzedStem.length) {
    return main;
  }
  const isPred = lookupStdictPosHits(`${cand}다`).some((hit) => {
    const pos = String(hit?.pos ?? '');
    return pos.includes('동사') || pos.includes('형용사');
  });
  return isPred ? `${cand}다` : main;
}

/**
 * 명사·어근·접미사 + 하/되 등 → 생각하다·토큰화되다.
 * @param {{ str?: string, tag?: string }[]} tokens
 * @param {number} predIdx
 */
function composeNounVerbalMain(tokens, predIdx) {
  const pred = tokens[predIdx];
  const predStr = String(pred?.str ?? '').trim();
  const predBase = tagBase(pred?.tag);
  if (predStr !== '하' && predStr !== '되' && predBase !== 'XSV' && predBase !== 'XSA') {
    return '';
  }
  let start = predIdx;
  for (let i = predIdx - 1; i >= 0; i -= 1) {
    const base = tagBase(tokens[i]?.tag);
    if (base === 'NNG' || base === 'NNP' || base === 'XR' || base === 'XSN') {
      start = i;
      continue;
    }
    break;
  }
  if (start >= predIdx) return '';
  let main = '';
  for (let i = start; i <= predIdx; i += 1) {
    main += String(tokens[i]?.str ?? '');
  }
  if (!main) return '';
  return main.endsWith('다') ? main : `${main}다`;
}

/**
 * …져 있다 → …지다 (능숙해지다·숨겨지다).
 * @param {string} surface
 */
function mainJiBeforeItda(surface) {
  const hangul = String(surface ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
  const at = hangul.indexOf('있');
  if (at <= 0) return '';
  const before = hangul.slice(0, at);
  if (before.endsWith('져')) return `${before.slice(0, -1)}지다`;
  return '';
}

/**
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 * @param {string} [lemma]
 * @param {string} [surface]
 * @param {{ analyze?: typeof analyzeLine }} [opts]
 * @returns {{ main: string, pair: string, status: '확인' | '본용언 없음' | '분석 없음' }}
 */
export function splitBonBojoMorph(analyzed, lemma, surface, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  const stem = String(lemma ?? '').trim();
  const pair = stem ? `${stem}다` : '';
  let working = analyzed;
  let splitSurface = surface;
  // 붙임 표면 분석이 비면(캐시 미스) 보조 앞 띄움 재분석 — 띄움 쪽이 캐시에 있는 경우가 많다.
  if ((!working || !(working.tokens ?? []).length) && stem) {
    const spaced = spaceBeforeAuxStem(surface, stem);
    if (spaced) {
      try {
        const re = analyze(spaced);
        if (re?.tokens?.length) {
          working = re;
          splitSurface = spaced;
        }
      } catch {
        /* 아래 분석 없음 */
      }
    }
  }
  if (!working) {
    noteEmptyMorphTokens();
    return { main: '', pair: '', status: '분석 없음' };
  }
  if (stem && needsSpacedReanalyze(working)) {
    const spaced = spaceBeforeAuxStem(surface, stem);
    if (spaced) {
      try {
        const re = analyze(spaced);
        if (re?.tokens?.length) {
          working = re;
          splitSurface = spaced;
        }
      } catch {
        /* 원 분석 유지 */
      }
    }
  }
  const tokens = working.tokens ?? [];
  if (!tokens.length) return { main: '', pair: '', status: '분석 없음' };

  const confirmed = isConfirmedAuxiliaryMorph(working, lemma, splitSurface);
  if (confirmed === null) return { main: '', pair: '', status: '분석 없음' };

  // 동음 닫힌 목록 — 표면이 head로 시작하고 보조가 맞으면 형태소보다 우선.
  // (들어오다의 「온」처럼 보조 음절이 활용에 녹아도 startsWith(들어)로 잡음)
  // aux '' 행(쌓아)은 보조 종류와 무관하게 본용언만 고친다.
  if (stem) {
    const hangul = String(splitSurface ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
    for (const row of HOMONYM_MAIN_STEMS) {
      if (!hangul.startsWith(row.head)) continue;
      if (row.aux && row.aux !== stem) continue;
      return { main: `${row.stem}다`, pair, status: '확인' };
    }
  }

  if (confirmed !== true) {
    return { main: '', pair, status: stem ? '본용언 없음' : '분석 없음' };
  }
  if (!stem) return { main: '', pair: '', status: '본용언 없음' };

  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (tagBase(tokens[i]?.tag) !== 'EC') continue;
    if (!AEO_ENDING.has(String(tokens[i]?.str ?? ''))) continue;
    const next = tokens[i + 1];
    if (!isAuxiliaryPredicateTag(next?.tag)) continue;
    if (String(next?.str ?? '') !== stem) continue;
    if (laterVerbInSameEojeol(tokens, i + 1)) continue;

    // …져 있다 → 능숙해지다·숨겨지다 + 있다
    if (stem === '있') {
      const jiMain = mainJiBeforeItda(splitSurface);
      if (jiMain) return { main: jiMain, pair, status: '확인' };
    }

    const mainTok = mainPredicateBeforeEc(tokens, i);
    const mainIdx = mainTok
      ? tokens.findIndex((t) => t === mainTok)
      : -1;
    const mainStr = String(mainTok?.str ?? '').trim();
    if (!mainStr) return { main: '', pair, status: '본용언 없음' };

    if (mainIdx >= 0) {
      const nounVerbal = composeNounVerbalMain(tokens, mainIdx);
      if (nounVerbal) return { main: nounVerbal, pair, status: '확인' };
    }

    const ecTok = tokens[i];
    const segEnd =
      Number(ecTok?.position) + Math.max(Number(ecTok?.length) || 0, 1);
    const mainPos = Number(mainTok?.position);
    let segText = '';
    if (Number.isFinite(segEnd) && Number.isFinite(mainPos)) {
      const before = String(splitSurface ?? '').slice(0, mainPos);
      const wsAt = Math.max(before.lastIndexOf(' '), before.lastIndexOf('\n'));
      segText = String(splitSurface ?? '').slice(wsAt + 1, segEnd);
    }
    return {
      main: surfaceMainLemma(segText, headToMainLemma(mainStr, analyze, stem)),
      pair,
      status: '확인',
    };
  }

  if (!surfaceHasSpace(splitSurface, tokens)) {
    for (let i = 0; i < tokens.length; i += 1) {
      if (!tokenEndsWithLemma(tokens, stem, i)) continue;
      if (linkedAuxIndexAfter(tokens, i) >= 0) continue;
      const str = String(tokens[i]?.str ?? '');
      const head = str.slice(0, Math.max(0, str.length - stem.length));
      const main = surfaceMainLemma(head, headToMainLemma(head, analyze, stem));
      if (!main || main === '다') {
        return { main: '', pair, status: '본용언 없음' };
      }
      return { main, pair, status: '확인' };
    }
  }

  return { main: '', pair, status: '본용언 없음' };
}

/**
 * 수정안 뒷절(본·준다·왔다) → 보조 어간. 한 음절 활용(본≠보)도 닫힌 목록으로.
 * @param {string} hangul
 */
function auxStemFromSuggestedTail(hangul) {
  const h = String(hangul ?? '');
  if (!h) return '';
  /** @type {ReadonlyArray<[string, string]>} */
  const rows = [
    ['버리', '버리'],
    ['나가', '나가'],
    ['보', '보'],
    ['본', '보'],
    ['봐', '보'],
    ['주', '주'],
    ['준', '주'],
    ['줘', '주'],
    ['가', '가'],
    ['간', '가'],
    ['오', '오'],
    ['온', '오'],
    ['왔', '오'],
    ['와', '오'],
    ['내', '내'],
    ['낸', '내'],
    ['두', '두'],
    ['둔', '두'],
    ['놓', '놓'],
    ['있', '있'],
    ['나', '나'],
    ['난', '나'],
  ];
  for (const [onset, stem] of rows) {
    if (h.startsWith(onset)) return stem;
  }
  return '';
}

/**
 * 표면·수정안 분석에서 EC 다음 보조 어간.
 * @param {string} text
 * @param {typeof analyzeLine} analyze
 */
function auxStemFromAnalyzedText(text, analyze) {
  const surface = String(text ?? '').trim();
  if (!surface) return '';
  try {
    const tokens = analyze(surface)?.tokens ?? [];
    for (let i = 0; i < tokens.length - 1; i += 1) {
      if (tagBase(tokens[i]?.tag) !== 'EC') continue;
      if (!AEO_ENDING.has(String(tokens[i]?.str ?? ''))) continue;
      const next = tokens[i + 1];
      if (isAuxiliaryPredicateTag(next?.tag)) {
        return String(next?.str ?? '').trim();
      }
    }
  } catch {
    /* ignore */
  }
  return '';
}

/**
 * 3음절 복합어 칸 — 수정안 「생각해 본」에서 보조 어간.
 * 본·준다처럼 활용 한 음절은 startsWith('보')가 안 되므로 형태소·닫힌 목록을 쓴다.
 * @param {{ suggestedText?: string, matchedText?: string }} inst
 * @param {typeof analyzeLine} analyze
 */
function lemmaFromLongCompoundInst(inst, analyze) {
  const sug = String(inst?.suggestedText ?? '').trim();
  const matched = String(inst?.matchedText ?? '').trim();
  const fromMorph =
    auxStemFromAnalyzedText(matched, analyze) ||
    auxStemFromAnalyzedText(sug, analyze);
  if (fromMorph) return fromMorph;
  const parts = sug.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const hangul = parts[parts.length - 1].replace(/[^\uAC00-\uD7A3]/g, '');
    const stem = auxStemFromSuggestedTail(hangul);
    if (stem) return stem;
  }
  return '';
}

/**
 * Kiwi가 「생각해보면」을 NNP 한 토큰으로 묶을 때, 아·어·여·해 뒤에 공백을 넣어 다시 본다.
 * @param {string} surface
 * @param {string} lemma
 */
function spaceBeforeAuxStem(surface, lemma) {
  const hangul = String(surface ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
  const stem = String(lemma ?? '').trim();
  if (!hangul || !stem || SURFACE_GAP.test(String(surface ?? ''))) return '';
  const stem0 = stem[0];
  for (let i = 0; i < hangul.length - 1; i += 1) {
    if (!'아어여해'.includes(hangul[i])) continue;
    if (!hangul.slice(i + 1).startsWith(stem0)) continue;
    return `${hangul.slice(0, i + 1)} ${hangul.slice(i + 1)}`;
  }
  return '';
}

/**
 * 분석이 체언 한 토큰(또는 체언+가)으로만 나오면 보조 앞 공백 재분석이 필요한지.
 * @param {{ tokens?: { str?: string, tag?: string }[] } | null} analyzed
 */
function needsSpacedReanalyze(analyzed) {
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return true;
  if (tokens.length === 1) {
    const base = tagBase(tokens[0]?.tag);
    return base === 'NNP' || base === 'NNG' || base === 'MAG';
  }
  if (tokens.length === 2) {
    const b0 = tagBase(tokens[0]?.tag);
    return (b0 === 'NNP' || b0 === 'NNG') && String(tokens[1]?.str ?? '') === '가';
  }
  return false;
}

/**
 * 보조용언 「-어하다」는 형용사 뒤에만 온다(슬퍼하다). 동사 뒤 하다(따라 해)는 보조용언이 아니다.
 * @param {{ main: string, pair: string, status: string }} split
 */
function isVerbPlusHadaFalsePositive(split) {
  if (split?.status !== '확인' || split?.pair !== '하다') return false;
  if (stdictPosIndexBareKeyCount() === 0) return false;
  const hits = lookupStdictPosHits(String(split.main ?? ''));
  if (!hits.length) return false;
  return !hits.some((hit) => String(hit?.pos ?? '').includes('형용사'));
}

/**
 * 원형이 빈 체언+조사 오탐만 ④에서 뺀다.
 * 가·이는 토큰이 없어도 빼고, 그 밖은 조사 태그일 때만.
 * @param {object} inst
 * @param {{ auxSplitLongCompound?: boolean } | null | undefined} group
 * @param {{ tokens?: { str?: string, tag?: string }[] } | null} analyzed
 * @param {string} lemma
 */
function shouldDropEmptyPairFalsePositive(inst, group, analyzed, lemma) {
  if (group?.auxSplitLongCompound) return false;
  if (String(inst?.auxMainLemma ?? '').trim()) return false;
  const status = String(inst?.auxPairStatus ?? '');
  const aux = String(lemma ?? '').trim();
  if (!aux) return false;
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) {
    return (
      isNounJosaRiskAuxLemma(aux) &&
      (status === '본용언 없음' || status === '분석 없음')
    );
  }
  if (status !== '본용언 없음') return false;
  if (!isCheonTag(tokens[0]?.tag)) return false;
  if (String(tokens[1]?.str ?? '') !== aux) return false;
  // 가·이: 체언 뒤 같은 글자면 품사 오분석(VV)이어도 뺌.
  if (isNounJosaRiskAuxLemma(aux)) return true;
  return isJosaTag(tokens[1]?.tag);
}

/**
 * ④ 인스턴스에 auxMainLemma·auxPairLemma·auxPairStatus를 붙인다.
 * 체언+조사 오탐(가·이, 조사 태그)만 목록에서 뺀다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ analyze?: typeof analyzeLine }} [opts]
 */
export function attachAuxiliaryVerbPairFields(groups, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  return (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    let lemma = auxiliaryLemmaFromGroup(group);
    const instances = [];
    for (const inst of group.instances ?? []) {
      const surface = String(inst?.matchedText ?? '').trim();
      if (!surface) {
        instances.push({
          ...inst,
          auxMainLemma: '',
          auxPairLemma: '',
          auxPairStatus: '분석 없음',
        });
        continue;
      }
      let rowLemma = lemma;
      if (!rowLemma && group?.auxSplitLongCompound) {
        rowLemma = lemmaFromLongCompoundInst(inst, analyze);
      }
      let analyzed = null;
      try {
        analyzed = analyze(surface, opts);
      } catch {
        analyzed = null;
      }
      const split = splitBonBojoMorph(analyzed, rowLemma, surface, { analyze });
      const nextInst = {
        ...inst,
        auxMainLemma: split.main,
        auxPairLemma: split.pair,
        auxPairStatus: split.status,
      };
      if (shouldDropEmptyPairFalsePositive(nextInst, group, analyzed, rowLemma)) {
        continue;
      }
      if (isVerbPlusHadaFalsePositive(split)) continue;
      // 이 보조용언이 아니라고 확인된 표면은 뺀다(빠져나오다를 나다로, 미숙아나를 나다로).
      // 원형만 못 읽은 경우(확인이지만 본용언 칸이 빔)는 남긴다.
      if (
        !group?.auxSplitLongCompound &&
        !nextInst.auxDictSolid &&
        split.status === '본용언 없음' &&
        (analyzed?.tokens?.length ?? 0) > 0 &&
        isConfirmedAuxiliaryMorph(analyzed, rowLemma, surface) !== true
      ) {
        continue;
      }
      instances.push(nextInst);
    }
    return { ...group, instances };
  });
}

/**
 * 엑셀 「용언 + 용언」칸 문자열.
 * @param {{ auxPairStatus?: string, auxMainLemma?: string, auxPairLemma?: string } | null | undefined} inst
 */
export function formatAuxVerbPairCell(inst) {
  if (String(inst?.auxPairStatus ?? '') !== '확인') return '';
  const main = String(inst?.auxMainLemma ?? '').trim();
  const pair = String(inst?.auxPairLemma ?? '').trim();
  if (!main || !pair) return '';
  return `${main} + ${pair}`;
}

/**
 * `start` 바로 앞이 줄바꿈이고 그 앞이 한글 어절이면 `{ prevStart, prev }` 반환.
 * 공백이 끼어 있거나 앞 어절 끝이 한글이 아니면 null.
 * @param {string} text
 * @param {number} start
 * @returns {{ prevStart: number, prev: string } | null}
 */
export function prevLineHangulWordBefore(text, start) {
  if (!text || start <= 0 || start > text.length) return null;
  if (text[start - 1] !== '\n' && text[start - 1] !== '\r') return null;
  let i = start - 1;
  while (i >= 0 && (text[i] === '\n' || text[i] === '\r')) i -= 1;
  if (i < 0 || !HANGUL_SYLLABLE.test(text[i])) return null;
  if (SPACE_NOT_BREAK.test(text.slice(i + 1, start))) return null;
  let j = i;
  while (j >= 0 && HANGUL_SYLLABLE.test(text[j])) j -= 1;
  const prevStart = j + 1;
  if (prevStart > i) return null;
  return { prevStart, prev: text.slice(prevStart, i + 1) };
}

/** @param {string} lemma */
function isRegisteredStdictVerbLemma(lemma) {
  const q = String(lemma ?? '').trim();
  if (!q) return false;
  if (isSpaceRequiredCompoundLemma(q)) return true;
  if (stdictPosIndexBareKeyCount() > 0) {
    return lookupStdictPosHits(q).some((h) => STDICT_VERB_POS.has(h.pos));
  }
  // 사전 색인이 로드되지 않은 단위 테스트에서는 Kiwi 용언 경계 판정을 그대로 쓴다.
  return true;
}

/** @param {string | undefined} tag */
function isVerbOrAdjTag(tag) {
  const base = tagBase(tag);
  return (
    base === 'VV' ||
    base === 'VA' ||
    base === 'VX' ||
    base === 'XSV' ||
    base === 'XSA'
  );
}

/**
 * 앞줄 한글 어절 `prev`와 다음 줄 `surface`를 이어 분석했을 때,
 * 줄바꿈 경계(`prev.length`)를 가로질러 표준국어대사전 등재 용언이 되는지 판별한다.
 * - 용언 어간 토큰이 경계를 가로지름(가르+쳐준 → 가르치다, 얼+어붙어버렸다 → 얼어붙다)
 * - 경계 직전 용언 어간 + 경계 직후 EC(만들+어낸 → 만들다)
 * - 경계 직전 체언·어근(NNG/XR) + 경계 직후 XSV/XSA(참여+하는 → 참여하다)
 * @param {string} prev
 * @param {{ tokens?: { str?: string, tag?: string, position?: number, length?: number }[] } | null | undefined} analyzed
 */
export function shouldJoinPrevLineByMorph(prev, analyzed) {
  const boundary = String(prev ?? '').length;
  if (boundary <= 0) return false;
  const tokens = analyzed?.tokens ?? [];
  if (!tokens.length) return false;

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!hasCharPos(t)) continue;
    const pos = Number(t.position);
    const end = pos + Number(t.length);
    const base = tagBase(t.tag);

    // 1) 용언/형용사 토큰이 줄바꿈 경계를 가로지름
    if (isVerbOrAdjTag(t.tag) && pos < boundary && end > boundary) {
      if (isRegisteredStdictVerbLemma(`${String(t.str ?? '')}다`)) return true;
    }

    // 2) 경계 직전 용언 어간 + 경계 직후 연결어미(EC)
    if (isVerbOrAdjTag(t.tag) && end === boundary && i + 1 < tokens.length) {
      const next = tokens[i + 1];
      if (
        hasCharPos(next) &&
        Number(next.position) === boundary &&
        tagBase(next.tag) === 'EC'
      ) {
        if (isRegisteredStdictVerbLemma(`${String(t.str ?? '')}다`)) return true;
      }
    }

    // 3) 경계 직전 체언·어근 + 경계 직후 용언 파생 접미사(XSV/XSA)
    if (
      (base === 'NNG' || base === 'XR') &&
      end === boundary &&
      i + 1 < tokens.length
    ) {
      const next = tokens[i + 1];
      const nextBase = tagBase(next?.tag);
      if (
        hasCharPos(next) &&
        Number(next.position) === boundary &&
        (nextBase === 'XSV' || nextBase === 'XSA')
      ) {
        const lemma = `${String(t.str ?? '')}${String(next.str ?? '')}다`;
        if (isRegisteredStdictVerbLemma(lemma)) return true;
      }
    }
  }
  return false;
}

/**
 * 매치가 들어 있는 현재 줄 어절과, 줄바꿈 직전 한글 어절 정보를 뽑는다.
 * @param {string} pageText
 * @param {{ index?: number, matchedText?: string }} inst
 */
function lineWordContextForInst(pageText, inst) {
  const matched = String(inst?.matchedText ?? '');
  const text = String(pageText ?? '');
  const start = Number(inst?.index);
  if (!text || !matched || !Number.isFinite(start) || start < 0) {
    return { wordSurface: matched, prevInfo: null, nextSoftJoin: false };
  }
  const end0 = start + matched.length;
  if (text.slice(start, end0) !== matched) {
    return { wordSurface: matched, prevInfo: null, nextSoftJoin: false };
  }
  let end = end0;
  while (end < text.length && !SURFACE_GAP.test(text[end])) end += 1;
  // 끌어내⏎는 · 일어나⏎고 — 다음 줄 어미 1음절만 이음.
  // 만들어낸다.⏎이 · 알아볼⏎다양한 은 잇지 않음(문장부호 너머·온전 다음 어절).
  let nextSoftJoin = false;
  if (
    end < text.length &&
    /[\n\r]/.test(text[end]) &&
    !lineEndsWithSentencePunct(text, end)
  ) {
    const softEnd = nextSoftEndingEnd(text, end);
    if (softEnd >= 0) {
      end = softEnd;
      nextSoftJoin = true;
    }
  }
  let left = start;
  while (left > 0 && !SURFACE_GAP.test(text[left - 1])) left -= 1;
  const wordSurface = text.slice(left, end).replace(/[\n\r]+/g, '');
  const prev =
    left === start ? prevLineHangulWordBefore(text, left) : null;
  // 붙임 조각은 기존처럼. 띄움·연결어미 조각(려 두라)은 앞줄 1~2음절 soft-wrap만.
  const prevInfo =
    prev &&
    (!/\s/.test(matched) ||
      isAuxiliaryFragmentMatch(matched) ||
      (prev.prev.length >= 1 && prev.prev.length <= 2))
      ? prev
      : null;
  return { wordSurface, prevInfo, nextSoftJoin };
}

/**
 * 매치가 들어 있는 어절. 줄바꿈으로 끊기면 앞 줄 조각을 붙인다.
 * @param {string} pageText
 * @param {{ index?: number, matchedText?: string }} inst
 */
export function auxiliaryAnalysisSurface(pageText, inst) {
  const { wordSurface, prevInfo } = lineWordContextForInst(pageText, inst);
  return prevInfo ? `${prevInfo.prev}${wordSurface}` : wordSurface;
}

/**
 * @deprecated 들다 전용 블랙리스트. 신규는 isConfirmedAuxiliaryMorph.
 * @param {string} matched
 * @param {{ tokens?: { str?: string, tag?: string }[], surface1to1?: boolean } | null | undefined} analyzed
 */
export function isFalseDeuldaAuxiliaryMorph(matched, analyzed) {
  if (!String(matched ?? '').trim()) return false;
  if (!analyzed || analyzed.surface1to1 !== true) return false;
  const tokens = analyzed.tokens ?? [];
  if (!tokens.length) return false;
  for (const t of tokens) {
    const str = String(t.str ?? '');
    const tag = String(t.tag ?? '');
    const base = tagBase(tag);
    if (str === '들' && (base === 'XSN' || tag.startsWith('XSN'))) return true;
    if (str === '아들' && isNounTag(tag)) return true;
    if (str === '딸' && isNounTag(tag)) return true;
    if (str === '아' && (isJosaTag(tag) || base === 'IC')) return true;
  }
  return false;
}

/**
 * 본조 2차가 보는 어절 — prefetch도 이 문자열만 보낸다.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, text?: string }[]} [pageTexts]
 * @returns {string[]}
 */
export function collectAuxiliaryMorphSurfaces(groups, pageTexts = []) {
  const pageByNum = new Map(
    (pageTexts ?? []).map((page) => [page?.pageNum, String(page?.text ?? '')]),
  );
  /** @type {string[]} */
  const out = [];
  for (const group of groups ?? []) {
    if (group?.patternKind !== 'auxiliary-verb') continue;
    for (const inst of group.instances ?? []) {
      const matched = String(inst?.matchedText ?? '').trim();
      if (!matched) continue;
      const { wordSurface, prevInfo } = lineWordContextForInst(
        pageByNum.get(inst?.pageNum) ?? '',
        inst,
      );
      if (prevInfo) {
        out.push(`${prevInfo.prev}${wordSurface}`);
      }
      out.push(wordSurface || matched);
      // attach·원형 칸은 matchedText만 분석한다. 어절 확장이 달라도 원문을 넣는다.
      if (matched && matched !== wordSurface) out.push(matched);
    }
  }
  return out;
}

/**
 * 본조 형태소 캐시 — 로컬 Kiwi → Kiwi 서버 → 바른 순.
 * 로컬이 ready여도 분석이 비면 바른으로 채운다(사전 자동검색과 동일).
 * 테스트가 `analyze`를 넘기면 생략.
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{
 *   analyze?: typeof analyzeLine,
 *   morphPrefetchMaxMs?: number,
 *   prefetchKiwi?: Function,
 *   prefetchBareun?: Function,
 * }} [opts]
 */
export async function warmAuxiliaryMorphCache(groups, opts = {}) {
  if (typeof opts.analyze === 'function') return 0;
  const texts = collectAuxiliaryMorphSurfaces(groups, opts.pageTexts);
  if (!texts.length) return 0;
  return fillMorphRemoteCache(texts, opts);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {{ analyze?: typeof analyzeLine, kiwi?: unknown, pageTexts?: { pageNum?: number, text?: string }[] }} [opts]
 */
function hasNearbyAuxInstance(instances, inst) {
  const page = inst?.pageNum;
  const index = Number(inst?.index);
  const text = String(inst?.matchedText ?? '');
  return (instances ?? []).some((row) => {
    if (row?.pageNum !== page) return false;
    if (String(row?.matchedText ?? '') === text) return true;
    const at = Number(row?.index);
    return Number.isFinite(index) && Number.isFinite(at) && Math.abs(at - index) <= 4;
  });
}

function upgradeInstWithPrevLine(inst, prevInfo, opts = {}) {
  const matched = String(inst?.matchedText ?? '');
  const suggested = String(inst?.suggestedText ?? '');
  const nextMatched = `${prevInfo.prev}${matched}`;
  const nextSuggested =
    suggested && !suggested.startsWith(prevInfo.prev)
      ? `${prevInfo.prev}${suggested}`
      : suggested || nextMatched;
  const softWrapDisplay =
    opts.displaySoftWrap === true ||
    isAuxiliaryFragmentMatch(matched) ||
    (/\s/.test(matched) &&
      prevInfo.prev.length >= 1 &&
      prevInfo.prev.length <= 2);
  return {
    ...inst,
    index: prevInfo.prevStart,
    matchedText: nextMatched,
    suggestedText: nextSuggested,
    // 표시용 soft-wrap 이음 — dictSolid·합성어 head 가지치기는 원 조각 기준.
    ...(softWrapDisplay
      ? { auxSoftWrapDisplay: true, auxSoftWrapOrig: matched }
      : {}),
  };
}

export function pruneAuxiliaryFalseMorph(groups, opts = {}) {
  const analyze = opts.analyze ?? analyzeLine;
  const pageByNum = new Map(
    (opts.pageTexts ?? []).map((page) => [page?.pageNum, String(page?.text ?? '')]),
  );
  /** @type {{ laterLemma: string, inst: object, tokens: { str?: string, tag?: string, position?: number, length?: number }[] }[]} */
  const pending = [];
  const next = (groups ?? []).map((group) => {
    if (group?.patternKind !== 'auxiliary-verb') return group;
    const lemma = auxiliaryLemmaFromGroup(group);
    const instances = [];
    for (const inst of group.instances ?? []) {
      const matched = String(inst?.matchedText ?? '');
      if (!matched) continue;
      const pageText = pageByNum.get(inst?.pageNum) ?? '';
      const { wordSurface, prevInfo, nextSoftJoin } = lineWordContextForInst(
        pageText,
        inst,
      );

      let resolvedInst = inst;
      let surface = wordSurface || matched;
      let analyzed = null;
      if (
        nextSoftJoin &&
        wordSurface &&
        wordSurface !== matched &&
        !/\s/.test(matched)
      ) {
        resolvedInst = {
          ...inst,
          matchedText: wordSurface,
          suggestedText: wordSurface,
          auxSoftWrapDisplay: true,
          auxSoftWrapOrig: matched,
        };
        surface = wordSurface;
      }

      if (prevInfo) {
        const origSurface = wordSurface || matched;
        const joinedSurface = `${prevInfo.prev}${wordSurface}`;
        const displaySoftWrap =
          isAuxiliaryFragmentMatch(matched) ||
          (/\s/.test(matched) &&
            prevInfo.prev.length >= 1 &&
            prevInfo.prev.length <= 2);
        // soft-wrap 표시 이음: 원 조각이 보조면 이은 표기로 유지(이은 표면 재확인 금지).
        if (displaySoftWrap) {
          const analyzedOrig = analyze(origSurface, opts);
          if (
            analyzedOrig &&
            (analyzedOrig.tokens ?? []).length > 0 &&
            isConfirmedAuxiliaryMorph(analyzedOrig, lemma, origSurface) ===
              true
          ) {
            instances.push(
              upgradeInstWithPrevLine(inst, prevInfo, {
                displaySoftWrap: true,
              }),
            );
            continue;
          }
        }
        const analyzedJoined = analyze(joinedSurface, opts);
        if (analyzedJoined && (analyzedJoined.tokens ?? []).length > 0) {
          if (shouldJoinPrevLineByMorph(prevInfo.prev, analyzedJoined)) {
            resolvedInst = upgradeInstWithPrevLine(inst, prevInfo);
            surface = joinedSurface;
            analyzed = analyzedJoined;
          } else {
            analyzed = analyze(surface, opts);
          }
        } else {
          // 형태소 분석기가 없을 때는 1글자 연결어미 조각만 앞줄과 잇고 1차 유지.
          // 가·이는 명사+조사 오탐이라 분석 없이 유지하지 않는다.
          if (isAuxiliaryFragmentMatch(matched)) {
            resolvedInst = upgradeInstWithPrevLine(inst, prevInfo);
          }
          if (!isNounJosaRiskAuxLemma(lemma)) {
            instances.push(resolvedInst);
          }
          continue;
        }
      } else {
        analyzed = analyze(surface, opts);
      }

      if (!analyzed || !(analyzed.tokens ?? []).length) {
        if (!isNounJosaRiskAuxLemma(lemma)) {
          instances.push(resolvedInst);
        }
        continue;
      }
      if (isConfirmedAuxiliaryMorph(analyzed, lemma, surface) === true) {
        instances.push(resolvedInst);
        continue;
      }
      const tokens = analyzed.tokens ?? [];
      const laterLemma = laterAuxLemmaAfterGlued(tokens, lemma);
      if (
        laterLemma &&
        isConfirmedAuxiliaryMorph(analyzed, laterLemma, surface) === true
      ) {
        pending.push({ laterLemma, inst: resolvedInst, tokens });
      }
    }
    return { ...group, instances };
  });

  /** @type {typeof next} */
  const out = [...next];
  for (const { laterLemma, inst, tokens } of pending) {
    const itemId = bonBojoItemIdForTail(laterLemma);
    if (!itemId) continue;
    const morphLemma = morphAuxiliaryLemmaForRemap(tokens, laterLemma);
    // 다시 정한 항목 기본형 ≠ 형태소 VV·VX 기본형이면 옮기지 않고 뺀다(나누어 가진→지다).
    if (!remappedItemMatchesMorphLemma(itemId, morphLemma)) continue;
    let group = out.find(
      (row) =>
        row?.patternKind === 'auxiliary-verb' &&
        auxiliaryLemmaFromGroup(row) === laterLemma,
    );
    if (!group) {
      const label = bonBojoDisplayLabelForItem(itemId) || laterLemma;
      group = {
        find: inst.find,
        replace: inst.replace ?? '',
        label,
        groupDisplayLabel: label,
        category: 'consistency',
        patternKind: 'auxiliary-verb',
        bonBojoItemId: itemId,
        instances: [],
      };
      out.push(group);
    }
    if (hasNearbyAuxInstance(group.instances, inst)) continue;
    group.instances = [...(group.instances ?? []), inst];
  }
  return out;
}
