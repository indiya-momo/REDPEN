import cautionRulesJson from '../data/caution-rules.json';
import { tailRegexFragmentForFind } from './compoundPatternCommon.js';
import { compileLiteralFindBody } from './regexFromFind.js';
import {
  UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  UNLISTED_COMPOUND_NOUN_CAUTION_LABEL,
} from './unlistedCompoundNounCaution.js';

export {
  UNLISTED_COMPOUND_NOUN_CAUTION_FOLDER,
  UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  UNLISTED_COMPOUND_NOUN_CAUTION_LABEL,
};

/**
 * @typedef {'any-before' | 'spaced-before' | 'attached-before' | 'stem-list' | 'fixed-phrase' | 'sentence-end' | 'numeral-det-before' | 'kiwi-doe-dwae' | 'kiwi-bakke' | 'kiwi-keonyeong' | 'kiwi-tuseongi' | 'kiwi-garyang' | 'kiwi-jungdo' | 'kiwi-depend' | 'kiwi-majeo' | 'kiwi-gatda' | 'kiwi-aniyo' | 'kiwi-verb' | 'kiwi-nnb'} CautionMatchMode
 * @typedef {{ id: string, label: string, stems?: string[], tip?: string, enabled?: boolean, matchMode?: CautionMatchMode, displayLabel?: string, groupLabel?: string, inventoryOnly?: boolean, except?: string[] }} CautionItem
 * @typedef {{ id: string, title?: string, tip?: string, hideGroupTitle?: boolean, tipInline?: boolean, items: CautionItem[] }} CautionGroup
 * @typedef {{ id: string, label: string, stems: string[], tip: string, groupId: string, enabled: boolean, matchMode: CautionMatchMode, displayLabel: string, inventoryOnly: boolean, except?: string[] }} CautionRule
 */
/** 고유어 수관형사 (긴 것 우선). 한글 맞춤법 제43항 N1 + 몇·한두·두세·서너 */
const NUMERAL_DETERMINER_ALT =
  '예닐곱|대여섯|한두|두세|서너|네댓|너댓|다섯|여섯|일곱|여덟|아홉|스무|스물|서른|마흔|예순|일흔|여든|아흔|한|두|세|네|석|넉|열|몇|쉰';

/** @param {unknown} raw */
function normalizeGroups(raw) {
  if (Array.isArray(raw)) {
    return raw.map((row) => ({
      id: row.id,
      tip: row.tip,
      items: [
        {
          id: row.id,
          label: row.label,
          enabled: row.enabled === true,
        },
      ],
    }));
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.groups)) {
    return raw.groups.map((group) => ({
      ...group,
      items: markInventoryItems(
        (group.items ?? []).map((item) => normalizeCautionItem(item)),
      ),
    }));
  }
  return [];
}

/** @param {CautionItem} item */
function cautionStemsFromItem(item) {
  if (Array.isArray(item.stems) && item.stems.length > 0) {
    return item.stems.map((s) => String(s).trim()).filter(Boolean);
  }
  const label = String(item.label ?? '').trim();
  return label ? [label] : [];
}

/** @param {CautionItem[]} items */
export function markInventoryItems(items) {
  const covered = new Set();
  for (const it of items) {
    if (it.inventoryOnly) continue;
    const bundled =
      Boolean(it.displayLabel?.trim()) ||
      (Array.isArray(it.stems) && it.stems.length > 1);
    if (!bundled) continue;
    for (const s of it.stems?.length ? it.stems : [it.label]) {
      covered.add(s);
    }
  }

  return items.map((it) => {
    if (it.inventoryOnly === true) return { ...it, inventoryOnly: true };
    const bundled =
      Boolean(it.displayLabel?.trim()) ||
      (Array.isArray(it.stems) && it.stems.length > 1);
    if (bundled) return { ...it, inventoryOnly: false };

    const label = String(it.label || '').trim();
    let inventoryOnly = false;
    if (covered.has(label)) inventoryOnly = true;
    else {
      for (const s of covered) {
        if (label.startsWith(s)) {
          inventoryOnly = true;
          break;
        }
      }
    }
    return { ...it, inventoryOnly };
  });
}

/** @param {CautionRule | CautionItem} item */
export function isCautionSearchItem(item) {
  return item.inventoryOnly !== true;
}

