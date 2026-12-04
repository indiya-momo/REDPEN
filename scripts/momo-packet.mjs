/**
 * 모모 봇 — 질문 때 붙는 살 패킷.
 * 시트 tip · 사전 등재·품사 · 사전 링크 · 형태소 · rule-map 가리킴만 모은다.
 * 판정하지 않는다. 예전 답을 넣지 않는다.
 *
 *   npx vite-node scripts/momo-packet.mjs --question "세탁기같은 띄어 써야 해?"
 *   node scripts/momo-packet.mjs --find "한 몫" --replace "한몫" --sentence "…한 몫을 했다."
 *   node scripts/momo-packet.mjs --find "그다음" --kind split --sentence "은행업에서 그다음으로"
 *
 * --question 은 맞춤법·caution·사전 자동 검색 엔진을 부르므로 vite-node 로 실행한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stdictLinkFor } from '../src/lib/stdictLinks.js';
import { analyzeLine } from '../src/lib/kiwiMorph/analyze.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { clearKiwiInstance } from '../src/lib/kiwiMorph/runtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcData = path.join(root, 'src', 'data');
const publicData = path.join(root, 'public', 'data');

const MEANING_SPLIT_TIP = '뜻에 따라 붙이거나 띄우세요';
const MEANING_SPLIT_TOGGLE_ID = 'dict-auto-search-meaning-split';
const MEANING_SPLIT_TOGGLE_LABEL = '사전 자동 검색(뜻 갈림)';
const MEANING_SPLIT_TOGGLE_FOLDER = '띄어쓰기로 뜻이 달라지는 경우(명사)';
const RULE_MAP = '.agents/skills/korean-proofreading/rule-map.md';

function hangulOnlyKey(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[^가-힣]/gu, '');
}

function cleanWord(raw) {
  return String(raw ?? '')
    .replace(/[-^]/gu, '')
    .replace(/\d+$/u, '')
    .trim();
}

function parseArgs(argv) {
  const out = {
    find: '',
    replace: '',
    sentence: '',
    kind: 'auto',
    question: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--find' && next != null) {
      out.find = next;
      i += 1;
    } else if (a === '--replace' && next != null) {
      out.replace = next;
      i += 1;
    } else if (a === '--sentence' && next != null) {
      out.sentence = next;
      i += 1;
    } else if (a === '--kind' && next != null) {
      out.kind = next;
      i += 1;
    } else if (a === '--question' && next != null) {
      out.question = next;
      i += 1;
    }
  }
  return out;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function spellingNeedles(row) {
  const list = [];
  if (row.find) list.push(row.find);
  if (Array.isArray(row.finds)) list.push(...row.finds);
  return list;
}

function matchSpelling(rows, find, replace) {
  const exact = rows.filter((r) => r.find === find);
  if (replace) {
    const withReplace = exact.filter((r) => r.replace === replace);
    if (withReplace.length === 1) return withReplace[0];
  }
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return exact[0];
  const inFinds = rows.filter(
    (r) => Array.isArray(r.finds) && r.finds.includes(find),
  );
  if (replace) {
    const withReplace = inFinds.filter((r) => r.replace === replace);
    if (withReplace.length === 1) return withReplace[0];
    const viaMap = inFinds.find(
      (r) => r.findReplaces && r.findReplaces[find] === replace,
    );
    if (viaMap) return viaMap;
  }
  if (inFinds.length === 1) return inFinds[0];
  return inFinds[0] ?? null;
}

function matchCaution(groups, find) {
  for (const group of groups) {
    for (const item of group.items ?? []) {
      const stems = Array.isArray(item.stems) ? item.stems : [];
      if (
        item.label === find ||
        stems.includes(find) ||
        String(item.displayLabel ?? '').startsWith(find)
      ) {
        return { group, item };
      }
    }
  }
  return null;
}

function findCautionById(groups, id) {
  const want = String(id ?? '');
  if (!want) return null;
  for (const group of groups) {
    for (const item of group.items ?? []) {
      if (item.id === want) return { group, item };
    }
  }
  return null;
}

function lookupStdict(query, posIndex, arrowKeys) {
  const key = hangulOnlyKey(query);
  const raw = key ? posIndex[key] : undefined;
  const hits = Array.isArray(raw)
    ? raw.map((h) => ({ word: cleanWord(h.word), raw: h.word, pos: h.pos }))
    : [];
  return {
    query,
    status: hits.length ? 'found' : 'not_found',
    hits,
    arrow: Boolean(key && arrowKeys.has(key)),
  };
}

function linkFor(word, linkIndex) {
  const result = stdictLinkFor(word, linkIndex, { fallback: 'search' });
  return { word, ...result };
}

function ruleMapPointer(kind, dividerGroup, dividerLabel) {
  if (kind === 'none') {
    return {
      file: RULE_MAP,
      section: '시트 폴더',
      note: '행이 안 맞았다. 시트 폴더 머리만 보고, skill 전문은 넣지 않는다.',
    };
  }
  if (kind === 'split') {
    return {
      file: RULE_MAP,
      section: '제2항 모듈',
      module: 'dictAutoSearch',
      note: '뜻 갈림은 dictAutoSearch 행만 읽는다. skill 전문은 넣지 않는다.',
    };
  }
  if (kind === 'caution') {
    return {
      file: RULE_MAP,
      section: '시트 폴더',
      source: 'src/data/caution-rules.json',
      folder: dividerLabel,
      note: '해당 폴더 행만 읽는다. skill 전문은 넣지 않는다.',
    };
  }
  const panel = String(dividerGroup ?? '').startsWith('C')
    ? '맞춤법 탭 · 외래어 표기법'
    : '맞춤법 탭 · 맞춤법 규칙';
  return {
    file: RULE_MAP,
    section: '시트 폴더',
    source: 'src/data/spelling-rules.json',
    panel,
    dividerGroup: dividerGroup || null,
    dividerLabel: dividerLabel || null,
    note: '해당 폴더 행만 읽는다. skill 전문은 넣지 않는다.',
  };
}

function tipVsStdict(tip, stdictRows) {
  const t = String(tip ?? '');
  const findHit = stdictRows[0];
  if (!findHit) return null;
  if (/미등재|표준이 아니/.test(t) && findHit.status === 'found') {
    return 'tip_says_absent_index_has_entry';
  }
  if (/등재/.test(t) && findHit.status === 'not_found') {
    return 'tip_says_listed_index_missing';
  }
  return null;
}

function compactSpelling(row, find, replace) {
  return {
    source: 'spelling',
    find: row.find,
    replace: row.replace ?? '',
    queriedFind: find,
    queriedReplace: replace || row.replace || '',
    enabled: row.enabled !== false,
    tip: row.tip ?? '',
    dividerGroup: row.dividerGroup ?? null,
    dividerLabel: row.dividerLabel ?? null,
    displayLabel: row.displayLabel ?? null,
    overlayReplace: row.overlayReplace ?? null,
    finds: spellingNeedles(row).length > 1 ? spellingNeedles(row) : undefined,
  };
}

function compactCaution(hit, find) {
  const { group, item } = hit;
  const except = Array.isArray(item.except) ? item.except : [];
  return {
    source: 'caution',
    id: item.id,
    find: item.label,
    queriedFind: find,
    replace: '',
    enabled: item.enabled !== false,
    tip: item.tip || group.tip || '',
    dividerGroup: null,
    dividerLabel: item.groupLabel || group.title || null,
    displayLabel: item.displayLabel ?? null,
    matchMode: item.matchMode ?? null,
    stems: Array.isArray(item.stems) ? item.stems : undefined,
    exceptCount: except.length,
    exceptHit: null,
  };
}

function compactSplit(find, replace) {
  return {
    source: 'dictAutoSearch-split',
    id: MEANING_SPLIT_TOGGLE_ID,
    find,
    replace: replace || '',
    enabled: true,
    tip: MEANING_SPLIT_TIP,
    dividerGroup: null,
    dividerLabel: MEANING_SPLIT_TOGGLE_FOLDER,
    displayLabel: MEANING_SPLIT_TOGGLE_LABEL,
    note: '뜻풀이는 색인에 없다. 붙여 쓴 한 어절은 이 카드가 안 나올 수 있다.',
  };
}

function compactDictAutoNoun(group, find, replace) {
  return {
    source: 'spelling',
    find: group.find || find,
    replace: group.replace || replace || '',
    queriedFind: find,
    queriedReplace: replace || group.replace || '',
    enabled: true,
    tip: group.tip ?? '',
    dividerGroup: group.dividerGroup ?? null,
    dividerLabel: group.dividerLabel ?? null,
    displayLabel: group.label ?? null,
    dictAutoSearch: true,
  };
}

function stdictQueries(find, replace) {
  const q = [];
  const add = (w) => {
    const s = String(w ?? '').trim();
    if (!s) return;
    if (!q.includes(s)) q.push(s);
  };
  add(find);
  add(replace);
  const joined = hangulOnlyKey(find);
  if (joined && joined !== find) add(joined);
  return q;
}

function hangulRuns(text) {
  const out = [];
  const re = /[가-힣]+/gu;
  let m;
  while ((m = re.exec(String(text ?? ''))) !== null) {
    if (!out.includes(m[0])) out.push(m[0]);
  }
  return out;
}

async function morphSentence(sentence) {
  if (!sentence) {
    return { engine: null, status: 'skipped', text: '', tokens: [] };
  }
  let kiwi = null;
  let reason = 'Kiwi 모델 없음 (tmp/kiwi-models)';
  try {
    kiwi = await loadKiwiNode({ rootDir: root, register: true });
  } catch (err) {
    reason = String(err?.message ?? err);
  }
  if (!kiwi?.ready?.()) {
    return {
      engine: null,
      status: 'unavailable',
      text: sentence,
      reason,
      tokens: [],
    };
  }
  try {
    const result = analyzeLine(sentence, { kiwi });
    const tokens = (result?.tokens ?? []).map((t) => ({
      form: t.str,
      tag: t.tag,
      start: t.position,
      len: t.length,
    }));
    return { engine: 'kiwiMorph', status: 'ok', text: sentence, tokens };
  } finally {
    clearKiwiInstance();
  }
}

function buildGaps(card, stdict, morph, conflict) {
  const gaps = [];
  if (!card || card.source === 'none') gaps.push('no_sheet_row');
  if (card && !String(card.tip ?? '').trim()) gaps.push('tip_empty');
  if (card?.source === 'dictAutoSearch-split') gaps.push('no_sense_gloss');
  if (conflict) gaps.push(conflict);
  if (morph.status === 'unavailable') gaps.push('morph_unavailable');
  const listed = stdict.filter((s) => s.status === 'found');
  if (!listed.length) gaps.push('stdict_all_not_found');
  return gaps;
}

function loadSheetData() {
  const spellingRows = readJson(path.join(srcData, 'spelling-rules.json'));
  const cautionJson = readJson(path.join(srcData, 'caution-rules.json'));
  const posIndex = readJson(path.join(publicData, 'stdict-pos-index.json')).index;
  const arrowKeys = new Set(
    readJson(path.join(publicData, 'stdict-arrow-keys.json')).keys,
  );
  const linkIndex = readJson(path.join(publicData, 'stdict-link-index.json'))
    .entries;
  return {
    spellingRows,
    cautionGroups: cautionJson.groups ?? [],
    posIndex,
    arrowKeys,
    linkIndex,
  };
}

function resolveCard(args, data) {
  const { find, replace, sentence, kind: kindArg } = args;
  const spellingHit = matchSpelling(data.spellingRows, find, replace);
  const cautionHit = matchCaution(data.cautionGroups, find);

  let kind = kindArg;
  if (kind === 'auto') {
    if (spellingHit) kind = 'spelling';
    else if (cautionHit) kind = 'caution';
    else kind = 'none';
  }

  let card = null;
  if (kind === 'spelling' && spellingHit) {
    card = compactSpelling(spellingHit, find, replace);
  } else if (kind === 'caution' && cautionHit) {
    card = compactCaution(cautionHit, find);
    const except = Array.isArray(cautionHit.item.except)
      ? cautionHit.item.except
      : [];
    if (sentence) {
      card.exceptHit = except.find((ex) => sentence.includes(ex)) ?? null;
    }
  } else if (kind === 'split') {
    card = compactSplit(find, replace);
  } else {
    card = {
      source: 'none',
      find,
      replace,
      enabled: null,
      tip: '',
      dividerGroup: null,
      dividerLabel: null,
      note: '시트·검토 행이 없다. --kind split 이면 뜻 갈림 tip을 붙인다.',
    };
  }
  return card;
}

function cardFromEngineGroup(group, instance, sentence, data) {
  const matched = String(instance?.matchedText ?? '').trim();
  const suggested = String(instance?.suggestedText ?? '').trim();
  const pairReplace = String(instance?.pairReplace ?? suggested).trim();

  if (
    group?.dictAutoSearch &&
    (group.category === 'caution' ||
      String(group.cautionId ?? '').startsWith('dict-auto-split'))
  ) {
    return compactSplit(matched, pairReplace);
  }
  if (group?.dictAutoSearch) {
    return compactDictAutoNoun(group, matched, suggested);
  }
  if (group?.cautionId) {
    const byId = findCautionById(data.cautionGroups, group.cautionId);
    if (byId) {
      const card = compactCaution(byId, matched);
      const except = Array.isArray(byId.item.except) ? byId.item.except : [];
      if (sentence) {
        card.exceptHit = except.find((ex) => sentence.includes(ex)) ?? null;
      }
      return card;
    }
  }
  const find = String(group?.find ?? matched).trim();
  const replace =
    suggested && suggested !== matched
      ? suggested
      : String(group?.replace ?? '').trim();
  const spellingHit = matchSpelling(data.spellingRows, find, replace);
  if (spellingHit) return compactSpelling(spellingHit, find, replace);
  if (matched) {
    const byMatched = matchSpelling(data.spellingRows, matched, replace);
    if (byMatched) return compactSpelling(byMatched, matched, replace);
  }
  return {
    source: 'none',
    find: matched || find,
    replace,
    enabled: null,
    tip: group?.tip ?? '',
    dividerGroup: group?.dividerGroup ?? null,
    dividerLabel: group?.dividerLabel ?? null,
    note: '엔진 결과와 시트 행을 잇지 못했다.',
  };
}

function assemblePacket(card, sentence, morph, data) {
  const queries = stdictQueries(card?.queriedFind || card?.find, card?.replace);
  const stdict = queries.map((q) =>
    lookupStdict(q, data.posIndex, data.arrowKeys),
  );
  const linkWords = [];
  for (const q of queries) {
    if (!linkWords.includes(q)) linkWords.push(q);
  }
  const links = linkWords.map((w) => linkFor(w, data.linkIndex));
  const conflict = tipVsStdict(card?.tip, stdict);
  const gaps = buildGaps(card, stdict, morph, conflict);
  return {
    fetchedAt: new Date().toISOString(),
    card,
    stdict,
    links,
    morph,
    ruleMap: ruleMapPointer(
      card?.source === 'dictAutoSearch-split'
        ? 'split'
        : card?.source === 'caution'
          ? 'caution'
          : card?.source === 'spelling'
            ? 'spelling'
            : 'none',
      card?.dividerGroup,
      card?.dividerLabel,
    ),
    gaps,
    askWhenThin: '무엇이 더 맞다고 생각하세요?',
  };
}

async function runEngineOnSentence(sentence) {
  let engine;
  try {
    engine = await import('../src/lib/builtInRules.js');
  } catch (err) {
    const msg = String(err?.message ?? err);
    console.error(
      '엔진을 부르려면 vite-node 로 실행하세요: npx vite-node scripts/momo-packet.mjs --question "…"',
    );
    console.error(msg);
    process.exit(2);
  }
  const {
    BUILT_IN_RULES,
    buildSpellingCheckRuleFromBuiltIn,
    isBuiltInRuleEnabled,
    migrateBuiltInEnabled,
  } = engine;
  const {
    buildCautionCheckRules,
    defaultCautionEnabled,
    isCautionToggleOn,
  } = await import('../src/lib/cautionRules.js');
  const { isLoanwordSpellingRule } = await import(
    '../src/lib/loanwordCheckRules.js'
  );
  const { runRuleCheck } = await import('../src/lib/ruleEngine.js');
  const {
    DICT_AUTO_SEARCH_NOUN_ID,
    DICT_AUTO_SEARCH_PRONOUN_ID,
    DICT_AUTO_SEARCH_SPLIT_ID,
    buildDictAutoSearchGroups,
  } = await import('../src/lib/dictAutoSearch.js');

  // 사전 자동 검색 명사·뜻 갈림이 형태소를 쓰므로 Kiwi를 먼저 올린다.
  await loadKiwiNode({ rootDir: root, register: true }).catch(() => null);

  const builtInEnabled = migrateBuiltInEnabled({});
  const cautionEnabled = defaultCautionEnabled();
  const spellingActiveRules = [
    ...BUILT_IN_RULES.filter((r) => isBuiltInRuleEnabled(builtInEnabled, r)).map(
      (r) =>
        buildSpellingCheckRuleFromBuiltIn({
          ...r,
          enabled: true,
          category: isLoanwordSpellingRule(r) ? 'loanword' : 'spelling',
        }),
    ),
    ...buildCautionCheckRules(cautionEnabled).map((r) => ({
      ...r,
      enabled: true,
    })),
  ];

  const pages = [{ pageNum: 1, text: sentence }];
  let { results } = runRuleCheck(pages, spellingActiveRules);

  const dictNounOn = builtInEnabled[DICT_AUTO_SEARCH_NOUN_ID] === true;
  const dictPronounOn = builtInEnabled[DICT_AUTO_SEARCH_PRONOUN_ID] === true;
  const dictSplitOn = isCautionToggleOn(
    cautionEnabled,
    DICT_AUTO_SEARCH_SPLIT_ID,
  );
  if (dictNounOn || dictPronounOn || dictSplitOn) {
    results = [
      ...results,
      ...buildDictAutoSearchGroups(pages, results, {
        noun: dictNounOn,
        pronoun: dictPronounOn,
        meaningSplit: dictSplitOn,
      }),
    ];
  }
  return results.filter((g) => (g.instances?.length ?? 0) > 0);
}

function usageAndExit() {
  console.error(
    [
      '사용:',
      '  npx vite-node scripts/momo-packet.mjs --question "<글 질문>"',
      '  node scripts/momo-packet.mjs --find "<원문 구절>" [--replace "<대치>"] [--sentence "<문장>"] [--kind spelling|caution|split]',
    ].join('\n'),
  );
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const data = loadSheetData();

if (args.question.trim()) {
  const question = args.question.trim();
  const sentence = question;
  const groups = await runEngineOnSentence(sentence);
  const morph = await morphSentence(sentence);
  const cards = [];
  for (const group of groups) {
    for (const instance of group.instances ?? []) {
      const card = cardFromEngineGroup(group, instance, sentence, data);
      cards.push(assemblePacket(card, sentence, morph, data));
    }
  }
  /** @type {Record<string, unknown>} */
  const out = {
    fetchedAt: new Date().toISOString(),
    question,
    sentence,
    cards,
  };
  if (!cards.length) {
    const queries = hangulRuns(sentence);
    out.stdict = queries.map((q) =>
      lookupStdict(q, data.posIndex, data.arrowKeys),
    );
    out.links = queries.map((w) => linkFor(w, data.linkIndex));
    out.morph = morph;
    out.askWhenThin = '무엇이 더 맞다고 생각하세요?';
    out.note = '인디야는 이 말을 지적하지 않습니다';
  }
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
} else if (args.find.trim()) {
  const card = resolveCard(
    {
      find: args.find,
      replace: args.replace,
      sentence: args.sentence,
      kind: args.kind,
    },
    data,
  );
  const morph = await morphSentence(args.sentence.trim());
  const packet = assemblePacket(card, args.sentence.trim(), morph, data);
  process.stdout.write(`${JSON.stringify(packet, null, 2)}\n`);
} else {
  usageAndExit();
}
