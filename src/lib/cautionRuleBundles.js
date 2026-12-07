import {
  MEANING_SPLIT_TOGGLE_FOLDER,
  MEANING_SPLIT_TOGGLE_ID,
  MEANING_SPLIT_TOGGLE_LABEL,
  UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  UNLISTED_COMPOUND_NOUN_CAUTION_LABEL,
  isCautionSearchItem,
} from './cautionRules.js';
import { UNLISTED_COMPOUND_NOUN_CAUTION_TIP } from './unlistedCompoundNounCaution.js';

/**
 * @param {import('./cautionRules.js').CautionItem} item
 * @param {import('./cautionRules.js').CautionGroup} group
 */
export function cautionItemBundleKey(item, group) {
  const fromItem = String(item.groupLabel ?? '').trim();
  if (fromItem) return fromItem;
  const fromGroup = String(group.title ?? '').trim();
  if (fromGroup) return fromGroup;
  return `__group:${group.id}`;
}

/**
 * @param {string} key
 * @param {import('./cautionRules.js').CautionGroup} group
 */
export function cautionBundleLabelFromKey(key, group) {
  if (key.startsWith('__group:')) {
    return String(group.id ?? '').trim();
  }
  return key;
}

/** 편집자 검토 폴더 표시 순서. 시트 첫 등장과 달라도 이 순서로 보인다. */
export const CAUTION_BUNDLE_DISPLAY_ORDER = [
  '붙여 쓰는 경우',
  '띄어 쓰는 경우',
  '앞말에 따라 띄어쓰기가 달라지는 경우',
  '띄어쓰기로 뜻이 달라지는 경우(용언 등)',
  '띄어쓰기로 뜻이 달라지는 경우(명사)',
  '헷갈리기 쉬운 경우',
];

/**
 * @param {string} label
 */
function cautionBundleDisplayRank(label) {
  const i = CAUTION_BUNDLE_DISPLAY_ORDER.indexOf(label);
  return i === -1 ? CAUTION_BUNDLE_DISPLAY_ORDER.length : i;
}

/**
 * @param {{ label: string }[]} bundles
 */
function sortCautionBundles(bundles) {
  return bundles.toSorted(
    (a, b) => cautionBundleDisplayRank(a.label) - cautionBundleDisplayRank(b.label),
  );
}

/**
 * group_label(item) → 같은 표시 이름끼리 한 폴더. 표시는 CAUTION_BUNDLE_DISPLAY_ORDER.
 * @param {import('./cautionRules.js').CautionGroup[]} groups
 */
export function buildCautionRuleBundles(groups) {
  /** @type {{ id: string, key: string, label: string, entries: { item: import('./cautionRules.js').CautionItem, group: import('./cautionRules.js').CautionGroup }[], ruleCount: number }[]} */
  const bundles = [];
  /** @type {Map<string, number>} */
  const keyToIndex = new Map();

  for (const group of groups) {
    for (const item of group.items) {
      if (!isCautionSearchItem(item)) continue;

      const key = cautionItemBundleKey(item, group);
      const label = cautionBundleLabelFromKey(key, group);
      const entry = { item, group };

      if (keyToIndex.has(key)) {
        bundles[keyToIndex.get(key)].entries.push(entry);
      } else {
        keyToIndex.set(key, bundles.length);
        bundles.push({
          id: key,
          key,
          label,
          entries: [entry],
          ruleCount: 0,
        });
      }
    }
  }

  return sortCautionBundles(
    bundles.map((bundle) => ({
      ...bundle,
      ruleCount: bundle.entries.length,
    })),
  );
}

const MEANING_SPLIT_TOGGLE_TIP =
  '사전에서 뜻이 갈리는 명사의 붙임·띄움을 자동으로 찾아 이 폴더에 카드로 보여 줍니다';

/** 「사전 자동 검색(뜻 갈림)」 칸 — 검사 규칙이 아니라 폴더 안 체크박스 */
const MEANING_SPLIT_TOGGLE_ENTRY = {
  item: {
    id: MEANING_SPLIT_TOGGLE_ID,
    label: MEANING_SPLIT_TOGGLE_LABEL,
    displayLabel: MEANING_SPLIT_TOGGLE_LABEL,
    tip: MEANING_SPLIT_TOGGLE_TIP,
  },
  group: { id: MEANING_SPLIT_TOGGLE_ID, title: MEANING_SPLIT_TOGGLE_FOLDER, items: [] },
};

