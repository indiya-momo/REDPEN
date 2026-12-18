import { addManualFinding, canAddManualFinding } from './addManualFinding.js';
import {
  manualGlyphShape,
  removeManualInstance,
  unifyManualListKey,
} from './findingsSink.js';
import { checkIdFromOrigin } from './manualCheckOrigin.js';
import { MANUAL_SOURCE, unifyManualMemo } from './types.js';
import { manualUserMemo } from './textPartDiff.js';

/**
 * 표기 통일 첫 등장(바꿀 곳) 메모. 이미 적은 사용자 메모가 있으면 그걸 쓴다.
 * @param {object | null | undefined} inst
 * @param {import('../ruleEngine.js').GroupedResult[] | null | undefined} groups
 */
export function unifyEditMemo(inst, groups) {
  const user = manualUserMemo(inst?.tip);
  if (user) return user;
  const key = unifyManualListKey(
    inst?.matchedText ?? inst?.find,
    inst?.suggestedText ?? inst?.replace,
  );
  if (!key || key === '\0') return '';
  /** @type {object[]} */
  const siblings = [];
  for (const group of groups ?? []) {
    for (const row of group.instances ?? []) {
      const rowKey = unifyManualListKey(
        row.matchedText ?? row.find ?? group.find,
        row.suggestedText ?? row.replace ?? group.replace,
      );
      if (rowKey !== key) continue;
      siblings.push(row);
    }
  }
  const fromUnify =
    inst?.fromUnify === true || siblings.some((row) => row.fromUnify === true);
  if (!fromUnify) return '';
  const list = siblings.length ? siblings : [inst];
  const counted = list.reduce((max, row) => {
    const n = Number(row?.unifyGroupCount);
    return Number.isFinite(n) && n > max ? n : max;
  }, list.length);
  const sorted = list.toSorted((a, b) => {
    const page = Number(a.pageNum) - Number(b.pageNum);
    if (page) return page;
    return Number(a.index ?? a.start) - Number(b.index ?? b.start);
  });
  const firstChange =
    sorted.find((row) => {
      const find = String(row.matchedText ?? row.find ?? '');
      const replace = String(row.suggestedText ?? row.replace ?? '');
      return find !== replace;
    }) ?? sorted[0];
  if (!firstChange) return '';
  const same =
    Number(firstChange.pageNum) === Number(inst?.pageNum) &&
    Number(firstChange.index ?? firstChange.start) ===
      Number(inst?.index ?? inst?.start);
  if (!same) return '';
  return unifyManualMemo(counted);
}

/**
 * 리스트 카드 → 입력창에 채울 초안.
 * @param {{ pageNum?: number, index?: number, matchedText?: string, find?: string, suggestedText?: string, replace?: string, tip?: string } | null | undefined} inst
 * @returns {{
 *   draft: import('./types.js').TextHit,
 *   replace: string,
 *   tip: string,
 *   editingTarget: { pageNum: number, index: number },
 * } | null}
 */
export function instanceToEditDraft(inst, groups) {
  const matchedText = String(inst?.matchedText ?? inst?.find ?? '');
  const pageNum = Number(inst?.pageNum);
  const indexRaw = Number(inst?.index);
  const startRaw = Number(inst?.start);
  const start = Number.isFinite(startRaw) ? startRaw : indexRaw;
  const endRaw = Number(inst?.end);
  const end =
    Number.isFinite(endRaw) && Number.isFinite(start) && endRaw > start
      ? endRaw
      : Number.isFinite(start) && matchedText
        ? start + matchedText.length
        : NaN;
  if (
    !matchedText ||
    !Number.isFinite(pageNum) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end)
  ) {
    return null;
  }
  const findingIndex = Number.isFinite(indexRaw) ? indexRaw : start;
  const checkId = checkIdFromOrigin(inst);
  return {
    draft: {
      pageNum,
      start,
      end,
      matchedText,
      ...(inst?.fromHighlight ? { fromHighlight: true } : {}),
      ...(inst?.fromUnify === true ? { fromUnify: true } : {}),
      ...(checkId ? { checkId } : {}),
      ...manualGlyphShape(inst),
    },
    replace: String(inst?.suggestedText ?? inst?.replace ?? ''),
    tip: unifyEditMemo(inst, groups),
    editingTarget: { pageNum, index: findingIndex },
  };
}

/**
 * 고친 내용으로 그 카드를 덮어쓴다. 거부면 목록을 그대로 둔다.
 * @param {import('../ruleEngine.js').GroupedResult[]} groups
 * @param {{ pageNum?: number, index?: number } | null | undefined} editingTarget
 * @param {import('./types.js').ManualFinding} manual
 * @param {{ text?: string, visualText?: string } | null | undefined} [page]
 */
export function commitEditedManual(groups, editingTarget, manual, page) {
  if (!canAddManualFinding(manual, page)) return groups ?? [];
  const next = editingTarget
    ? removeManualInstance(groups, editingTarget)
    : groups ?? [];
  return addManualFinding(next, { ...manual, source: MANUAL_SOURCE }, page);
}
