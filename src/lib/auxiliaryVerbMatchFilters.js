import { isHaeBoPattern } from './compoundPatternCommon.js';
import { bonVerbAllowForItemId } from './bonBojoRules.js';
import { isNounRootHaeHead } from './bonNounHaeBlocklist.js';

/**
 * stem 앞부 `(\S*해)` 캡처가 아래 전체일 때 — 관형어·부사(통해·대해 등), 본용언+보조 아님
 * @type {ReadonlySet<string>}
 */
export const AUX_FALSE_HAE_HEAD_CAPTURES = new Set([
  '대해',
  '관해',
  '위해',
  '오해',
  '통해',
  '비해',
  '관련해',
  '이해',
  '상해',
]);

/** stem `해 X` — 캡처가 2음절이고 `해`로 끝나면 관형어(통해·대해 등) */
export function isLexicalHaeCompoundHead(headCapture) {
  const c = headCapture.trim();
  return c.length === 2 && c.endsWith('해');
}

/** 본용언 3음절 이상은 표기 검사 제외(합성 동사는 추후 시트 except) */
export const BON_VERB_HEAD_MAX_SYLLABLES = 2;

/** 명사+조사 직후 연결 `해`(역할을+해 오다) — 앞말은 목적어, 본용언 길이는 `해`만 */
const BON_NOUN_JOSA_BEFORE_HAE =
  /(?:을|를|에|도|만|와|과|로|으로|부터|까지|한테|에게|께|에서)$/u;

/**
 * @param {string} headCapture
 */
export function bonVerbHeadSyllableCount(headCapture) {
  return (headCapture.match(/[\uAC00-\uD7A3]/gu) ?? []).length;
}

/**
 * regex 캡처 `(\S*해)` 등 — 끝 연결어미(해·어…)는 제외하고 본용언만
 * @param {string} headCapture
 * @param {string} [stemHead] 시트 stem 앞음절(해, 어, 아 …)
 */
export function bonVerbHeadStemPortion(headCapture, stemHead = '') {
  const c = headCapture.trim();
  const head = stemHead.trim();
  if (!head || !c.endsWith(head)) return c;
  return c.slice(0, -head.length).trim();
}

/**
 * 3음절 제한에 쓸 본용언 표면.
 * stem `해 …`이고 캡처 앞이 명사+조사(역할을 등)면 연결어미 `해`만 센다.
 * 그 외(상상해·가져다·만들어 등)는 캡처 전체. 면제는 bon_allow만.
 * @param {string} headCapture
 * @param {string} [stemHead]
 */
export function bonVerbHeadForSyllableLimit(headCapture, stemHead = '') {
  const c = headCapture.trim();
  const head = stemHead.trim();
  if (head === '해' && c.endsWith('해')) {
    const portion = bonVerbHeadStemPortion(c, head);
    if (portion && BON_NOUN_JOSA_BEFORE_HAE.test(portion)) {
      return head;
    }
  }
  return c;
}

/**
 * 본용언 3음절 이상인지.
 * 1차는 길이만으로 일반 본조 검사를 빼지 않는다. 칸 분리는 enrichAuxiliaryDictSolid.
 * @param {string} headCapture
 * @param {string} [stemHead]
 */
export function isBonVerbHeadTooLongForAuxiliary(headCapture, stemHead = '') {
  const countTarget = bonVerbHeadForSyllableLimit(headCapture, stemHead);
  return bonVerbHeadSyllableCount(countTarget) > BON_VERB_HEAD_MAX_SYLLABLES;
}

/**
 * 시트 bon_allow — 앞말·본용언 portion이 목록 항목으로 시작하면 3음절 제한 면제
 * @param {string} headCapture
 * @param {string} stemHead
 * @param {readonly string[]} allowList
 */