/** @param {string} [mode] */
export function normalizeMatchMode(mode) {
  const v = String(mode ?? '').trim().toLowerCase();
  // 긴 이름 먼저 (space-stem ⊃ space)
  if (
    v === 'stem-list' ||
    v === 'stems' ||
    v === 'ap-stems' ||
    v === 'spaced-stem' ||
    v === 'space-stem' ||
    v === 'stem' ||
    v === 'spaced-compound'
  ) {
    return 'stem-list';
  }
  if (v === 'ap-space' || v === 'spaced-before' || v === 'spaced') {
    return 'spaced-before';
  }
  if (
    v === 'ap-attach' ||
    v === 'before-attached' ||
    v === 'ap-attached' ||
    v === 'attached-before' ||
    v === 'attached' ||
    v === 'glue' ||
    v === 'glued' ||
    v === '붙임'
  ) {
    return 'attached-before';
  }
  if (
    v === 'fixed-phrase' ||
    v === 'fixed' ||
    v === 'phrase' ||
    v === 'fixedphrase'
  ) {
    return 'fixed-phrase';
  }
  if (v === 'ap-any' || v === 'any-before' || v === 'any') {
    return 'any-before';
  }
  if (
    v === 'sentence-end' ||
    v === 'sent-end' ||
    v === 'end' ||
    v === '문장끝'
  ) {
    return 'sentence-end';
  }
  if (
    v === 'numeral-det-before' ||
    v === 'num-det-before' ||
    v === 'mmn-before' ||
    v === '수관형사'
  ) {
    return 'numeral-det-before';
  }
  if (
    v === 'kiwi-doe-dwae' ||
    v === 'kiwi-doei' ||
    v === 'doe-dwae' ||
    v === '되돼'
  ) {
    return 'kiwi-doe-dwae';
  }
  if (v === 'kiwi-bakke' || v === 'kiwi-밖에') return 'kiwi-bakke';
  if (v === 'kiwi-keonyeong' || v === 'kiwi-커녕') return 'kiwi-keonyeong';
  if (v === 'kiwi-tuseongi' || v === 'kiwi-투성이') return 'kiwi-tuseongi';
  if (
    v === 'kiwi-garyang' ||
    v === 'kiwi-가량' ||
    v === 'kiwi-쯤'
  ) {
    return 'kiwi-garyang';
  }
  if (v === 'kiwi-jungdo' || v === 'kiwi-정도') return 'kiwi-jungdo';
  if (v === 'kiwi-depend' || v === 'kiwi-만큼') return 'kiwi-depend';
  if (v === 'kiwi-majeo' || v === 'kiwi-마저') return 'kiwi-majeo';
  if (v === 'kiwi-gatda' || v === 'kiwi-같다' || v === 'kiwi-같은') {
    return 'kiwi-gatda';
  }
  if (v === 'kiwi-aniyo' || v === 'kiwi-아니오') return 'kiwi-aniyo';
  if (v === 'kiwi-verb' || v === 'kiwi-용언') return 'kiwi-verb';
  if (v === 'kiwi-nnb' || v === 'kiwi-주기') return 'kiwi-nnb';
  // 레거시: space 단독 = ap-space 와 동일
  if (v === 'space') {
    return 'spaced-before';
  }
  return 'any-before';
}

