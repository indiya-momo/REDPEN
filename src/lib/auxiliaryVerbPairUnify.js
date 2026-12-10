/**
 * ④ 2차 — 같은 「용언 + 용언」에 붙임·띄움이 섞이면 「통일 권고」별도 묶음.
 * 보조용언 「있다」는 제47항 원칙에 맞춰 「띄움 통일」, 나머지는 「붙임 통일」.
 * 3음절 복합어 칸(auxSplitLongCompound)은 제외. ⑤ 명사 표기 통일 discover는 건드리지 않는다.
 */

import { formatAuxVerbPairCell } from './auxiliaryMorphFilter.js';

export const AUX_VERB_PAIR_UNIFY_PATTERN_KIND = 'auxiliary-verb-pair-unify';

/** 사용자 설계 등급 문구 */
export const AUX_VERB_PAIR_UNIFY_GRADE = '통일 권고';

/** 붙임 방향 (있다 제외) */
export const AUX_VERB_PAIR_UNIFY_DIRECTION = '붙임 통일';

/** 있다 쌍 — 제47항 원칙(띄움) */
export const AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE = '띄움 통일';

/**
 * @param {string | undefined} kind
 */
export function isAuxiliaryResultPatternKind(kind) {
  return (
    kind === 'auxiliary-verb' || kind === AUX_VERB_PAIR_UNIFY_PATTERN_KIND
  );
}

/**
 * @param {{ patternKind?: string } | null | undefined} group
 */
export function isAuxiliaryResultGroup(group) {
  return isAuxiliaryResultPatternKind(group?.patternKind);
}

/**
 * 「… + 있다」쌍이면 띄움 통일.
 * @param {string} pair
 */
export function auxVerbPairUnifiesToSpace(pair) {
  return / \+ 있다$/.test(String(pair ?? '').trim());
}

/** @param {string} text */
function isGluedSurface(text) {
  return !/\s/.test(String(text ?? '').trim());
}

/** @param {string} text */
function gluedSuggestion(text) {
  return String(text ?? '').replace(/\s+/g, '');
}

/** @param {string} text */
function hangulOnly(text) {
  return String(text ?? '').replace(/[^\uAC00-\uD7A3]/g, '');
}

/**
 * 붙임 표면 → 같은 한글의 띄움 형제, 없으면 「있」 앞에 공백.
 * @param {string} gluedSurface
 * @param {object[]} spacedSiblings
 */
function spacedSuggestionFromGlued(gluedSurface, spacedSiblings) {
  const h = hangulOnly(gluedSurface);
  const sibling = (spacedSiblings ?? []).find(
    (row) => hangulOnly(row?.matchedText) === h,
  );
  if (sibling) return String(sibling.matchedText ?? '').trim();
  const idx = h.indexOf('있');
  if (idx > 0) return `${h.slice(0, idx)} ${h.slice(idx)}`;
  return String(gluedSurface ?? '').trim();
}

/**
 * attachAuxiliaryVerbPairFields 이후 그룹에서 혼용 쌍만 모은다.
 * @param {import('./ruleEngine.js').GroupedResult[] | null | undefined} groups
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function buildAuxiliaryVerbPairUnifyGroups(groups) {
  /** @type {Map<string, { glued: object[], spaced: object[] }>} */
  const byPair = new Map();
  /** @type {{ inst: object, surface: string }[]} */
  const unconfirmed = [];

  for (const group of groups ?? []) {
    if (group?.patternKind !== 'auxiliary-verb') continue;
    if (group?.auxSplitLongCompound) continue;
    for (const inst of group.instances ?? []) {
      const surface = String(inst?.matchedText ?? '').trim();
      if (!surface) continue;
      const pair = formatAuxVerbPairCell(inst);
      if (!pair) {
        unconfirmed.push({ inst, surface });
        continue;
      }
      let bucket = byPair.get(pair);
      if (!bucket) {
        bucket = { glued: [], spaced: [] };
        byPair.set(pair, bucket);
      }
      if (isGluedSurface(surface)) bucket.glued.push(inst);
      else bucket.spaced.push(inst);
    }
  }

  // 원형 미확인 붙임이어도, 같은 한글 나열의 확인된 띄움이 있으면 그 쌍에 붙인다.
  for (const { inst, surface } of unconfirmed) {
    const h = hangulOnly(surface);
    if (!h) continue;
    for (const [, bucket] of byPair) {
      const known = [...bucket.glued, ...bucket.spaced];
      if (!known.some((row) => hangulOnly(row.matchedText) === h)) continue;
      if (isGluedSurface(surface)) bucket.glued.push(inst);
      else bucket.spaced.push(inst);
      break;
    }
  }

  /** @type {import('./ruleEngine.js').GroupedResult[]} */
  const out = [];
  for (const [pair, { glued, spaced }] of byPair) {
    if (glued.length === 0 || spaced.length === 0) continue;
    const toSpace = auxVerbPairUnifiesToSpace(pair);
    const direction = toSpace
      ? AUX_VERB_PAIR_UNIFY_DIRECTION_SPACE
      : AUX_VERB_PAIR_UNIFY_DIRECTION;
    const instances = toSpace
      ? [
          ...glued.map((inst) => ({
            ...inst,
            suggestedText: spacedSuggestionFromGlued(inst.matchedText, spaced),
          })),
          ...spaced.map((inst) => ({
            ...inst,
            suggestedText: String(inst.matchedText ?? '').trim(),
          })),
        ]
      : [
          ...glued.map((inst) => ({
            ...inst,
            suggestedText: String(inst.matchedText ?? '').trim(),
          })),
          ...spaced.map((inst) => ({
            ...inst,
            suggestedText: gluedSuggestion(inst.matchedText),
          })),
        ];
    out.push({
      id: `aux-verb-pair-unify:${pair}`,
      patternKind: AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
      label: pair,
      find: pair,
      groupDisplayLabel: pair,
      tip: AUX_VERB_PAIR_UNIFY_GRADE,
      auxPairUnifyDirection: direction,
      instances,
    });
  }

  out.sort((a, b) => {
    const d = (b.instances?.length ?? 0) - (a.instances?.length ?? 0);
    if (d) return d;
    return String(a.label ?? '').localeCompare(String(b.label ?? ''), 'ko');
  });
  return out;
}

/**
 * 기존 통일 묶음을 지우고 attach 결과 기준으로 다시 붙인다.
 * @param {import('./ruleEngine.js').GroupedResult[] | null | undefined} groups
 */
export function appendAuxiliaryVerbPairUnifyGroups(groups) {
  const base = (groups ?? []).filter(
    (g) => g?.patternKind !== AUX_VERB_PAIR_UNIFY_PATTERN_KIND,
  );
  return [...base, ...buildAuxiliaryVerbPairUnifyGroups(base)];
}