export function isBonVerbHeadOnAllowList(headCapture, stemHead, allowList) {
  if (!allowList?.length || !headCapture.trim()) return false;
  if (isNounRootHaeHead(headCapture)) return false;

  const head = headCapture.trim();
  const portion = bonVerbHeadStemPortion(head, stemHead);

  for (const raw of allowList) {
    const a = String(raw ?? '').trim();
    if (!a) continue;
    if (head.startsWith(a) || portion.startsWith(a)) return true;
    if (a.endsWith('다') && a.length > 1) {
      const stem = a.slice(0, -1);
      if (head.startsWith(stem) || portion.startsWith(stem)) return true;
    }
  }
  return false;
}

/** @param {RegExpExecArray} match */
export function isGluedAuxiliaryMatch(match) {
  const m = String(match[0] ?? '');
  // ZWSP·BOM은 본조 띄움 gap인데 JS `\s`에 안 들어가 붙임으로 오인됨
  return m.length > 0 && !/[\s\u200B\uFEFF]/u.test(m);
}

/** 국어원 (1) 구 결합 — …싶어 하다 / …들어 하다 (붙임 ×). 띄어 쓴 경로와 공유하지 않음. */
const PHRASE_BOUND_TAIL_BEFORE_HADA =
  /(?:싶어|들어|않아|않으|키지|되지|싶지|말고)$/u;

/** 띄어 쓴 하다 여섯 활용. `하`만 빼면 `싶어 했다`가 남는다. */
const SPACED_HADA_TAILS = new Set(['하', '한', '합', '할', '해', '했']);

/** 조사가 앞말에 붙은 뒤 보조 — 먹어도 보다 (붙임 ×) */
const PARTICLE_SUFFIX_ON_HEAD =
  /(?:도|는|만|을|를|에|와|과|로|으로|부터|까지|밖에|조차|마저|라도|이라도|에게|한테|께|께서)$/u;

/** 의존명사+조사 뒤 보조 — 읽은 체를 한다, 올 듯도 하다 (붙임 ×) */
const DEP_NOUN_JOSA_ON_HEAD =
  /(?:체를|체를|듯도|듯이|만은|만도|것을|줄을|줄은|듯을|체는|체가)$/u;

/**
 * 종결 `-ㄴ가/-은가/-는가/-던가` + 보다(보·봐…) — 해설: 이미 띄어 쓰는 올바른 표기.
 * stem `가 봐` 등이 `사랑인가 봐`를 본조로 오인하지 않게.
 */
const INTERROGATIVE_GA_BEFORE_BODA = /(?:인|은|는|던|든)가$/u;

/** 체언+조사 「와」(도와·와 주다 제외 — 「와」 앞 2음절 이상) */
const NOUN_WA_JOSA_ON_HEAD = /[\uAC00-\uD7A3]{2,}와$/u;

/**
 * 사우디아라비⏎아와 — 줄바꿈 앞 한글을 head에 이어 조사 「와」 판정.
 * 「궁⏎금해 했다」처럼 「-해」 앞말이 줄에서 갈린 경우에도 쓴다.
 * @param {string} headCapture
 * @param {RegExpExecArray} match
 */
function softWrapJoinedHeadForNounWa(headCapture, match) {
  const head = String(headCapture ?? '');
  const idx = Number(match?.index) || 0;
  const input = String(match?.input ?? '');
  if (!head || idx <= 0) return head;
  let i = idx - 1;
  while (i >= 0 && /[\n\r]/.test(input[i])) i -= 1;
  if (!/^[\n\r]+$/.test(input.slice(i + 1, idx))) return head;
  if (i < 0 || !/[\uAC00-\uD7A3]/.test(input[i] ?? '')) return head;
  let j = i;
  while (j >= 0 && /[\uAC00-\uD7A3]/.test(input[j] ?? '')) j -= 1;
  return `${input.slice(j + 1, i + 1)}${head}`;
}

/** 보다 계열 onset (stem 뒤절) */
const BODA_TAIL_ONSETS = new Set([
  '보',
  '본',
  '볼',
  '봐',
  '봤',
  '봐서',
  '보니',
]);