/** @param {CautionItem} item */
function parseExceptField(item) {
  const raw = item.except;
  if (Array.isArray(raw)) {
    const list = raw.map((s) => String(s).trim()).filter(Boolean);
    return list.length ? list : undefined;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const list = raw
      .split(/[,，\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length ? list : undefined;
  }
  return undefined;
}

function normalizeCautionItem(item) {
  const matchMode = normalizeMatchMode(item.matchMode);
  const stems = cautionStemsFromItem(item);
  const except = parseExceptField(item);
  const tip = String(item.tip ?? '').trim();
  return {
    ...item,
    label: stems[0] ?? item.label,
    stems,
    matchMode,
    displayLabel: item.displayLabel?.trim() || cautionDisplayLabel(item),
    inventoryOnly: item.inventoryOnly === true,
    ...(except ? { except } : {}),
    ...(tip ? { tip } : {}),
  };
}

/** @param {CautionItem} item @param {CautionGroup} [group] */
export function cautionItemTip(item, group) {
  const itemTip = String(item.tip ?? '').trim();
  if (itemTip) return itemTip;
  return String(group?.tip ?? '').trim();
}

/** @param {{ label: string, matchMode?: CautionMatchMode, displayLabel?: string }} item */
export function cautionDisplayLabel(item) {
  if (item.displayLabel?.trim()) return item.displayLabel.trim();
  if (
    item.matchMode === 'fixed-phrase' ||
    item.matchMode === 'stem-list' ||
    item.matchMode === 'kiwi-doe-dwae' ||
    item.matchMode === 'kiwi-verb' ||
    item.matchMode === 'kiwi-nnb' ||
    item.matchMode === 'kiwi-aniyo' ||
    item.matchMode === 'kiwi-bakke' ||
    item.matchMode === 'kiwi-keonyeong' ||
    item.matchMode === 'kiwi-tuseongi' ||
    item.matchMode === 'kiwi-garyang' ||
    item.matchMode === 'kiwi-jungdo' ||
    item.matchMode === 'kiwi-depend' ||
    item.matchMode === 'kiwi-majeo' ||
    item.matchMode === 'kiwi-gatda'
  ) {
    return item.label;
  }
  if (item.matchMode === 'spaced-before') {
    return `^${item.label}`;
  }
  if (item.matchMode === 'attached-before') {
    return `∨${item.label}`;
  }
  return item.label;
}

/** @param {CautionGroup} group */
export function cautionGroupDisplayLabel(group) {
  if (group.hideGroupTitle !== true) {
    const title = String(group.title ?? '').trim();
    if (title) return title;
    const tip = String(group.tip ?? '').trim();
    if (tip && tip.length <= 20 && !tip.includes('\n')) return tip;
  }
  return String(group.id ?? '').trim();
}

/** @type {CautionGroup[]} */
export const CAUTION_GROUPS = normalizeGroups(cautionRulesJson);

/** @type {Map<string, CautionGroup>} */
const CAUTION_GROUP_BY_ID = new Map(
  CAUTION_GROUPS.map((group) => [group.id, group]),
);

/** @param {typeof cautionRulesJson} raw */
export function cautionRulesFingerprint(raw = cautionRulesJson) {
  let hash = 0;
  const payload = JSON.stringify(raw);
  for (let i = 0; i < payload.length; i += 1) {
    hash = (Math.imul(31, hash) + payload.charCodeAt(i)) | 0;
  }
  return `${payload.length}:${hash}`;
}

export const CAUTION_RULES_FP = cautionRulesFingerprint();
export const CAUTION_ENABLED_POLICY_VERSION = 7;

/** 기본 끔 칸. 「되, 돼」도 기본 켬. */
export const CAUTION_DEFAULT_OFF_IDS = new Set();

/** @param {string} id */
export function isCautionDefaultOn(id) {
  if (id === MEANING_SPLIT_TOGGLE_ID) return true;
  if (id === UNLISTED_COMPOUND_NOUN_CAUTION_ID) return true;
  return !CAUTION_DEFAULT_OFF_IDS.has(id);
}

/** @type {CautionRule[]} */
export const CAUTION_RULES = CAUTION_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    id: item.id,
    label: item.label,
    stems: item.stems ?? cautionStemsFromItem(item),
    tip: cautionItemTip(item, group),
    groupId: group.id,
    enabled: item.enabled === true,
    matchMode: item.matchMode ?? 'any-before',
    displayLabel: item.displayLabel ?? cautionDisplayLabel(item),
    inventoryOnly: item.inventoryOnly === true,
    ...(item.groupLabel?.trim() ? { groupLabel: item.groupLabel.trim() } : {}),
    ...(item.except?.length ? { except: item.except } : {}),
  })),
);

/** 검사 체크박스 대상만 */
export const CAUTION_SEARCH_RULES = CAUTION_RULES.filter(isCautionSearchItem);

const MEANING_CHANGE_FOLDER_PREFIX = '띄어쓰기로 뜻이 달라지는 경우';

/**
 * 「띄어쓰기로 뜻이 달라지는 경우」와 「…(명사)」「…(용언 등)」을 같은 폴더로 본다.
 * @param {string | null | undefined} label
 */