/** 「사전에 없는 복합명사 붙임(검토)」 칸 — 폴더 안 체크박스 */
const UNLISTED_COMPOUND_TOGGLE_ENTRY = {
  item: {
    id: UNLISTED_COMPOUND_NOUN_CAUTION_ID,
    label: UNLISTED_COMPOUND_NOUN_CAUTION_LABEL,
    displayLabel: UNLISTED_COMPOUND_NOUN_CAUTION_LABEL,
    tip: UNLISTED_COMPOUND_NOUN_CAUTION_TIP,
  },
  group: {
    id: UNLISTED_COMPOUND_NOUN_CAUTION_ID,
    title: UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
    items: [],
  },
};

/**
 * 띄어 쓴 줄기 「앞말 뒷말」 두 낱말 쌍. 줄기가 두 낱말이 아니면 건너뛴다.
 * @param {import('./cautionRules.js').CautionItem} item
 * @returns {{ head: string, tail: string }[]}
 */
function spacedWordPairs(item) {
  /** @type {Map<string, { head: string, tail: string }>} */
  const pairs = new Map();
  for (const stem of item.stems ?? []) {
    const words = String(stem)
      .normalize('NFC')
      .split(/[ \t\u00A0\u3000]+/)
      .filter(Boolean);
    if (words.length !== 2) continue;
    pairs.set(`${words[0]} ${words[1]}`, { head: words[0], tail: words[1] });
  }
  return [...pairs.values()];
}

/**
 * 같은 낱말을 가진 항목을 공통 낱말별로 묶는다(표시용). 낱말은 항목의 stems에서 읽는다.
 * 가장 많은 항목이 공유하는 낱말부터 정하고, 앞말로 묶인 두 묶음이 뒷말을 둘 이상 같이 가지면 한 줄로 합친다.
 * 항목이 둘 미만인 낱말은 묶지 않는다.
 * @template {{ item: import('./cautionRules.js').CautionItem }} E
 * @param {E[]} entries
 * @returns {{ loose: E[], groups: { id: string, label: string, entries: E[] }[] }}
 */