/**
 * 이미 완결된 `있어/없어` 뒤의 「보기만」— 명사 「보기」, 보조 보다 아님.
 * (`먹어 보기만`은 본용언 `먹어`라 유지)
 */
const COMPLETE_ITDA_BEFORE_BOGI =
  /(?:있어|없어|있었다|없었다|있으니|없으니|있으면|없으면)$/u;

/**
 * @param {string} headCapture
 */
export function headEndsWithParticleBeforeAux(headCapture) {
  return PARTICLE_SUFFIX_ON_HEAD.test(headCapture.trim());
}

/**
 * @param {string} headCapture
 */
export function headEndsWithDepNounJosa(headCapture) {
  return DEP_NOUN_JOSA_ON_HEAD.test(headCapture.trim());
}

/**
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {string} headCapture
 */
export function isInterrogativeGaBeforeBoda(stemHead, stemTail, headCapture) {
  if (stemHead !== '가') return false;
  const onset = String(stemTail ?? '').charAt(0);
  if (!BODA_TAIL_ONSETS.has(onset) && !BODA_TAIL_ONSETS.has(stemTail)) {
    return false;
  }
  return INTERROGATIVE_GA_BEFORE_BODA.test(headCapture.trim());
}

/**
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {string} headCapture
 * @param {RegExpExecArray} match
 */
export function isNounBogiManAfterItda(stemHead, stemTail, headCapture, match) {
  if (stemHead !== '어' && stemHead !== '아') return false;
  if (stemTail !== '보' && stemTail !== '봐') return false;
  if (!COMPLETE_ITDA_BEFORE_BOGI.test(headCapture.trim())) return false;
  const tailCapture = String(match[2] ?? '').trim();
  return /^보기만/.test(tailCapture);
}

/**
 * 연도+「만 해도」— 본조 하다 오인 아님.
 * @param {RegExpExecArray} match
 */
export function isYearManHaedo(match) {
  const matched = String(match?.[0] ?? '');
  if (!/만\s*해도|만해도/.test(matched.replace(/\s+/g, ' '))) {
    if (!/만$/.test(String(match?.[1] ?? '').trim())) return false;
  }
  const idx = Number(match?.index) || 0;
  const input = String(match?.input ?? '');
  const ctx = input.slice(Math.max(0, idx - 16), idx + matched.length + 8);
  return /\d{2,4}\s*년/.test(ctx) && /만\s*해도|만해도/.test(ctx.replace(/\s+/g, ''));
}

/** 명사 「줄」+조사 — 앞다투어 줄을 서다 (주다 「어 줄」 오인) */
const NOUN_JUL_WITH_JOSA = /^줄(?:을|은|이|도|만)$/u;

/**
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {RegExpExecArray} match
 */
export function isNounJulWithJosa(stemHead, stemTail, match) {
  if (
    stemHead !== '어' &&
    stemHead !== '아' &&
    stemHead !== '여' &&
    stemHead !== '혀'
  ) {
    return false;
  }
  if (stemTail !== '줄') return false;
  return NOUN_JUL_WITH_JOSA.test(String(match[2] ?? '').trim());
}

/**
 * 「해질 무렵」(해가 지다) — 하다+지다 오인. ZWSP·일반 공백 「해 질 무렵」 포함.
 * @param {string} stemHead
 * @param {string} headCapture
 * @param {RegExpExecArray} match
 */
export function isHaeJilMuryeop(stemHead, headCapture, match) {
  if (stemHead !== '해' || headCapture !== '해') return false;
  const matched = String(match[0] ?? '');
  const after = String(match.input ?? '').slice(
    (match.index ?? 0) + matched.length,
  );
  return /^[\s\u00A0\u200B\uFEFF\r\n]*무렵/u.test(after);
}

/**
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {string} headCapture
 */
export function isPhraseBoundBeforeHada(stemHead, stemTail, headCapture) {
  if (stemTail !== '하') return false;
  if (stemHead !== '어' && stemHead !== '아') return false;
  return PHRASE_BOUND_TAIL_BEFORE_HADA.test(headCapture.trim());
}