export function isMeaningChangeFolder(label) {
  return String(label ?? '').trim().startsWith(MEANING_CHANGE_FOLDER_PREFIX);
}

/**
 * 사전 자동 검색이 건너뛸, 뜻이 달라지는 폴더의 띄어 쓴 줄기.
 * 칸이 꺼져 있어도 폴더에 있으면 건너뛴다.
 * @returns {ReadonlySet<string>}
 */
export function dictAutoSearchSkipSpacedSurfaces() {
  const out = new Set();
  for (const rule of CAUTION_RULES) {
    if (!isMeaningChangeFolder(rule.groupLabel)) continue;
    for (const stem of rule.stems ?? []) {
      const surface = String(stem)
        .normalize('NFC')
        .replace(/[ \t\u00A0\u3000]+/g, ' ')
        .trim();
      if (surface && /\s/.test(surface)) out.add(surface);
    }
  }
  return out;
}

/** @param {string} s */
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 「사전 자동 검색(뜻 갈림)」 체크박스. 검사 규칙 행이 아니라 이 폴더 안의 켜기·끄기 칸이다.
 * cautionEnabled에 이 키로 저장하고, 값이 없으면 켜짐.
 */
export const MEANING_SPLIT_TOGGLE_ID = 'dict-auto-search-meaning-split';
export const MEANING_SPLIT_TOGGLE_LABEL = '사전 자동 검색(뜻 갈림)';
export const MEANING_SPLIT_TOGGLE_FOLDER = '띄어쓰기로 뜻이 달라지는 경우(명사)';

/**
 * 편집자 검토 칸의 켜짐 여부. 뜻 갈림·사전에 없는 명사+명사는 값이 없으면 켜짐.
 * 나머지 검색 칸은 저장 true만 켠다.
 * @param {Record<string, boolean> | null | undefined} cautionEnabled
 * @param {string} id
 */
export function isCautionToggleOn(cautionEnabled, id) {
  if (id === MEANING_SPLIT_TOGGLE_ID) return cautionEnabled?.[id] !== false;
  if (id === UNLISTED_COMPOUND_NOUN_CAUTION_ID) {
    return cautionEnabled?.[id] !== false;
  }
  return cautionEnabled?.[id] === true;
}

/** @returns {Record<string, boolean>} */
export function defaultCautionEnabled() {
  return {
    ...Object.fromEntries(
      CAUTION_RULES.map((r) => [r.id, isCautionDefaultOn(r.id)]),
    ),
    [MEANING_SPLIT_TOGGLE_ID]: true,
    [UNLISTED_COMPOUND_NOUN_CAUTION_ID]: true,
  };
}

