/**
 * 프로젝트 카드 기둥 색 ↔ 결과 뱃지·PDF 하이라이트 톤
 *
 * PDF 하이라이트는 기둥 단위(spelling / loanword / caution / consistency / auxiliary).
 * 맞춤법·통일형만 테두리(outline)로 한 단계 더 구분한다.
 *
 * @typedef {'spelling' | 'loanword' | 'caution' | 'consistency' | 'auxiliary'} ResultPillarTone
 * @typedef {
 *   | 'spelling-builtin'
 *   | 'spelling-caution'
 *   | 'spelling-loanword'
 *   | 'consistency-literal'
 *   | 'consistency-unify'
 *   | 'consistency-common'
 *   | 'auxiliary'
 * } ResultBadgeTone
 */

/**
 * @param {'spelling' | 'consistency'} source
 * @param {{ patternKind?: string } | null | undefined} [group]
 * @returns {ResultPillarTone}
 */
export function resultPillarTone(source, group) {
  if (source === 'spelling') {
    if (group?.category === 'caution') return 'caution';
    if (group?.category === 'loanword') return 'loanword';
    if (
      group?.unifyBundleKey ||
      String(group?.tip ?? '').includes('표기 통일') ||
      group?.instances?.some(
        (i) => i?.unifyBundleKey || String(i?.tip ?? '').includes('표기 통일'),
      )
    ) {
      return 'consistency';
    }
    return 'spelling';
  }
  if (group?.patternKind === 'auxiliary-verb') return 'auxiliary';
  return 'consistency';
}

/**
 * @param {'spelling' | 'consistency'} source
 * @param {{
 *   patternKind?: string,
 *   category?: string,
 *   isUnify?: boolean,
 * } | null | undefined} [group]
 * @returns {ResultBadgeTone}
 */
export function resultBadgeTone(source, group) {
  if (source === 'spelling') {
    if (group?.category === 'caution') return 'spelling-caution';
    if (group?.category === 'loanword') return 'spelling-loanword';
    return 'spelling-builtin';
  }
  if (group?.patternKind === 'auxiliary-verb') return 'auxiliary';
  if (group?.patternKind === 'phrase-slot-find') return 'consistency-common';
  if (group?.isUnify) return 'consistency-unify';
  return 'consistency-literal';
}

/**
 * 맞춤법 내장만 테두리 클래스(투명). 표기 통일은 빨간 네모를 쓰지 않음.
 * @param {ResultBadgeTone} badgeTone
 */
export function pdfHighlightHasOutline(badgeTone) {
  return badgeTone === 'spelling-builtin';
}

/**
 * @param {ResultBadgeTone | ResultPillarTone} tone
 * @returns {string}
 */
export function resultPillarToneClass(tone) {
  return `result-pillar--${tone}`;
}

/**
 * @param {ResultPillarTone} tone
 * @returns {string}
 */
export function pdfHighlightPillarClass(tone) {
  return `pdf-highlight--pillar-${tone}`;
}
