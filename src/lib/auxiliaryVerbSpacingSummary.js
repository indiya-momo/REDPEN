/**
 * 본조 결과 — 그룹 안에서 잡힌 matchedText 기준 띄움/붙임 표면 건수.
 * (1차 regex는 대부분 띄움만 잡음. 붙임 건은 붙은 표면 매치·3음절 칸 등.)
 */

/**
 * @param {readonly import('./ruleEngine.js').MatchInstance[] | null | undefined} instances
 * @param {(inst: import('./ruleEngine.js').MatchInstance) => boolean} [isSolid]
 */
export function countAuxiliaryMatchedSpacingSurfaces(instances, isSolid) {
  let spaced = 0;
  let glued = 0;
  let spacedSolid = 0;
  let gluedSolid = 0;
  for (const inst of instances ?? []) {
    const m = String(inst.matchedText ?? '').trim();
    if (!m) continue;
    const solid = typeof isSolid === 'function' && isSolid(inst);
    if (/\s/.test(m)) {
      spaced += 1;
      if (solid) spacedSolid += 1;
    } else {
      glued += 1;
      if (solid) gluedSolid += 1;
    }
  }
  return { spaced, glued, spacedSolid, gluedSolid };
}

/** @param {{ spaced: number, glued: number }} counts */
export function formatAuxiliarySpacingBreakdown(counts) {
  const { spaced, glued } = counts;
  if (spaced <= 0 && glued <= 0) return '';
  const parts = [];
  if (spaced > 0) parts.push(`띄움 ${spaced}건`);
  if (glued > 0) parts.push(`붙임 ${glued}건`);
  return parts.join(' · ');
}

/** @param {{ spaced: number, glued: number }} counts */
export function shouldShowAuxiliarySpacingBreakdown(counts) {
  return counts.spaced > 0 || counts.glued > 0;
}

export const AUXILIARY_SPACING_BREAKDOWN_TIP =
  '띄움·붙임은 검사로 남은 표면입니다. 합성어는 사전에 등재되어 붙여 쓰기로 표시된 개수이며, 있을 때만 붙습니다.';

/**
 * @param {{ spaced: number, glued: number }} counts
 */
export function formatAuxiliaryDocSpacingBreakdown(counts) {
  return formatAuxiliarySpacingBreakdown(counts);
}

/**
 * @param {string} key
 * @param {string} label
 * @param {number} count
 * @param {string} [sep]
 * @returns {{ key: string, label: string, count: number, sep: string }}
 */
function spacingLinePart(key, label, count, sep = ' I ') {
  return { key, label, count, sep };
}

/**
 * 검사로 남은 표면. 붙임과 합성어가 같으면 합성어만, 다르면 붙임만 둔다.
 * @param {{ spaced: number, glued: number, spacedSolid?: number, gluedSolid?: number } | null | undefined} match
 * @returns {{ key: string, label: string, count: number, sep: string }[]}
 */
export function listAuxiliarySpacingLineParts(match) {
  if (!match || !shouldShowAuxiliarySpacingBreakdown(match)) return [];
  /** @type {{ key: string, label: string, count: number, sep: string }[]} */
  const parts = [];
  if (match.spaced > 0) {
    parts.push(spacingLinePart('spaced', '띄움', match.spaced, ''));
    if ((match.spacedSolid ?? 0) > 0) {
      parts.push(
        spacingLinePart('spaced-solid', '합성어', match.spacedSolid, ' - '),
      );
    }
  }
  const gluedSolid = match.gluedSolid ?? 0;
  if (gluedSolid > 0 && match.glued === gluedSolid) {
    parts.push(
      spacingLinePart(
        'glued-solid',
        '합성어',
        gluedSolid,
        parts.length ? ' I ' : '',
      ),
    );
  } else if (match.glued > 0) {
    parts.push(
      spacingLinePart('glued', '붙임', match.glued, parts.length ? ' I ' : ''),
    );
  }
  return parts;
}

/**
 * @param {{ doc?: { spaced: number, glued: number } | null, match?: { spaced: number, glued: number, spacedSolid?: number, gluedSolid?: number } | null }} param
 */
export function formatAuxiliarySpacingDualLine({ match }) {
  return listAuxiliarySpacingLineParts(match)
    .map((part, index) => `${index > 0 ? part.sep : ''}${part.label} ${part.count}`)
    .join('');
}