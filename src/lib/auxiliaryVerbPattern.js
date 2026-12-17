import {
  AUXILIARY_FLEX_SPACE,
  COMPOUND_PREFIX,
  HANGUL_SUFFIX,
  STEM_TAIL_BOUNDARY,
  STEM_TAIL_END,
  escapeRegex,
  isAuxiliaryStem,
  isHaeBoPattern,
} from './compoundPatternCommon.js';
import { buildAdjectiveCheHadaRules, isAdjectiveCheHadaTail } from './adjectiveCheHadaPattern.js';
import { BON_BOJO_LONG_COMPOUND_SPLIT_LABEL } from './bonBojoRules.js';
import { resolveEojeolMatch } from './matchFilters.js';
import { encodeSpacesVisible } from './spaceVisibleText.js';

const AUX_FRAGMENT_HEAD_RE = /^[아어여워려겨]$/;

/**
 * 본조 매치의 앞부분(본용언)이 연결어미 1글자 조각인지 판별.
 * @param {string} slice
 * @param {string} [headPart]
 */
export function isAuxiliaryFragmentMatch(slice, headPart) {
  if (typeof headPart === 'string' && headPart.length > 0) {
    return headPart.length === 1 && AUX_FRAGMENT_HEAD_RE.test(headPart);
  }
  return slice.length > 0 && AUX_FRAGMENT_HEAD_RE.test(slice[0]);
}

/**
 * 본조 매치 — 줄바꿈으로 나뉜 같은 어절이면 앞줄 어절 전체를 이어 붙인다.
 * 연결 1음절 조각(려·어…)뿐 아니라 줄 머리 soft-wrap(토⏎큰화…)도 잇는다.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {string} [headPart]
 */
export function resolveAuxiliaryEojeolMatch(text, start, end, headPart) {
  const slice = text.slice(start, end);
  // 토⏎큰화 — 앞줄 1~2음절 조각만 잇는다(오르기⏎부풀어 같은 어절 경계는 제외).
  let softWrapStart = false;
  if (start > 0 && /\s/.test(text[start - 1] ?? '')) {
    let i = start - 1;
    while (i >= 0 && /[\n\r]/.test(text[i] ?? '')) i -= 1;
    if (
      /^[\n\r]+$/.test(text.slice(i + 1, start)) &&
      i >= 0 &&
      /[\uAC00-\uD7A3]/.test(text[i] ?? '')
    ) {
      let j = i;
      while (j >= 0 && /[\uAC00-\uD7A3]/.test(text[j] ?? '')) j -= 1;
      const prevLen = i - j;
      if (prevLen >= 1 && prevLen <= 2) softWrapStart = true;
    }
  }
  return resolveEojeolMatch(text, start, end, {
    joinPrevLineWord:
      isAuxiliaryFragmentMatch(slice, headPart) || softWrapStart,
  });
}

const AUX_SPACE = AUXILIARY_FLEX_SPACE;

/**
 * ④ 띄운 보조용언 뒤 경계 — 공통 경계에 괄호를 더한다.
 * 「피곤해 한다(24퍼센트)」처럼 보조용언 바로 뒤에 괄호가 붙어도 낱말이 끝난 것이다(베이비 위스퍼 9537줄).
 */
const AUX_STEM_TAIL_BOUNDARY = String.raw`(?:(?=[()])|${STEM_TAIL_BOUNDARY})`;

/**
 * 보조 tail 1음절 뒤 명사·다른 동사로 이어지는 오탐 방지
 * (주택·지급·보상 등 — STEM_TAIL_END가 음절을 더 먹는 경우)
 */
const AUX_TAIL_FORBIDDEN_AFTER = {
  하: '루|하|히|허|할|함|합|핫',
  // 정 — 주 정부 / 재 — 내재
  주: '택|민|식|문|장|의|재|권|년|일|번|소|정',
  내: '재|장|가|용|편|일|년|달|집|손',
  // 붕 — 지붕을 등 명사(라 지 / 아 지 오탐)
  지: '급|역|금|구|도|원|적|시|명|점|체|속|식|연|출|붕',
  // 지 — 진지하게 등(아 진 오탐). 보조 「지다」onset「진」과 구분
  진: '지',
  // 이|일|여|였 — 보이다 활용(보이는·보일·보여·보였)을 보다 stem「보」로 오인하지 않음
  보: '상|통|율|안|류|수|호|증|장|험|관|고서|이|일|여|였',
  // 운|워|웠|움 — 어둡다 활용(어두운·어두워·어두움)을 두다 stem「두」로 오인하지 않음
  두: '운|워|웠|움',
};

/**
 * 보조 tail 1음절 뒤 어미 첫 음절 화이트리스트(명사·부사·조사 오탐 차단)
 * - 가: 「체제와 가장」「통해 가치를」 등 차단, 「살펴 가며」「돌아 가다」「상상해 가」 유지
 * - 집: 「받아 집을」 등 명사+조사 차단, 「집니다」「집니까」만 허용
 */
const AUX_TAIL_ALLOWED_AFTER = {
  가: '(?:다|고|면|는|서|야|지|게|니|자|며|든|도|나|네|라|오|요|시|셔|셨|실|신|심|십|겠|았|려|렵|잖|듯|거|걸|기|긴|길|구|군|냐|느|던|리|세|소)[\\uAC00-\\uD7A3]*',
  집: '니[\\uAC00-\\uD7A3]*',
};

/**
 * @param {string} head
 * @param {string} tailSyl
 */
