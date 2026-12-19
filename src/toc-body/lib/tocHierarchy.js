/**
 * 목차 위계 — 이름(부·장·편·단계…)이 아니라 목차 모양으로 층을 나눈다.
 *
 * 1. 같은 모양으로 되풀이되는 줄을 한 층(줄기)으로 묶는다.
 *    모양 = 첫 낱말에서 번호를 뺀 꼴(「1단계」「2단계」→「#단계」, 「Chapter 1」→「chapter #」).
 *    번호 없는 머리줄(쪽수 없음)은 첫 낱말의 끝 글자로 묶는다(「첫마당」「둘마당」→「…당」).
 * 2. 목차에서 먼저 나오는 줄기가 위층이다(바깥 줄기가 안쪽 줄기를 감싼다).
 * 3. 첫 줄기보다 앞에 홀로 있는 줄은 앞 차례다.
 * 4. 이름 없이 번호만 붙은 안쪽 줄기(「1.」「(1)」)가 아래에 아무것도 거느리지 않으면
 *    머리가 아니라 번호 붙은 꼭지다.
 */

const NUM_RE = /^(?:[0-9０-９]{1,3}|[Ⅰ-Ⅻ]{1,4}|[IVXLC]{1,6})\.?$/u;
const NUMBERED_WORD_RE =
  /^(제\s?)?([0-9０-９]{1,3}|[Ⅰ-Ⅻ]{1,4}|[IVXLC]{1,6}(?=\.|$))([가-힣]{1,3})?\.?$/u;
/** 괄호 번호 「(1)」「1)」, 동그라미 번호 「①」 */
const BRACKET_NUM_RE = /^(\()?([0-9０-９]{1,2})\)$/u;
const CIRCLED_NUM_RE = /^[①-⑳]$/u;
/** 조사·어미로 끝나는 낱말은 이름표가 아니다(「바다를」「산책의」「들어가며」) */
const PARTICLE_END_RE = /[은는이가을를의에로와과도만한며고서요다]$/u;

/** @param {string} s */
function normSpace(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * 줄 모양 열쇠와 이름표. 줄기 후보가 아니면 null.
 * @param {string} title
 * @param {boolean} hasPage
 * @returns {{ key: string, label: string } | null}
 */
export function tocLineShape(title, hasPage) {
  // 「3.제목」처럼 번호 뒤에 띄어 쓰지 않은 줄도 번호와 제목을 나눈다
  const t = normSpace(title)
    .replace(/^((?:[0-9０-９]{1,3}|[Ⅰ-Ⅻ]{1,4}|[IVXLC]{1,6})\.)(?=\S)/u, '$1 ')
    // 「제 1 장」「제 1 0 장」처럼 자간을 벌린 이름표를 「제1장」「제10장」으로 붙인다
    .replace(
      /^제\s+([0-9０-９](?:\s?[0-9０-９]){0,2})\s?(?=[가-힣]{1,3}(?:\s|$))/u,
      (_, digits) => `제${digits.replace(/\s/g, '')}`,
    );
  if (!t) return null;
  const [w0 = '', w1 = ''] = t.split(' ');
  const numbered = w0.match(NUMBERED_WORD_RE);
  if (numbered) {
    const pre = numbered[1] ? '제' : '';
    // 로마 숫자(Ⅰ·I)와 아라비아 숫자는 다른 줄기다
    const digits = /^[0-9０-９]/u.test(numbered[2]) ? '#' : '#R';
    return { key: `${pre}${digits}${numbered[3] ?? ''}`, label: w0.replace(/\.$/, '') };
  }
  const bracket = w0.match(BRACKET_NUM_RE);
  if (bracket) return { key: bracket[1] ? '(#)' : '#)', label: w0 };
  if (CIRCLED_NUM_RE.test(w0)) return { key: '○#', label: w0 };
  if (/^[A-Za-z가-힣]{2,10}$/u.test(w0) && NUM_RE.test(w1)) {
    return {
      key: `${w0.toLowerCase()} #`,
      label: `${w0} ${w1.replace(/\.$/, '')}`,
    };
  }
  if (!hasPage && /^[가-힣]{2,4}$/u.test(w0) && !PARTICLE_END_RE.test(w0)) {
    return { key: `…${w0.slice(-1)}`, label: w0 };
  }
  return null;
}

/**
 * 번호로 시작하는 줄(「I.」「1.」「(1)」「1)」「①」「Chapter 3」)인지.
 * @param {string} title
 */
export function isNumberedTocShape(title) {
  const shape = tocLineShape(title, true);
  return Boolean(shape && shape.key.includes('#'));
}

/**
 * @typedef {{ index: number, key: string, label: string, level: number }} TocSeriesHit
 */

/** 이름표 없이 번호만 있는 줄기 */
const BARE_NUMBER_KEYS = new Set(['#', '#R', '(#)', '#)', '○#']);

/**
 * 줄기 안의 어떤 줄도 바로 아래에 꼭지(쪽수 있는 줄)나 더 안쪽 줄기를 거느리지 않는지.
 * 쪽수 없는 다른 줄(부제·장식)은 건너뛰고 본다.
 * @param {{ title: string, tocPage: number | null }[]} entries
 * @param {[string, { first: number, members: { index: number }[] }][]} ranked
 * @param {number} rank
 */
function isLeafSeries(entries, ranked, rank) {
  /** @type {Map<number, number>} 항목 → 줄기 순위 */
  const rankAt = new Map();
  ranked.forEach(([, g], r) => g.members.forEach((m) => rankAt.set(m.index, r)));
  for (const m of ranked[rank][1].members) {
    for (let j = m.index + 1; j < entries.length; j++) {
      const r = rankAt.get(j);
      if (r != null) {
        if (r > rank) return false;
        break;
      }
      const page = entries[j].tocPage;
      if (page != null && Number.isFinite(page)) return false;
    }
  }
  return true;
}

/**
 * 목차 항목마다 줄기와 층(1부터). 줄기에 들지 않으면 없다.
 * @param {{ title: string, tocPage: number | null }[]} entries
 * @returns {{ hits: Map<number, TocSeriesHit>, levels: number, firstIndex: number }}
 */
export function tocSeriesLevels(entries) {
  /** @type {Map<string, { first: number, members: { index: number, label: string }[] }>} */
  const groups = new Map();
  (entries ?? []).forEach((e, index) => {
    const hasPage = e.tocPage != null && Number.isFinite(e.tocPage);
    const shape = tocLineShape(e.title, hasPage);
    if (!shape) return;
    const g = groups.get(shape.key) ?? { first: index, members: [] };
    g.members.push({ index, label: shape.label });
    groups.set(shape.key, g);
  });
  const ranked = [...groups.entries()]
    .filter(([, g]) => new Set(g.members.map((m) => m.label)).size >= 2)
    .sort((a, b) => a[1].first - b[1].first);
  const series = ranked.filter(
    ([key], i) => i === 0 || !BARE_NUMBER_KEYS.has(key) || !isLeafSeries(entries, ranked, i),
  );
  /** @type {Map<number, TocSeriesHit>} */
  const hits = new Map();
  series.forEach(([key, g], i) => {
    for (const m of g.members) {
      hits.set(m.index, { index: m.index, key, label: m.label, level: i + 1 });
    }
  });
  return {
    hits,
    levels: series.length,
    firstIndex: series.length ? series[0][1].first : -1,
  };
}