/** 앞 어절 분리 — 일반 공백·줄바꿈 모두 (본조 줄 단위 검색·소프트랩) */
const PREV_EOJEOL_GAP = /[\s\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]+/u;
const PREV_EOJEOL_GAP_END = /[\s\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\u200B\uFEFF]+$/u;

/**
 * 매치 바로 앞 어절. match.input이 페이지 전체면 윗줄도 본다.
 * @param {RegExpExecArray} match
 */
function previousEojeol(match) {
  const input = String(match.input ?? '');
  const index = match.index ?? 0;
  const before = input.slice(0, index).replace(PREV_EOJEOL_GAP_END, '');
  if (!before) return '';
  const parts = before.split(PREV_EOJEOL_GAP);
  return parts[parts.length - 1] ?? '';
}

/**
 * 띄어 쓴 하다. `싶어`·`않아`는 그 어절만, `들어`는 바로 앞 어절이 `에`로 끝날 때만.
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {string} headCapture
 * @param {RegExpExecArray} match
 */
function isSpacedPhraseBoundBeforeHada(stemHead, stemTail, headCapture, match) {
  if (stemHead !== '어' && stemHead !== '아') return false;
  if (!SPACED_HADA_TAILS.has(stemTail)) return false;
  const head = headCapture.trim();
  if (head.endsWith('싶어') || head.endsWith('않아')) return true;
  return head.endsWith('들어') && previousEojeol(match).endsWith('에');
}

/**
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {RegExpExecArray} match
 */
/**
 * 3음절 복합어 칸. 2음절 이하·허용 목록·거짓 해는 빼고, 명사+해(생각해)는 남긴다.
 * @param {import('./ruleTypes.js').Rule} rule
 * @param {RegExpExecArray} match
 */
export function shouldSkipLongCompoundSplit(rule, match) {
  const matched = String(match?.[0] ?? '');
  if (!matched || /\s/.test(matched)) return true;
  const head = String(match[1] ?? '').trim();
  const tail = String(match[2] ?? '').trim();
  if (!head) return true;
  // 연결 `-다가`(도/는/면/…) — 보조 가다로 오인 (관람하다가·찾아오다가도)
  // nonAeoAuxSpacing DA_GA_CONNECTIVE_TAILS와 같은 취지. tail은 STEM_TAIL_END로 가도·가는 등.
  if (head.endsWith('다') && /^가/.test(tail)) {
    return true;
  }
  // `-고들` — 「끝났다고들」처럼 인용·복수 어미. 보조용언 들다가 아님.
  if (head.endsWith('고') && /^들/.test(tail)) {
    return true;
  }
  // `-든가` — 선택·의문 어미. 보조용언 가다 아님.
  if (head.endsWith('든') && /^가/.test(tail)) {
    return true;
  }
  if (/^든가/.test(tail)) return true;
  // `-는가와` — 종결 어미 `-ㄴ가/-은가/-는가/-던가` + 조사 「와」. 보조용언 오다 아님.
  if (INTERROGATIVE_GA_BEFORE_BODA.test(head) && /^와/.test(tail)) {
    return true;
  }
  if (NOUN_WA_JOSA_ON_HEAD.test(head)) return true;
  if (NOUN_WA_JOSA_ON_HEAD.test(softWrapJoinedHeadForNounWa(head, match))) {
    return true;
  }
  if (bonVerbHeadSyllableCount(head) <= BON_VERB_HEAD_MAX_SYLLABLES) return true;
  if (isLexicalHaeCompoundHead(head)) return true;
  if (AUX_FALSE_HAE_HEAD_CAPTURES.has(head)) return true;
  if (headEndsWithParticleBeforeAux(head)) return true;
  if (headEndsWithDepNounJosa(head)) return true;
  const allow = bonVerbAllowForItemId(rule?.bonBojoItemId);
  if (isBonVerbHeadOnAllowList(head, '', allow)) return true;
  return false;
}