function auxStem(head, tailSyl) {
  const allow = AUX_TAIL_ALLOWED_AFTER[tailSyl];
  const forbid = AUX_TAIL_FORBIDDEN_AFTER[tailSyl];
  const tailPart = allow
    ? tailSyl === '집'
      ? String.raw`${escapeRegex(tailSyl)}${allow}`
      : String.raw`${escapeRegex(tailSyl)}(?:${allow})?`
    : forbid
      ? String.raw`${escapeRegex(tailSyl)}(?!${forbid})${STEM_TAIL_END}`
      : String.raw`${escapeRegex(tailSyl)}${STEM_TAIL_END}`;
  return String.raw`(?<![\uAC00-\uD7A3])(\S*${escapeRegex(head)})${AUX_SPACE}(${tailPart})(?!으로)${AUX_STEM_TAIL_BOUNDARY}`;
}

/**
 * 시트 stems(아 하, 해 보 …) — 띄움만 검색
 * @param {import('./ruleTypes.js').Rule[]} rules
 * @param {import('./ruleTypes.js').Rule} base
 * @param {string} head
 * @param {string} tailSyl
 */
function pushSpacedStemRule(rules, base, head, tailSyl) {
  rules.push({ ...base, find: auxStem(head, tailSyl) });
}

/**
 * 붙여 쓴 본용언+보조. 앞 캡처는 연결 음절을 포함한 3음절 이상.
 * @param {string[]} stems `어 주` 꼴
 */
export function buildLongCompoundSplitRules(stems) {
  /** @type {Set<string>} */
  const endings = new Set();
  /** @type {Map<string, string>} */
  const tails = new Map();
  for (const raw of stems) {
    const parts = String(raw ?? '').trim().split(/\s+/).filter(Boolean);
    if (parts.length !== 2) continue;
    endings.add(parts[0]);
    if (!tails.has(parts[1])) tails.set(parts[1], tailAlternative(parts[1]));
  }
  if (!endings.size || !tails.size) return [];

  const endingAlt = [...endings]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
  const tailAlt = [...tails.entries()]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([, alt]) => alt)
    .join('|');
  const find = String.raw`(?<![\uAC00-\uD7A3])([\uAC00-\uD7A3]{2,}(?:${endingAlt}))(${tailAlt})(?!으로)${STEM_TAIL_BOUNDARY}`;

  return [
    {
      enabled: false,
      pattern: 'regex',
      patternKind: 'auxiliary-verb',
      auxSplitLongCompound: true,
      tailWord: BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
      replace: '$1 $2',
      label: BON_BOJO_LONG_COMPOUND_SPLIT_LABEL,
      tip: '본용언 활용형이 3음절 이상인 복합어는 보조용언을 띄어 씁니다.',
      find,
    },
  ];
}

/** @param {string} tailSyl */
function tailAlternative(tailSyl) {
  const allow = AUX_TAIL_ALLOWED_AFTER[tailSyl];
  const core = escapeRegex(tailSyl);
  if (allow) {
    // 붙임형에서 단독 「가」(아시아가 등 명사+조사)는 제외하고 어미가 붙을 때만 허용
    return `${core}${allow}`;
  }
  const forbid = AUX_TAIL_FORBIDDEN_AFTER[tailSyl];
  const neg = forbid ? `(?!${forbid})` : '';
  return `${core}${neg}${STEM_TAIL_END}`;
}

/**
 * 본용언+보조용언 — 시트 stem 그대로(공백 있는 띄움형만)
 * @param {string} tailWord
 */
export function buildAuxiliaryVerbFindRules(tailWord) {
  const tail = tailWord.trim();
  if (!tail) return [];

  if (isAdjectiveCheHadaTail(tail)) {
    return buildAdjectiveCheHadaRules(tail);
  }

  const esc = escapeRegex(tail.split(/\s+/).join(''));

  const base = {
    enabled: true,
    pattern: 'regex',
    patternKind: 'auxiliary-verb',
    tailWord: tail,
    replace: '$0',
    label: encodeSpacesVisible(tail),
  };

  /** @type {import('./ruleTypes.js').Rule[]} */
  const rules = [];

  if (isAuxiliaryStem(tail)) {
    rules.push({
      ...base,
      find: String.raw`(?<![\uAC00-\uD7A3])${COMPOUND_PREFIX}${AUX_SPACE}${escapeRegex(tail)}${HANGUL_SUFFIX}(?!으로)`,
    });
    return rules;
  }

  if (isHaeBoPattern(tail)) {
    pushSpacedStemRule(rules, base, '해', '보');
    return rules;
  }

  if (/\s/.test(tail)) {
    const parts = tail.split(/\s+/).filter(Boolean);
    if (parts.length === 2) {
      pushSpacedStemRule(rules, base, parts[0], parts[1]);
      return rules;
    }
    const tailFrag = parts.map(escapeRegex).join(AUX_SPACE);
    rules.push({
      ...base,
      find: String.raw`(?<![\uAC00-\uD7A3])${COMPOUND_PREFIX}${AUX_SPACE}${tailFrag}${HANGUL_SUFFIX}(?!으로)`,
    });
    return rules;
  }

  rules.push({
    ...base,
    find: String.raw`(?<![\uAC00-\uD7A3])${COMPOUND_PREFIX}${AUX_SPACE}${esc}${HANGUL_SUFFIX}(?!으로)`,
  });
  return rules;
}

/** @param {import('./ruleTypes.js').Rule[]} rules @param {string} tailWord */
export function hasAuxiliaryVerbFind(rules, tailWord) {
  const t = tailWord.trim();
  return rules.some(
    (r) => r.patternKind === 'auxiliary-verb' && r.tailWord === t,
  );
}

/** @param {import('./ruleTypes.js').Rule[]} rules @param {string} tailWord */
export function removeAuxiliaryVerbFind(rules, tailWord) {
  const t = tailWord.trim();
  return rules.filter(
    (r) => !(r.patternKind === 'auxiliary-verb' && r.tailWord === t),
  );
}