export function groupEntriesByCommonWord(entries) {
  const pairsByIndex = entries.map(({ item }) => spacedWordPairs(item));
  const remaining = new Set(
    entries.map((_, i) => i).filter((i) => pairsByIndex[i].length > 0),
  );
  /** @type {{ kind: 'head' | 'tail', words: string[], members: number[] }[]} */
  const picked = [];

  for (;;) {
    /** @type {Map<string, { kind: 'head' | 'tail', word: string, members: number[] }>} */
    const buckets = new Map();
    for (const i of [...remaining].sort((a, b) => a - b)) {
      const seen = new Set();
      for (const { head, tail } of pairsByIndex[i]) {
        for (const [kind, word] of [['head', head], ['tail', tail]]) {
          const key = `${kind}:${word}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (!buckets.has(key)) {
            buckets.set(key, { kind: /** @type {'head' | 'tail'} */ (kind), word, members: [] });
          }
          buckets.get(key).members.push(i);
        }
      }
    }
    let best = null;
    for (const bucket of buckets.values()) {
      if (bucket.members.length < 2) continue;
      if (!best || bucket.members.length > best.members.length) best = bucket;
    }
    if (!best) break;
    picked.push({ kind: best.kind, words: [best.word], members: best.members });
    for (const i of best.members) remaining.delete(i);
  }

  /** @param {{ kind: string, words: string[], members: number[] }} group */
  const tailsOf = (group) => {
    const tails = new Set();
    for (const i of group.members) {
      for (const { head, tail } of pairsByIndex[i]) {
        if (group.words.includes(head)) tails.add(tail);
      }
    }
    return tails;
  };

  let merged = true;
  while (merged) {
    merged = false;
    for (let a = 0; a < picked.length && !merged; a += 1) {
      for (let b = a + 1; b < picked.length && !merged; b += 1) {
        if (picked[a].kind !== 'head' || picked[b].kind !== 'head') continue;
        const tailsB = tailsOf(picked[b]);
        let shared = 0;
        for (const tail of tailsOf(picked[a])) if (tailsB.has(tail)) shared += 1;
        if (shared < 2) continue;
        picked[a] = {
          kind: 'head',
          words: [...picked[a].words, ...picked[b].words],
          members: [...picked[a].members, ...picked[b].members],
        };
        picked.splice(b, 1);
        merged = true;
      }
    }
  }

  const grouped = new Set();
  const groups = picked
    .map((group) => {
      const members = [...group.members].sort((a, b) => a - b);
      for (const i of members) grouped.add(i);
      const label =
        group.kind === 'head'
          ? group.words.map((word) => `${word}^`).join('·')
          : `^${group.words[0]}`;
      return { id: `${group.kind}:${group.words.join('·')}`, label, members };
    })
    .sort((a, b) => a.members[0] - b.members[0])
    .map(({ id, label, members }) => ({
      id,
      label,
      entries: members.map((i) => entries[i]),
    }));

  return {
    loose: entries.filter((_, i) => !grouped.has(i)),
    groups,
  };
}

/** @template E @param {E & { item: { id: string } }} entry */
function singleEntryCell(entry) {
  return { id: entry.item.id, label: null, entries: [entry] };
}

/**
 * 편집자 검토 화면용 폴더. 뜻 갈림 체크박스를 「띄어쓰기로 뜻이 달라지는 경우(명사)」 맨 앞에 둔다.
 * 화면 칸(cells)은 항목 하나이거나(label 없음), 이 폴더만 같은 낱말 항목 묶음(wordGroups)이 한 칸(label=「^속」 꼴)이다.
 * @param {import('./cautionRules.js').CautionGroup[]} groups
 */
/**
 * @param {ReturnType<typeof buildCautionRuleBundles>[number] & {
 *   looseEntries?: unknown[],
 *   wordGroups?: unknown[],
 *   cells?: unknown[],
 * }} bundle
 * @param {{ item: object, group: object }} entry
 * @param {'start' | 'end'} [where]
 */
function prependToggleToBundle(bundle, entry, where = 'start') {
  const { loose, groups: wordGroups } = groupEntriesByCommonWord(bundle.entries);
  const entries =
    where === 'start' ? [entry, ...bundle.entries] : [...bundle.entries, entry];
  const looseEntries =
    where === 'start' ? [entry, ...loose] : [...loose, entry];
  const cells =
    where === 'start'
      ? [singleEntryCell(entry), ...loose.map(singleEntryCell), ...wordGroups]
      : [...loose.map(singleEntryCell), ...wordGroups, singleEntryCell(entry)];
  return {
    ...bundle,
    entries,
    ruleCount: bundle.ruleCount + 1,
    looseEntries,
    wordGroups,
    cells,
  };
}

export function buildCautionChecklistBundles(groups) {
  let bundles = buildCautionRuleBundles(groups).map((bundle) => ({
    ...bundle,
    looseEntries: bundle.entries,
    wordGroups: [],
    cells: bundle.entries.map(singleEntryCell),
  }));

  const meaningIndex = bundles.findIndex(
    (bundle) => bundle.label === MEANING_SPLIT_TOGGLE_FOLDER,
  );
  if (meaningIndex < 0) {
    bundles = [
      ...bundles,
      {
        id: MEANING_SPLIT_TOGGLE_FOLDER,
        key: MEANING_SPLIT_TOGGLE_FOLDER,
        label: MEANING_SPLIT_TOGGLE_FOLDER,
        entries: [MEANING_SPLIT_TOGGLE_ENTRY],
        ruleCount: 1,
        looseEntries: [MEANING_SPLIT_TOGGLE_ENTRY],
        wordGroups: [],
        cells: [singleEntryCell(MEANING_SPLIT_TOGGLE_ENTRY)],
      },
    ];
  } else {
    bundles = bundles.map((bundle, i) =>
      i === meaningIndex
        ? prependToggleToBundle(bundle, MEANING_SPLIT_TOGGLE_ENTRY, 'start')
        : bundle,
    );
  }

  const spaceIndex = bundles.findIndex(
    (bundle) => bundle.label === UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
  );
  if (spaceIndex < 0) {
    bundles = [
      ...bundles,
      {
        id: UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
        key: UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
        label: UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
        entries: [UNLISTED_COMPOUND_TOGGLE_ENTRY],
        ruleCount: 1,
        looseEntries: [UNLISTED_COMPOUND_TOGGLE_ENTRY],
        wordGroups: [],
        cells: [singleEntryCell(UNLISTED_COMPOUND_TOGGLE_ENTRY)],
      },
    ];
  } else {
    bundles = bundles.map((bundle, i) =>
      i === spaceIndex
        ? prependToggleToBundle(bundle, UNLISTED_COMPOUND_TOGGLE_ENTRY, 'start')
        : bundle,
    );
  }

  return bundles;
}
