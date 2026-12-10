/**
 * 맞춤법 결과에서 명사·대명사 등재 묶음의 어절 중간 끊김 지적을 뺀다.
 * 찾을 말이 끝난 자리 뒤, 같은 어절에 남은 한글이 없거나 닫힌 조사뿐이면 남긴다.
 * Kiwi·ruleEngine·page.text는 건드리지 않는다.
 *
 * 한계: 「9.9 시간 대 8.8 시간」처럼 어절 끝에서 맞은 대비의 「대」는
 * 사전만으로 「시간대」와 가를 수 없어 남긴다.
 */

function hangulOnlyKey(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/[^\uAC00-\uD7A3]/g, '');
}

/** 시트 dividerLabel과 같아야 한다. 동사·형용사 등재 묶음은 넣지 않는다. */
const NOUN_PRONOUN_DIVIDERS = new Set([
  '표준국어대사전 등재(명사)',
  '표준국어대사전 등재(대명사)',
]);

/**
 * 어절 끝 조사. 긴 것 우선.
 * 이다·요·들·나·고·다처럼 어미·접사와 겹치는 것은 넣지 않는다.
 * unlistedPosNounSpacing CASE_PARTICLES와 같다.
 * @type {readonly string[]}
 */
const CASE_PARTICLES = Object.freeze(
  [
    '에서부터',
    '으로부터',
    '에게서는',
    '한테서는',
    '으로서',
    '으로써',
    '에서는',
    '에서도',
    '에서만',
    '으로는',
    '으로도',
    '에게서',
    '한테서',
    '까지도',
    '에서',
    '에도',
    '에만',
    '에게',
    '한테',
    '으로',
    '로서',
    '로써',
    '부터',
    '까지',
    '처럼',
    '만큼',
    '보다',
    '대로',
    '마저',
    '조차',
    '밖에',
    '마다',
    '이나',
    '이랑',
    '하고',
    '은',
    '는',
    '이',
    '가',
    '을',
    '를',
    '의',
    '에',
    '와',
    '과',
    '도',
    '만',
    '께',
    '로',
  ].sort((a, b) => b.length - a.length || a.localeCompare(b, 'ko')),
);

function leftoverHangul(text, start, matchedText) {
  const src = String(text ?? '');
  const end = Number(start) + String(matchedText ?? '').length;
  if (!Number.isFinite(end) || end < 0) return '';
  let i = end;
  // 경제 전\n반 — 줄바꿈만 끼고 같은 어절이 이어지면 남은 한글로 본다.
  if (i < src.length && /[\n\r]/.test(src[i])) {
    let j = i;
    while (j < src.length && /[\n\r]/.test(src[j])) j += 1;
    if (j > i && /[\uAC00-\uD7A3]/.test(src[j] ?? '')) {
      i = j;
      while (i < src.length && !/[\s\n\r]/u.test(src[i])) i += 1;
      return hangulOnlyKey(src.slice(j, i));
    }
  }
  while (i < src.length && !/[\s\n\r]/u.test(src[i])) i += 1;
  return hangulOnlyKey(src.slice(end, i));
}

function leftoverIsOnlyParticles(hangul) {
  let s = hangul;
  while (s) {
    const particle = CASE_PARTICLES.find(
      (p) => s === p || (s.length > p.length && s.endsWith(p)),
    );
    if (!particle) return false;
    if (s === particle) return true;
    s = s.slice(0, -particle.length);
  }
  return true;
}

function isNounOrPronounDictGroup(group) {
  return NOUN_PRONOUN_DIVIDERS.has(String(group?.dividerLabel ?? '').trim());
}

function cutsMidEojeol(inst, pageText) {
  if (inst?.pageBoundaryJoin) return false;
  const start = Number(inst?.index);
  if (!Number.isFinite(start)) return false;
  const leftover = leftoverHangul(pageText, start, inst?.matchedText);
  if (!leftover) return false;
  return !leftoverIsOnlyParticles(leftover);
}

/**
 * @param {import('./ruleEngine.js').GroupedResult[]} groups
 * @param {import('./pdfService.js').PageData[]} pages
 * @returns {import('./ruleEngine.js').GroupedResult[]}
 */
export function pruneSpellingHitsCutMidEojeol(groups, pages) {
  const list = Array.isArray(groups) ? groups : [];
  if (!list.some((g) => g?.instances?.length && isNounOrPronounDictGroup(g))) {
    return list;
  }
  const pageByNum = new Map((pages ?? []).map((p) => [p.pageNum, p]));
  return list.flatMap((g) => {
    const instances = g?.instances ?? [];
    if (!instances.length || !isNounOrPronounDictGroup(g)) return [g];
    const kept = instances.filter((inst) => {
      const page = pageByNum.get(inst.pageNum);
      return !cutsMidEojeol(inst, page?.text ?? '');
    });
    if (kept.length === instances.length) return [g];
    return kept.length ? [{ ...g, instances: kept }] : [];
  });
}
