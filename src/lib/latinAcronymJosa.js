/**
 * 영문 대문자 약어 뒤 조사(을/를/은/는)가 글자별 영어 이름 받침과 맞는지.
 * L·M·N·R(엘·엠·엔·알)만 받침 있음. 이/가는 검사하지 않음.
 * ruleEngine·시트 핫패스에 붙이지 않는다.
 */

export const LATIN_ACRONYM_JOSA_LABEL = '영문 약어 조사';
export const LATIN_ACRONYM_JOSA_TIP =
  '영문 대문자 약어 뒤 조사는 약어를 글자별로 읽은 마지막 소리의 받침에 맞춘다';

/** 낱말로 읽는 약어 — 글자별 이름이 아님 */
const WORD_READING = new Set([
  'NASA',
  'NATO',
  'UNESCO',
  'UNICEF',
  'ASEAN',
  'OPEC',
]);

/** 영어 이름에 받침이 있는 마지막 글자 */
const BATCHIM_LAST = new Set(['L', 'M', 'N', 'R']);

const ACRONYM_JOSA_RE = /(?<![A-Za-z0-9])([A-Z]{2,5})(을|를|은|는)/g;
const HANGUL_SYLLABLE = /[가-힣]/;

/**
 * @param {string} particle
 * @param {boolean} hasBatchim
 */
function expectedParticle(particle, hasBatchim) {
  if (particle === '을' || particle === '를') return hasBatchim ? '을' : '를';
  return hasBatchim ? '은' : '는';
}

/**
 * @param {string} text
 * @returns {{ index: number, matchedText: string, suggestedText: string, kind: string }[]}
 */
export function findLatinAcronymJosaHits(text) {
  if (!text) return [];
  /** @type {{ index: number, matchedText: string, suggestedText: string, kind: string }[]} */
  const hits = [];
  const re = new RegExp(ACRONYM_JOSA_RE.source, ACRONYM_JOSA_RE.flags);
  let m;
  while ((m = re.exec(text)) !== null) {
    const acronym = m[1];
    const particle = m[2];
    if (WORD_READING.has(acronym)) continue;
    if (particle === '은' && HANGUL_SYLLABLE.test(text.charAt(m.index + m[0].length))) {
      continue;
    }
    const last = acronym.charAt(acronym.length - 1);
    const expected = expectedParticle(particle, BATCHIM_LAST.has(last));
    if (expected === particle) continue;
    hits.push({
      index: m.index,
      matchedText: m[0],
      suggestedText: `${acronym}${expected}`,
      kind: 'latin-josa',
    });
  }
  return hits;
}
