/**
 * 띄움 왼쪽 용언 관형형 휴리스틱.
 * source: manual-heuristic — 무한 어간 × 닫힌 관형 어미(는/던/은/된/진/한/낸).
 * harvest로 어간을 다 넣을 수 없고, Kiwi 2차 ready 전 fail-open 창을 메운다.
 *
 * `은`도 관형형(붉은·않은·높은) — 명사 아님 → 후보에서 DROP.
 * `된`(과열된·관련된) — 되다 관형형. 수확 어간 무한 → 닫힌 어미에 포함.
 * `진`(만들어진·깨어진) — 지다 관형형. `사진`·`지진` 오탐 방지를 위해 어간 한글 ≥2.
 * `한`(섬세한·아름다운→한) — 하다 관형형. `대한`·`북한`(어간 1) 제외 → 어간 ≥2.
 *   어간≥2여도 지명·체언 `남북한`은 닫힌 제외(5토큰 합성 남북한경제협력사업 KEEP).
 * `운`(아름다운·새로운) — 답다/롭다 관형형. 어간 ≥2 (`기운` 등 어간1 제외).
 * `낸`(오려낸·알아낸) — 내다 관형형. 어간 ≥2.
 * `난`(드러난·일어난·나타난) — 나다 관형형. 어간 ≥2 (`재난` 어간1 제외).
 * `인`(휩싸인·쌓인…) — 히다/이다 관형. 어간 ≥2 (`개인`·`요인` 어간1 제외).
 *   `…국인`(한국인·외국인)은 국가+인 명사복합 → 닫힌 제외.
 * `쓴`(휩쓴·가로쓴…) — 쓸다 관형. 어간 ≥1.
 * `린`(굶주린·시달린) — ㄹ 불규칙 관형. 어간 ≥2 (`어린` 어간1·예외).
 * `른`(게으른·배부른) — 르+ㄴ. 어간 ≥2.
 * `온`(살아온·들어온) — 오다 관형. 어간 ≥2.
 * `픈`(배고픈) — 프+ㄴ. 어간 ≥2 (`바쁜` 어간1·예외).
 * `싼`(헐싼…) — 싸+ㄴ. 어간 ≥2 (`비싼` 어간1·예외).
 * `적인`(직접적인·효과적인) — 적+관형 인. 어간 ≥1. 단독 `적인`(줄바꿈 잘림)도 DROP.
 * `적`(정치적·사회적·자본주의적) — NNG+XSN. 어간 ≥2.
 *   명사 적(목적·견적·국적…)은 {@link SPACED_JEOK_NOUN_EXCLUDE} + 어간1.
 *   어간1 관형(내적 등)만 시트/`--add`로 DROP 보완.
 * `스런`(고통스런…) — 스럽다 준말 관형. 어간 ≥1. `스러운`도 관형(…운)으로 동일.
 * 조사 오탐(`붉`+`은`) 가드는 {@link ./unifyNoiseListLeftHeuristic.js}가 별도로 담당.
 * `가진`·`만한`(종성 ㄴ만)은 시민·북한과 겹쳐 여기 밖 → verbalTails·예외 수확.
 */
import { hangulOnlyNoise } from './unifyNoiseListData.js';

/** 긴 것 우선 */
const ADNOMINAL_TAILS = Object.freeze([
  '적인',
  '스런',
  '던',
  '는',
  '은',
  '된',
  '진',
  '한',
  '운',
  '낸',
  '난',
  '인',
  '쓴',
  '린',
  '른',
  '온',
  '픈',
  '싼',
  '적',
]);

/** 어간 최소 음절 — 짧은 체언 오탐 방지 */
const ADNOMINAL_TAIL_MIN_STEM = Object.freeze({
  진: 2,
  한: 2,
  운: 2,
  낸: 2,
  난: 2,
  인: 2,
  린: 2,
  른: 2,
  온: 2,
  픈: 2,
  싼: 2,
  쓴: 1,
  적인: 1,
  스런: 1,
  적: 2,
});

/**
 * 접미 -적이 아닌 명사 적 (KEEP).
 * 어간≥2 규칙과 별도로 닫힌 가드 — 어간 완화·오표기 대비.
 * @type {ReadonlySet<string>}
 */