/** @param {unknown} value */
function toEnabledBool(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

/**
 * @param {Record<string, boolean>} [saved]
 * @param {string | null | undefined} [savedFingerprint]
 * @param {number | null | undefined} [savedPolicyVersion]
 * @returns {Record<string, boolean>}
 */
const CAUTION_ID_ALIASES = {
  'caution-spaced-itta': 'verb-boda3',
  'caution-spaced-ju': 'verb-boda4',
  'caution-spaced-jun': 'verb-boda4',
  'verb-itta': 'verb-boda3',
  'verb-bo': 'verb-boda1',
  'verb-bonda': 'verb-boda2',
  'verb-ju': 'verb-boda4',
  'verb-jun': 'verb-boda4',
  'verb-juda1': 'verb-boda4',
  'verb-juda2': 'verb-boda4',
  'verb-ha': 'verb-boda5',
  'verb-han': 'verb-boda5',
  'verb-hada1': 'verb-boda5',
  'verb-hada2': 'verb-boda5',
  'verb-hada3': 'verb-boda5',
  'verb-du': 'verb-boda6',
  'verb-duda': 'verb-boda6',
  'verb-duda2': 'verb-boda6',
  'verb-noh': 'verb-boda9',
  'verb-notda': 'verb-boda9',
  'verv-gada': 'verb-boda7',
  'verv-gada2': 'verb-boda7',
  'verv-oda': 'verb-boda8',
  'verv-oda2': 'verb-boda8',
  'verv-oda3': 'verb-boda8',
};

export function migrateCautionEnabled(
  saved = {},
  savedFingerprint,
  savedPolicyVersion,
) {
  if (
    savedPolicyVersion !== CAUTION_ENABLED_POLICY_VERSION ||
    savedFingerprint !== CAUTION_RULES_FP
  ) {
    return defaultCautionEnabled();
  }
  const migrated = { ...saved };
  for (const [oldId, newId] of Object.entries(CAUTION_ID_ALIASES)) {
    if (
      Object.prototype.hasOwnProperty.call(migrated, oldId) &&
      !Object.prototype.hasOwnProperty.call(migrated, newId)
    ) {
      migrated[newId] = migrated[oldId];
    }
  }

  if (migrated['verb-jun'] === true) migrated['verb-boda4'] = true;
  if (migrated['verb-han'] === true) migrated['verb-boda5'] = true;

  const merged = {};
  for (const r of CAUTION_RULES) {
    if (Object.prototype.hasOwnProperty.call(migrated, r.id)) {
      merged[r.id] = toEnabledBool(migrated[r.id]);
    } else {
      merged[r.id] = isCautionDefaultOn(r.id);
    }
  }
  merged[MEANING_SPLIT_TOGGLE_ID] = Object.prototype.hasOwnProperty.call(
    migrated,
    MEANING_SPLIT_TOGGLE_ID,
  )
    ? toEnabledBool(migrated[MEANING_SPLIT_TOGGLE_ID])
    : true;
  merged[UNLISTED_COMPOUND_NOUN_CAUTION_ID] = Object.prototype.hasOwnProperty.call(
    migrated,
    UNLISTED_COMPOUND_NOUN_CAUTION_ID,
  )
    ? toEnabledBool(migrated[UNLISTED_COMPOUND_NOUN_CAUTION_ID])
    : true;
  return merged;
}

/**
 * @param {Record<string, boolean>} cautionEnabled
 * @returns {import('./ruleTypes.js').Rule[]}
 */
/** stems 시트 나열 형태 — PDF 공백/NBSP/ZWSP 허용 */
export function cautionStemListPattern(stem) {
  const s = String(stem ?? '').trim();
  if (!s) return '(?!.)';
  if (/\s/.test(s)) {
    const core = tailRegexFragmentForFind(s);
    return core || '(?!.)';
  }
  return compileLiteralFindBody(s) || '(?!.)';
}

/** @internal 테스트·문서용 */
export function cautionFindPattern(label, matchMode) {
  if (matchMode === 'stem-list') {
    return cautionStemListPattern(label);
  }
  if (
    matchMode === 'kiwi-doe-dwae' ||
    matchMode === 'kiwi-verb' ||
    matchMode === 'kiwi-nnb' ||
    matchMode === 'kiwi-aniyo'
  ) {
    // kiwi-*: 글자 후보 뒤 morph로 가린다. 되·돼는 cautionDoeDwaeMorphFilter.
    const core = tailRegexFragmentForFind(String(label ?? '').trim());
    return core || '(?!.)';
  }
  const esc = escapeRegex(label);
  if (
    matchMode === 'spaced-before' ||
    matchMode === 'kiwi-bakke' ||
    matchMode === 'kiwi-keonyeong' ||
    matchMode === 'kiwi-tuseongi' ||
    matchMode === 'kiwi-garyang'
  ) {
    // 붙여 써야 하는데 앞말+공백+label — 뒤에 조사·어미가 와도 잡음
    // 줄/문서 시작의 label+공백(다음 어절)도 포함 — 예: "이중 사람들에게"
    return String.raw`(?:^|(?<=\r?\n))${esc}[ \u00A0]+|([^\s]{1,})[ \u00A0]+${esc}`;
  }
  if (
    matchMode === 'attached-before' ||
    matchMode === 'kiwi-jungdo' ||
    matchMode === 'kiwi-gatda'
  ) {
    // 앞말+label이 한 토큰이고 토큰 끝이 label(예: 여름가지 O, 물가지수 X)
    // 토큰 끝 뒤 문장부호·닫는 따옴표·괄호는 허용(예: 했데요. / 여름가지,)
    return String.raw`([^\s]{1,}${esc})(?![^\s.,!?…:;"'”’」』）)\]])`;
  }
  if (matchMode === 'numeral-det-before') {
    // 수관형사+label이 한 토큰 (두가지 O, 따라가지·여름가지 X)
    return String.raw`(?<![가-힣0-9])((?:${NUMERAL_DETERMINER_ALT})+${esc})(?=$|[^가-힣]|(?:이|가|을|를|은|는|의|에|도|만|씩|로|와|과|부터|까지|이나|으로)(?![가-힣]))`;
  }
  if (matchMode === 'sentence-end') {
    // sentence-end: space/start before; period/newline/EOS after
    return String.raw`(?:^|(?<=\s))${esc}(?=(?:[」』”’"')\]]*[.!?…。]|\s*\r?\n|$))`;
  }
  if (matchMode === 'fixed-phrase') {
    const parts = label.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const core = parts.map(escapeRegex).join(String.raw`[ \u00A0]+`);
      return core + String.raw`[\uAC00-\uD7A3]+(?!\S)`;
    }
    return esc + String.raw`[\uAC00-\uD7A3]+(?!\S)`;
  }
  return String.raw`(?<![^\s])([^\s]*)\s*${esc}`;
}