/**
 * 붙임 표면에서 head가 연결 1음절 「아/어」뿐이면(본용언 어간 없음) 이름·어절 조각 오탐.
 * 「해보다」「봐주다」의 해·봐는 정상 head로 둔다.
 * 줄바꿈 직후 「어났기」(앞줄 「일」)는 이음 대상이라 빼지 않는다.
 * @param {string} stemHead
 * @param {string} headCapture
 * @param {boolean} glued
 * @param {RegExpExecArray} [match]
 */
export function isBareAeoConnectiveHeadOnly(
  stemHead,
  headCapture,
  glued,
  match,
) {
  if (!glued) return false;
  if (stemHead !== '아' && stemHead !== '어') return false;
  if (headCapture !== stemHead) return false;
  const idx = Number(match?.index) || 0;
  const input = String(match?.input ?? '');
  // 줄만 넘긴 exec(어났기…)는 index 0 — 앞줄 「일」이음 가능하므로 유지.
  if (idx <= 0) return false;
  const prev = input[idx - 1] ?? '';
  if (/[\uAC00-\uD7A3]/.test(prev)) return false;
  // 일\n어났기·일\r\n어났기 — 줄바꿈만 끼면 앞 음절을 본용언으로 본다.
  if (/[\n\r]/.test(prev)) {
    let i = idx - 1;
    while (i >= 0 && /[\n\r]/.test(input[i] ?? '')) i -= 1;
    if (i >= 0 && /[\uAC00-\uD7A3]/.test(input[i] ?? '')) return false;
  }
  // 앞이 공백·문장부호면 「아나냐」처럼 본용언 없는 조각.
  return true;
}

/**
 * 「있어나고」— 일어나 오기. 보조 나다 오분류.
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {string} headCapture
 */
export function isIssEoNadaTypoHead(stemHead, stemTail, headCapture) {
  if (stemHead !== '어' && stemHead !== '아') return false;
  if (!/^나/.test(String(stemTail ?? ''))) return false;
  return headCapture === '있어';
}

/**
 * 「들어 내 장바구니」「따라 주 정부」「따라 내재」— 대명사·명사 onset.
 * @param {string} stemHead
 * @param {string} stemTail
 * @param {RegExpExecArray} match
 */
export function isBareNaeOrJuBeforeNoun(stemHead, stemTail, match) {
  // 「따라 주 정부」(라 주)·「들어 내」(어 내) — 연결 음절은 stem마다 다름.
  void stemHead;
  void stemTail;
  const tailCap = String(match[2] ?? '').trim();
  if (tailCap !== '내' && tailCap !== '주') return false;
  const matched = String(match[0] ?? '');
  const input = String(match.input ?? '');
  const end = (Number(match.index) || 0) + matched.length;
  const after = input.slice(end);
  if (tailCap === '내' && /^재/.test(after)) return true;
  // 끌어내⏎는 · 빌려주⏎는 — 줄바꿈 soft-wrap은 명사 앞 공백이 아님.
  if (/^[\n\r]+[\uAC00-\uD7A3]/.test(after)) return false;
  return /^\s+[\uAC00-\uD7A3]/.test(after);
}

