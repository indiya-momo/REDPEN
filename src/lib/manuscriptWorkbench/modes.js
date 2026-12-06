import { MANUAL_BADGE_LABEL } from './types.js';

/** 원고 작업대 모드 레지스트리 — 1차는 찾기·텍스트 수정·조판 기호. */

/**
 * @typedef {'search' | 'add' | 'paraSplit' | 'paraGap' | 'indent'} ManuscriptToolboxIconId
 * @typedef {{
 *   id: string,
 *   label: string,
 *   iconId: ManuscriptToolboxIconId,
 *   layoutKind?: import('../layoutMark/layoutMarkTypes.js').LayoutMarkKind,
 * }} ManuscriptToolboxMode
 */

/** @type {readonly ManuscriptToolboxMode[]} */
export const MANUSCRIPT_TOOLBOX_MODES = Object.freeze([
  { id: 'search', label: '찾기', iconId: 'search' },
  { id: 'manual-add', label: MANUAL_BADGE_LABEL, iconId: 'add' },
  {
    id: 'layout-paraSplit',
    label: '줄바꿈',
    iconId: 'paraSplit',
    layoutKind: 'paraSplit',
  },
  {
    id: 'layout-paraGap',
    label: '행갈이',
    iconId: 'paraGap',
    layoutKind: 'paraGap',
  },
  {
    id: 'layout-indent',
    label: '들여쓰기',
    iconId: 'indent',
    layoutKind: 'indent',
  },
]);

/** @param {string | null | undefined} modeId */
export function isManuscriptToolboxMode(modeId) {
  return MANUSCRIPT_TOOLBOX_MODES.some((mode) => mode.id === modeId);
}

/** @param {string | null | undefined} modeId */
export function layoutKindFromMode(modeId) {
  const row = MANUSCRIPT_TOOLBOX_MODES.find((m) => m.id === modeId);
  return row?.layoutKind ?? null;
}

/** @param {string | null | undefined} modeId */
export function isLayoutMarkMode(modeId) {
  return layoutKindFromMode(modeId) != null;
}
