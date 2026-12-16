/** @typedef {import('../lib/tocBodyCheck.js').TocBodyGroup} TocBodyGroup */
/** @typedef {{ kind: 'section', label: string } | { kind: 'entry', group: TocBodyGroup }} TocBodyTabEntry */
/** @typedef {{ id: string, label: string, groups: TocBodyGroup[] }} TocBodyResultSection */

/**
 * 「수정 권고」 묶음에 들어갈 항목
 * - 판정이 불일치 예상인 것(쪽수·글자·표기가 목차와 다름)
 * - 판정은 일치인데 목차 머리말·뒷부분이 본문 제목과 다른 것
 * (대소문자 「통일 권장」은 일치 묶음에 그대로 둔다)
 * @param {TocBodyGroup} group
 */
export function isTocAdviceGroup(group) {
  if (group.tocStatus === 'mismatch') return true;
  return group.tocStatus === 'match' && (group.tocAdvice === 'prefix' || group.tocAdvice === 'suffix');
}

/** 불일치 예상 판정의 까닭 → 수정 권고 카드의 표시 */
const TOC_MISMATCH_TAG_LABELS = {
  'page-differs': '쪽수 다름',
  'notation-inconsistent': '표기 다름',
  'body-mention-only': '본문 언급만',
};

/**
 * 수정 권고 카드의 작은 표시 — 까닭마다 하나씩
 * @param {TocBodyGroup} group
 * @returns {string[]}
 */
export function tocAdviceTagLabels(group) {
  /** @type {string[]} */
  const tags = [];
  if (group.tocStatus === 'mismatch') {
    tags.push(TOC_MISMATCH_TAG_LABELS[group.tocMismatchReason ?? ''] ?? '글자 다름');
  }
  if (group.tocAdvice === 'prefix') tags.push('머리말');
  if (group.tocAdvice === 'suffix') {
    tags.push(group.tocAdviceDetail?.kind === 'date-format' ? '날짜 형식' : '뒷부분');
  }
  return tags;
}

function isHashiraGroup(group) {
  return Boolean(group?.tocHashira);
}

/**
 * 목차 · 본문 결과 묶음 (일치 → 누락 → 수정 권고 → 면주(하시라))
 * 불일치 예상 판정은 따로 묶지 않고 「수정 권고」에 넣는다.
 * @param {TocBodyGroup[]} tocBodyResults
 * @returns {TocBodyResultSection[]}
 */
export function buildTocBodyResultSections(tocBodyResults) {
  const list = Array.isArray(tocBodyResults) ? tocBodyResults : [];
  /** @type {[string, string, (g: TocBodyGroup) => boolean][]} */
  const specs = [
    [
      'match',
      '일치',
      (g) => !isHashiraGroup(g) && g.tocStatus === 'match' && !isTocAdviceGroup(g),
    ],
    ['missing', '누락', (g) => !isHashiraGroup(g) && g.tocStatus === 'missing'],
    ['advice', '수정 권고', (g) => !isHashiraGroup(g) && isTocAdviceGroup(g)],
    ['hashira', '면주(하시라)', isHashiraGroup],
  ];
  return specs
    .map(([id, label, pred]) => ({
      id,
      label,
      groups: list.filter(pred),
    }))
    .filter((section) => section.groups.length > 0);
}

/**
 * 목차 · 본문 일관성 전용 결과 목록 (일치 → 누락 → 수정 권고)
 * @param {TocBodyGroup[]} tocBodyResults
 * @returns {TocBodyTabEntry[]}
 */
export function buildTocBodyTabEntries(tocBodyResults) {
  /** @type {TocBodyTabEntry[]} */
  const entries = [];
  for (const section of buildTocBodyResultSections(tocBodyResults)) {
    entries.push({ kind: 'section', label: section.label });
    for (const group of section.groups) {
      entries.push({ kind: 'entry', group });
    }
  }
  return entries;
}

function isListedTocBodyGroup(group) {
  return group?.tocStatus !== 'outline-extra' && !isHashiraGroup(group);
}

/**
 * 결과 카드 수(일치·누락·수정 권고). 면주(하시라)·본문 위치 개수 아님.
 * @param {TocBodyTabEntry[] | TocBodyResultSection[]} entriesOrSections
 */
export function countTocBodyTabFindings(entriesOrSections) {
  return entriesOrSections.reduce((n, row) => {
    if (row.kind === 'section') return n;
    if (row.kind === 'entry') {
      return isListedTocBodyGroup(row.group) ? n + 1 : n;
    }
    if (row.id === 'hashira') return n;
    if (Array.isArray(row.groups)) {
      return n + row.groups.filter(isListedTocBodyGroup).length;
    }
    return n;
  }, 0);
}