export function shouldSkipAuxiliaryVerbMatch(rule, match) {
  if (rule.patternKind !== 'auxiliary-verb') return false;
  if (rule.auxSplitLongCompound) return shouldSkipLongCompoundSplit(rule, match);

  const headCapture = String(match[1] ?? '').trim();
  if (headCapture && isNounRootHaeHead(headCapture)) return true;

  // 3음절+도 1차에서 넓게 받는다. 추출본(/data/stdict-verb-forms.json)은
  // 비동기 로드라 여기선 단일어·복합어를 나누지 않고, dict solid가 칸을 나눈다.
  const tail = rule.tailWord?.trim() ?? '';
  const parts = tail.split(/\s+/).filter(Boolean);
  const stemHead =
    parts.length === 2 ? parts[0] : isHaeBoPattern(tail) ? '해' : '';

  if (parts.length !== 2) return false;
  if (!headCapture) return false;

  const [, stemTail] = parts;
  const glued = isGluedAuxiliaryMatch(match);

  if (stemHead === '해') {
    // 「궁⏎금해 했다」— 줄에서 갈린 앞 조각을 이어 보면 3음절 본용언이라 남긴다.
    // 「위⏎해 하던」— 이으면 관형·부사 「위해」라 뺀다.
    const joinedHead = softWrapJoinedHeadForNounWa(headCapture, match);
    if (isLexicalHaeCompoundHead(headCapture) || AUX_FALSE_HAE_HEAD_CAPTURES.has(headCapture)) {
      if (
        joinedHead === headCapture ||
        isLexicalHaeCompoundHead(joinedHead) ||
        AUX_FALSE_HAE_HEAD_CAPTURES.has(joinedHead) ||
        isNounRootHaeHead(joinedHead)
      ) {
        return true;
      }
    } else if (
      headCapture === '해' &&
      joinedHead !== headCapture &&
      (isLexicalHaeCompoundHead(joinedHead) || AUX_FALSE_HAE_HEAD_CAPTURES.has(joinedHead))
    ) {
      return true;
    }
  }

  if (isBareAeoConnectiveHeadOnly(stemHead, headCapture, glued, match)) {
    return true;
  }
  if (isIssEoNadaTypoHead(stemHead, stemTail, headCapture)) return true;
  if (isBareNaeOrJuBeforeNoun(stemHead, stemTail, match)) return true;

  // 띄움·ZWSP 공통
  if (isNounJulWithJosa(stemHead, stemTail, match)) return true;
  // 짓다 활용(지었·지은·지어·지을·지으). 지다 활용은 졌·진·져·질이라 겹치지 않음.
  if (rule.bonBojoItemId === 'verb-jida' && stemTail === '지') {
    const afterMatch = String(match.input ?? '').slice(
      (match.index ?? 0) + String(match[0] ?? '').length,
    );
    const afterJi = String(match[2] ?? '').slice(stemTail.length);
    if (/^[었은어을으]/.test(afterMatch) || /^[었은어을으]/.test(afterJi)) {
      return true;
    }
  }
  if (isHaeJilMuryeop(stemHead, headCapture, match)) return true;

  if (NOUN_WA_JOSA_ON_HEAD.test(headCapture)) return true;
  // 사우디아라비⏎아와 — head「아」+ tail「와」를 이어 조사로 본다.
  {
    const joinedHead = softWrapJoinedHeadForNounWa(headCapture, match);
    const tailCap = String(match[2] ?? '').trim();
    if (NOUN_WA_JOSA_ON_HEAD.test(joinedHead)) return true;
    if (
      tailCap === '와' &&
      joinedHead !== headCapture &&
      NOUN_WA_JOSA_ON_HEAD.test(`${joinedHead}와`)
    ) {
      return true;
    }
  }

  if (glued) {
    if (headEndsWithParticleBeforeAux(headCapture)) return true;
    if (headEndsWithDepNounJosa(headCapture)) return true;
    if (isPhraseBoundBeforeHada(stemHead, stemTail, headCapture)) return true;
  } else {
    // 앞 어절이 의존명사+조사(줄을·것을…)면 단독 「해」보조 아님
    if (
      stemHead === '해' &&
      headCapture === '해' &&
      headEndsWithDepNounJosa(previousEojeol(match))
    ) {
      return true;
    }
    if (isSpacedPhraseBoundBeforeHada(stemHead, stemTail, headCapture, match)) {
      return true;
    }
    if (isInterrogativeGaBeforeBoda(stemHead, stemTail, headCapture)) {
      return true;
    }
    if (isNounBogiManAfterItda(stemHead, stemTail, headCapture, match)) {
      return true;
    }
  }

  if (isYearManHaedo(match)) return true;

  return false;
}