/**
 * 뜻 갈림 카드 「그 다음, 그다음」에서 붙여 쓴 표제어.
 * 띄어 쓴 앞말은 그대로 두고, 뒤의 붙여 쓴 말에만 사전 링크를 단다.
 * @param {string} label
 * @returns {{ head: string, joined: string } | null}
 */
export function meaningSplitChipParts(label) {
  const text = String(label ?? '');
  const comma = text.lastIndexOf(', ');
  if (comma < 0) return null;
  const joined = text.slice(comma + 2).trim();
  if (!joined || /\s/u.test(joined)) return null;
  return { head: text.slice(0, comma), joined };
}

/** 검사 결과 카드에 쓸 체크 항목 이름 (^주다, 만 …) */
export function cautionResultChipLabel(groupOrLabel) {
  const raw =
    typeof groupOrLabel === 'string'
      ? groupOrLabel
      : String(groupOrLabel?.label ?? '').trim();
  return (
    raw
      .replace(/^주의\s*·\s*/, '')
      .replace(/^띄어쓰기\s*·\s*/, '')
      .trim() || raw
  );
}

/** @param {string} matchedText @param {string[]} stems */
export function cautionHighlightSpan(matchedText, stems) {
  const raw = String(matchedText ?? '');
  if (!raw || !stems?.length) {
    return { indexOffset: 0, text: raw };
  }
  // spaced-before may append trailing space — trim right before stem match
  const trail = raw.match(/\s+$/)?.[0] ?? '';
  const text = trail ? raw.slice(0, -trail.length) : raw;
  const ordered = [...stems].sort((a, b) => b.length - a.length);
  for (const stem of ordered) {
    if (stem && text.endsWith(stem)) {
      return { indexOffset: text.length - stem.length, text: stem };
    }
  }
  return { indexOffset: 0, text: raw };
}

export function buildCautionCheckRules(cautionEnabled) {
  const rules = [];
  for (const item of CAUTION_SEARCH_RULES) {
    if (cautionEnabled[item.id] !== true) continue;
    const stems = item.stems.filter(Boolean);
    if (!stems.length) continue;
    const findPattern = [...stems]
      .sort((a, b) => b.length - a.length)
      .map((stem) => `(?:${cautionFindPattern(stem, item.matchMode)})`)
      .join('|');
    const group = CAUTION_GROUP_BY_ID.get(item.groupId);
    const bundleLabel =
      String(item.groupLabel ?? group?.title ?? '').trim() ||
      (group ? cautionGroupDisplayLabel(group) : '');
    rules.push({
      find: findPattern,
      replace: '(검토)',
      enabled: true,
      pattern: 'regex',
      category: 'caution',
      cautionId: item.id,
      matchMode: item.matchMode,
      label: item.displayLabel,
      tip: item.tip,
      cautionStems: stems,
      ...(group ? { dividerGroup: group.id } : {}),
      ...(bundleLabel ? { dividerLabel: bundleLabel } : {}),
      ...(item.except?.length ? { excludePhrases: item.except } : {}),
    });
  }
  return rules;
}