export const SPACED_JEOK_NOUN_EXCLUDE = Object.freeze(
  new Set([
    '목적',
    '실적',
    '기적',
    '면적',
    '인적',
    '치적',
    '거적',
    '강적',
    '경적',
    '견적',
    '연적',
    '공적',
    '과적',
    '광적',
    '국적',
    '궤적',
    '극적',
    '도적',
    '무적',
    '흔적',
  ]),
);

/**
 * -한 관형 오탐 — 지명·체언 (남북+한 ≠ 하다 관형).
 * @type {ReadonlySet<string>}
 */
const SPACED_ADNOMINAL_HAN_NOUN_EXCLUDE = Object.freeze(
  new Set(['남북한']),
);

/**
 * 앞말 용언 관형(대하다·위하다·관하다·의하다·통하다).
 * 어간 1음절+한이라 {@link isSpacedLeftAdnominalNoiseEojeol} 밖.
 * 띄움 앞말에만 쓴다. 잘린·줄바꿈 붙임키에는 쓰지 않는다.
 * source: manual-heuristic
 * @type {ReadonlySet<string>}
 */
export const SPACED_LEFT_VERB_HAN_ADNOMINALS = Object.freeze(
  new Set(['대한', '위한', '관한', '의한', '통한']),
);

/**
 * @param {string} eojeol
 */
export function isSpacedLeftVerbHanAdnominalEojeol(eojeol) {
  const h = hangulOnlyNoise(eojeol);
  return Boolean(h) && SPACED_LEFT_VERB_HAN_ADNOMINALS.has(h);
}

/**
 * -인 관형 오탐 — 국가+인 명사복합 (한국+인 ≠ 히다 관형).
 * @param {string} h hangul-only
 */
function isNationalityInNoun(h) {
  return h.length >= 3 && h.endsWith('국인');
}

/**
 * @param {string} eojeol
 * @returns {boolean}
 */
export function isSpacedLeftAdnominalNoiseEojeol(eojeol) {
  const h = hangulOnlyNoise(eojeol);
  if (!h || h.length < 2) return false;
  if (SPACED_ADNOMINAL_HAN_NOUN_EXCLUDE.has(h)) return false;
  if (SPACED_JEOK_NOUN_EXCLUDE.has(h)) return false;
  if (isNationalityInNoun(h)) return false;
  // OCR/줄바꿈으로 잘린 `적인` 단독 (어간 0 — minStem 가드 밖)
  if (h === '적인') return true;

  for (const tail of ADNOMINAL_TAILS) {
    if (!h.endsWith(tail)) continue;
    const stem = h.slice(0, -tail.length);
    const stemLen = hangulOnlyNoise(stem).length;
    const minStem = ADNOMINAL_TAIL_MIN_STEM[tail] ?? 1;
    if (stemLen >= minStem) return true;
  }

  return false;
}

/**
 * 붙임키 Surface용 — `-적`/`-적인`만.
 * 전체 관형 휴리스틱을 붙임키에 쓰면 `가게주인`이 `…인`으로 오탐한다.
 * @param {string} eojeolOrKey
 */
export function isSpacedJeokAdnominalNoiseEojeol(eojeolOrKey) {
  const h = hangulOnlyNoise(eojeolOrKey);
  if (!h || h.length < 2) return false;
  if (SPACED_JEOK_NOUN_EXCLUDE.has(h)) return false;
  for (const tail of ['적인', '적']) {
    if (!h.endsWith(tail)) continue;
    const stemLen = hangulOnlyNoise(h.slice(0, -tail.length)).length;
    const minStem = ADNOMINAL_TAIL_MIN_STEM[tail] ?? 1;
    if (stemLen >= minStem) return true;
  }
  return false;
}

/**
 * 붙임키 = (관형 휴리스틱 왼쪽) + (한글 2음절+ 오른쪽).
 * verbalTailPlusNounInfix와 동일 역할 — `-적` 등을 JSON에서 휴리스틱으로 옮긴 뒤
 * `약탈적시장` 같은 붙임 후보를 유지한다.
 * @param {string} eojeolOrKey
 */
export function matchesAdnominalPlusNounInfix(eojeolOrKey) {
  const h = hangulOnlyNoise(eojeolOrKey);
  if (h.length < 4) return false;
  for (let split = 2; split <= h.length - 2; split += 1) {
    const left = h.slice(0, split);
    const right = h.slice(split);
    if (right.length < 2) continue;
    if (isSpacedLeftAdnominalNoiseEojeol(left)) return true;
  }
  return false;
}
