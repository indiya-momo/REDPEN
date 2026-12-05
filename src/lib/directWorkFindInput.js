import { parseCommaList } from './matchFilters.js';

/**
 * 직접 작업 「항목 찾기」 입력 — 쉼표 항목을 기존 등록 종류로만 나눈다.
 * 엔진·매칭은 그대로 두고, @는 공통 항목, -로 시작하면 찾기 제외.
 *
 * @param {string} input
 * @returns {{ literals: string[], slots: string[], excludes: string[] }}
 */
export function classifyDirectWorkFindTokens(input) {
  /** @type {string[]} */
  const literals = [];
  /** @type {string[]} */
  const slots = [];
  /** @type {string[]} */
  const excludes = [];

  for (const raw of parseCommaList(input)) {
    if (raw.startsWith('@')) {
      slots.push(raw);
      continue;
    }
    if (raw.startsWith('-')) {
      const phrase = raw.slice(1).trim();
      if (phrase) excludes.push(phrase);
      continue;
    }
    literals.push(raw);
  }

  return { literals, slots, excludes };
}
