/** @typedef {import('../lib/tocBodyCheck.js').TocBodyGroup} TocBodyGroup */
/** @typedef {{ kind: 'section', label: string } | { kind: 'entry', group: TocBodyGroup }} TocBodyTabEntry */
/** @typedef {{ id: string, label: string, groups: TocBodyGroup[] }} TocBodyResultSection */

const DATE_FORM_RE =
  /\d{2,4}\s*년|\d{2,4}\.\s*\d{1,2}\./;

/**
 * @param {TocBodyGroup} group
 */
export function isTocAdviceGroup(group) {
  return group.tocStatus === 'match' && Boolean(group.tocAdvice);
}

/**
 * @param {TocBodyGroup} group
 * @returns {string | null}
 */
export function tocAdviceChipLabel(group) {
  const text = `${group.tocAdviceDetail?.toc ?? ''} ${group.tocAdviceDetail?.body ?? ''}`;
  if (DATE_FORM_RE.test(text)) return '날짜 형식';
  return null;
}

function isHashiraGroup(group) {
  return Boolean(group?.tocHashira);
}

/**
 * 목차 · 본문 결과 묶음 (일치 → 누락 → 수정 권고 → 불일치 예상 → 면주(하시라))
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
      (g) => !isHashiraGroup(g) && g.tocStatus === 'match' && !g.tocAdvice,
    ],
    ['missing', '누락', (g) => !isHashiraGroup(g) && g.tocStatus === 'missing'],
    ['advice', '수정 권고', (g) => !isHashiraGroup(g) && isTocAdviceGroup(g)],
    [
      'mismatch',
      '불일치 예상',
      (g) => !isHashiraGroup(g) && g.tocStatus === 'mismatch',
    ],
    ['hashira', '하시라(면주)', isHashiraGroup],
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
 * 목차 · 본문 일관성 전용 결과 목록 (일치 → 누락 → 수정 권고 → 불일치 예상)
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
 * 결과 카드 수(일치·누락·수정 권고·불일치 예상). 면주(하시라)·본문 위치 개수 아님.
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
