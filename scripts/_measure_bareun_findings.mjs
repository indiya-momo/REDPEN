/**
 * 1차로 걸린 항목만 바른에 보낼 때 어절·시간.
 * npx vite-node scripts/_measure_bareun_findings.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDF =
  'C:\\Users\\gikan\\OneDrive\\바탕 화면\\인디야\\인디야샘플PDF\\260107_스트리트 이코노미-본문(4교).pdf';
const ORIGIN = 'http://localhost:5174';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

const allSent = new Set();
const allEojeols = new Set();
let requests = 0;
let ok = 0;
let fail = 0;
let hangulTokens = 0;
/** @type {null | ((body: unknown) => Promise<unknown>)} */
let handleBareunAnalyzeBody = null;
const origFetch = globalThis.fetch.bind(globalThis);

function hangulEojeolsIn(text) {
  return String(text ?? '')
    .split(/\s+/)
    .filter((p) => /[가-힣]/.test(p));
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

globalThis.fetch = async (input, init = {}) => {
  let url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : String(input?.url ?? input);
  if (url.startsWith('/')) url = ORIGIN + url;
  if (url.includes('/@kiwi') || /kiwi[-/](wasm|models)/i.test(url)) {
    return new Response('kiwi-off', { status: 404 });
  }
  if (url.includes('/api/kiwi/analyze')) {
    const method = String(init.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') {
      return jsonResponse({ ok: true, ready: false, configured: false });
    }
    return jsonResponse({ ok: true, results: [] });
  }
  const method = String(init.method || 'GET').toUpperCase();
  if (url.includes('/api/bareun/analyze') && method === 'POST') {
    let parsed = {};
    try {
      parsed = JSON.parse(String(init.body ?? ''));
    } catch {
      parsed = {};
    }
    const texts = Array.isArray(parsed.texts)
      ? parsed.texts.map((t) => String(t ?? '').trim()).filter(Boolean)
      : typeof parsed.text === 'string' && parsed.text.trim()
        ? [parsed.text.trim()]
        : [];
    requests += 1;
    for (const t of texts) {
      allSent.add(t);
      for (const eo of hangulEojeolsIn(t)) allEojeols.add(eo);
    }
    if (typeof handleBareunAnalyzeBody === 'function') {
      try {
        const result = await handleBareunAnalyzeBody(parsed);
        const good = result && result.ok !== false;
        if (good) ok += 1;
        else fail += 1;
        if (good && Array.isArray(result.results)) {
          for (const item of result.results) {
            for (const tok of item.tokens ?? []) {
              if (/[가-힣]/.test(String(tok.str ?? ''))) hangulTokens += 1;
            }
          }
        }
        return jsonResponse(result, good ? 200 : 400);
      } catch {
        fail += 1;
        return jsonResponse({ ok: false, error: 'BAREUN_INTERNAL' }, 500);
      }
    }
    return origFetch(url, init);
  }
  return origFetch(url, init);
};

function collectFindingTexts(groups) {
  /** @type {string[]} */
  const out = [];
  for (const g of groups ?? []) {
    for (const inst of g.instances ?? []) {
      const matched = String(inst.matchedText ?? '').trim();
      const highlight = String(inst.highlightText ?? '').trim();
      if (matched) out.push(matched);
      if (highlight && highlight !== matched) out.push(highlight);
    }
  }
  return [...new Set(out)];
}

async function main() {
  const fileEnv = loadEnv('development', root, '');
  if (fileEnv.BAREUN_API_KEY && !process.env.BAREUN_API_KEY) {
    process.env.BAREUN_API_KEY = fileEnv.BAREUN_API_KEY;
  }
  handleBareunAnalyzeBody = (
    await import('../src/lib/bareunMorph/serverAnalyze.js')
  ).handleBareunAnalyzeBody;

  const { buildPageText, dedupeOverlayTextItems } = await import(
    '../src/lib/pdfPageText.js'
  );
  const buf = readFileSync(PDF);
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const pageTexts = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent({
      disableCombineTextItems: true,
    });
    const items = dedupeOverlayTextItems(
      content.items.filter((it) => 'str' in it),
    );
    const built = buildPageText(items);
    pageTexts.push({
      pageNum: i,
      text: built.text,
      visualText: built.visualText ?? built.text,
      textLayout: built.textLayout,
      items,
      itemRefs: built.itemRefs,
      itemRefsLayout: built.itemRefsLayout,
    });
  }
  console.log('pages', pageTexts.length);

  const {
    BUILT_IN_RULES,
    buildSpellingCheckRuleFromBuiltIn,
    isBuiltInRuleEnabled,
    migrateBuiltInEnabled,
  } = await import('../src/lib/builtInRules.js');
  const {
    buildCautionCheckRules,
    defaultCautionEnabled,
    isCautionToggleOn,
  } = await import('../src/lib/cautionRules.js');
  const { isLoanwordSpellingRule } = await import(
    '../src/lib/loanwordCheckRules.js'
  );
  const { runRuleCheck } = await import('../src/lib/ruleEngine.js');
  const { isSpacingCategoryEnabled } = await import(
    '../src/lib/featureFlags.js'
  );
  const { normalizeSpacingFolderEnabled } = await import(
    '../src/lib/spacingFolderBundles.js'
  );
  const { mergeSpacingFolderIntoSpellingResults } = await import(
    '../src/lib/spacingFolderCheck.js'
  );
  const {
    DICT_AUTO_SEARCH_NOUN_ID,
    DICT_AUTO_SEARCH_PRONOUN_ID,
    DICT_AUTO_SEARCH_SPLIT_ID,
    buildDictAutoSearchGroups,
  } = await import('../src/lib/dictAutoSearch.js');
  const {
    isVerbBoidaItem,
    verbBoidaRulesForSpacingCheck,
    finalizeVerbBoidaSpacingGroups,
  } = await import('../src/lib/verbBoidaSpacingFolder.js');
  const { ensureDefaultAuxiliaryVerbs } = await import(
    '../src/lib/defaultAuxiliaryVerbs.js'
  );
  const { finalizeConsistencyCheckResults } = await import(
    '../src/lib/checkResultUtils.js'
  );
  const { collectAuxiliaryMorphSurfaces } = await import(
    '../src/lib/auxiliaryMorphFilter.js'
  );
  const { fillMorphRemoteCache } = await import(
    '../src/lib/kiwiMorph/fillRemoteCache.js'
  );
  const { pruneSpellingHitsOnNonBodyLines } = await import(
    '../src/lib/spellingNonBodyLineFilter.js'
  );
  const { pruneSpellingHitsCutMidEojeol } = await import(
    '../src/lib/spellingMidEojeolFilter.js'
  );
  const { sortSpellingResultsForDisplay } = await import(
    '../src/utils/main-screen-helpers.js'
  );

  const builtInEnabled = migrateBuiltInEnabled({});
  const cautionEnabled = defaultCautionEnabled();
  const spacingEnabledMap = normalizeSpacingFolderEnabled();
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
  const resolvedCustomRules = ensureDefaultAuxiliaryVerbs([]);
  const consistencyRules = resolvedCustomRules
    .filter((r) => r.enabled && !r.auxNonAeoGate && !isVerbBoidaItem(r))
    .map((r) => ({
      ...r,
      category:
        r.patternKind === 'compound-find' ||
        r.patternKind === 'compound-tail' ||
        r.patternKind === 'compound-spacing' ||
        r.patternKind === 'phrase-slot-find' ||
        r.patternKind === 'auxiliary-verb'
          ? 'consistency'
          : 'custom',
    }));

  const tAll = performance.now();

  console.log('--- 맞춤법 1차 찾기 ---');
  const tFindS = performance.now();
  let { results: spelling } = runRuleCheck(pageTexts, spellingActiveRules);
  if (isSpacingCategoryEnabled()) {
    spelling = [
      ...spelling,
      ...mergeSpacingFolderIntoSpellingResults(
        pageTexts,
        spelling,
        spacingEnabledMap,
      ),
    ];
  }
  const dictNounOn = builtInEnabled[DICT_AUTO_SEARCH_NOUN_ID] === true;
  const dictPronounOn = builtInEnabled[DICT_AUTO_SEARCH_PRONOUN_ID] === true;
  const dictSplitOn = isCautionToggleOn(
    cautionEnabled,
    DICT_AUTO_SEARCH_SPLIT_ID,
  );
  if (dictNounOn || dictPronounOn || dictSplitOn) {
    spelling = [
      ...spelling,
      ...buildDictAutoSearchGroups(pageTexts, spelling, {
        noun: dictNounOn,
        pronoun: dictPronounOn,
        meaningSplit: dictSplitOn,
      }),
    ];
  }
  const boidaRules = verbBoidaRulesForSpacingCheck(
    resolvedCustomRules,
    spacingEnabledMap,
  );
  if (boidaRules.length) {
    const { results: boidaGrouped } = runRuleCheck(pageTexts, boidaRules);
    const boidaGroups = await finalizeVerbBoidaSpacingGroups(
      boidaGrouped,
      boidaRules,
      pageTexts,
      {},
    );
    if (boidaGroups.length) spelling = [...spelling, ...boidaGroups];
  }
  spelling = pruneSpellingHitsOnNonBodyLines(spelling, pageTexts);
  spelling = pruneSpellingHitsCutMidEojeol(spelling, pageTexts);
  spelling = sortSpellingResultsForDisplay(spelling, pageTexts);
  const spellingHits = spelling.reduce(
    (n, g) => n + (g.instances?.length ?? 0),
    0,
  );
  const spellingTexts = collectFindingTexts(spelling);
  const findS = (performance.now() - tFindS) / 1000;
  console.log(
    `찾기 ${findS.toFixed(1)}s  결과 ${spellingHits}건  보낼 문자열 ${spellingTexts.length}`,
  );

  console.log('--- 맞춤법 걸린 항목 → 바른 ---');
  const tSendS = performance.now();
  const beforeReq = requests;
  await fillMorphRemoteCache(spellingTexts, {
    prefetchKiwi: async () => 0,
  });
  const sendS = (performance.now() - tSendS) / 1000;
  console.log(
    `보내기 ${sendS.toFixed(1)}s  요청 ${requests - beforeReq}  고유문자열 ${allSent.size}  어절 ${allEojeols.size}`,
  );

  console.log('--- 표기 통일 1차 찾기 ---');
  const tFindC = performance.now();
  const { results: grouped } = runRuleCheck(pageTexts, consistencyRules);
  const consistency = finalizeConsistencyCheckResults(
    grouped,
    consistencyRules,
  );
  const consHits = consistency.reduce(
    (n, g) => n + (g.instances?.length ?? 0),
    0,
  );
  const consTexts = collectAuxiliaryMorphSurfaces(consistency);
  const findC = (performance.now() - tFindC) / 1000;
  console.log(
    `찾기 ${findC.toFixed(1)}s  결과 ${consHits}건  보낼 문자열 ${consTexts.length}`,
  );

  console.log('--- 표기 통일 걸린 항목 → 바른 ---');
  const tSendC = performance.now();
  const beforeReqC = requests;
  const beforeSent = allSent.size;
  const beforeEo = allEojeols.size;
  await fillMorphRemoteCache(consTexts, { prefetchKiwi: async () => 0 });
  const sendC = (performance.now() - tSendC) / 1000;
  console.log(
    `보내기 ${sendC.toFixed(1)}s  요청 ${requests - beforeReqC}  이번 문자열 ${allSent.size - beforeSent}  이번 어절 ${allEojeols.size - beforeEo}`,
  );

  console.log('\n=== 검수된 것만 ===');
  console.log(`전체 ${((performance.now() - tAll) / 1000).toFixed(1)}s`);
  console.log(`요청 ${requests} 성공 ${ok} 실패 ${fail}`);
  console.log(`고유문자열 ${allSent.size}`);
  console.log(`고유어절 ${allEojeols.size}`);
  console.log(`한글토큰 ${hangulTokens}`);
  console.log(`맞춤법결과 ${spellingHits}`);
  console.log(`본조결과 ${consHits}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
