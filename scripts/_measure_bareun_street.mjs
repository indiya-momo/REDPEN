/**
 * 스트리트 이코노미 — Kiwi 없이 두 탭 검수 시 /api/bareun/analyze 호출량.
 * npx vite-node scripts/_measure_bareun_street.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

import { loadEnv } from 'vite';

const PDF =
  'C:\\Users\\gikan\\OneDrive\\바탕 화면\\인디야\\인디야샘플PDF\\260107_스트리트 이코노미-본문(4교).pdf';
const ORIGIN = 'http://localhost:5174';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

/** @type {string} */
let currentLabel = 'unlabeled';
/** @type {Map<string, { requests: number, ok: number, fail: number, texts: Set<string>, bytes: number, ms: number, hangulTokens: number, hangulEojeols: Set<string> }>} */
const buckets = new Map();
const allSent = new Set();
const allHangulEojeols = new Set();
let allHangulTokens = 0;

function hangulEojeolsIn(text) {
  return String(text ?? '')
    .split(/\s+/)
    .filter((p) => /[가-힣]/.test(p));
}

function bucket(label = currentLabel) {
  if (!buckets.has(label)) {
    buckets.set(label, {
      requests: 0,
      ok: 0,
      fail: 0,
      texts: new Set(),
      bytes: 0,
      ms: 0,
      hangulTokens: 0,
      hangulEojeols: new Set(),
    });
  }
  return buckets.get(label);
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const origFetch = globalThis.fetch.bind(globalThis);
/** @type {null | ((body: unknown) => Promise<unknown>)} */
let handleBareunAnalyzeBody = null;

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
    const raw = String(init.body ?? '');
    let parsed = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
    const texts = Array.isArray(parsed.texts)
      ? parsed.texts.map((t) => String(t ?? '').trim()).filter(Boolean)
      : typeof parsed.text === 'string' && parsed.text.trim()
        ? [parsed.text.trim()]
        : [];
    const b = bucket();
    b.requests += 1;
    b.bytes += raw.length;
    for (const t of texts) {
      b.texts.add(t);
      allSent.add(t);
      for (const eo of hangulEojeolsIn(t)) {
        b.hangulEojeols.add(eo);
        allHangulEojeols.add(eo);
      }
    }
    if (typeof handleBareunAnalyzeBody === 'function') {
      try {
        const result = await handleBareunAnalyzeBody(parsed);
        const ok = result && result.ok !== false;
        if (ok) b.ok += 1;
        else b.fail += 1;
        if (ok && Array.isArray(result.results)) {
          for (const item of result.results) {
            for (const tok of item.tokens ?? []) {
              if (/[가-힣]/.test(String(tok.str ?? ''))) {
                b.hangulTokens += 1;
                allHangulTokens += 1;
              }
            }
          }
        }
        return jsonResponse(result, ok ? 200 : 400);
      } catch {
        b.fail += 1;
        return jsonResponse({ ok: false, error: 'BAREUN_INTERNAL' }, 500);
      }
    }
    const res = await origFetch(url, { ...init, headers: init.headers });
    if (res.ok) b.ok += 1;
    else b.fail += 1;
    return res;
  }

  return origFetch(url, init);
};

async function withLabel(label, fn) {
  const prev = currentLabel;
  currentLabel = label;
  const t0 = performance.now();
  try {
    const out = await fn();
    const b = bucket(label);
    b.ms += performance.now() - t0;
    console.log(
      `[${label}] ${(b.ms / 1000).toFixed(1)}s  요청 ${b.requests}  문자열 ${b.texts.size}  어절 ${b.hangulEojeols.size}`,
    );
    return out;
  } finally {
    currentLabel = prev;
  }
}

function printFlags(mod) {
  console.log('flags', {
    DEV: import.meta.env.DEV,
    VITE_SPELLING_KIWI_BOUNDARY: import.meta.env.VITE_SPELLING_KIWI_BOUNDARY,
    VITE_UNIFY_KIWI_JOSA: import.meta.env.VITE_UNIFY_KIWI_JOSA,
    VITE_SPACING_CATEGORY: import.meta.env.VITE_SPACING_CATEGORY,
    spacing: mod.isSpacingCategoryEnabled(),
    boundary: mod.isSpellingKiwiBoundaryEnabled(),
  });
}

async function main() {
  const fileEnv = loadEnv('development', root, '');
  if (fileEnv.BAREUN_API_KEY && !process.env.BAREUN_API_KEY) {
    process.env.BAREUN_API_KEY = fileEnv.BAREUN_API_KEY;
  }
  handleBareunAnalyzeBody = (
    await import('../src/lib/bareunMorph/serverAnalyze.js')
  ).handleBareunAnalyzeBody;
  const {
    isSpacingCategoryEnabled,
    isSpellingKiwiBoundaryEnabled,
  } = await import('../src/lib/featureFlags.js');
  printFlags({ isSpacingCategoryEnabled, isSpellingKiwiBoundaryEnabled });

  const { buildPageText, dedupeOverlayTextItems } = await import(
    '../src/lib/pdfPageText.js'
  );
  const buf = readFileSync(PDF);
  console.log('pdf bytes', buf.length);
  const loading = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loading.promise;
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
    if (i === 1 || i === pdf.numPages || i % 50 === 0) {
      console.log(`extract ${i}/${pdf.numPages}`);
    }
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
  const { runRuleCheckAsync } = await import('../src/lib/ruleEngine.js');
  const {
    normalizeSpacingFolderEnabled,
  } = await import('../src/lib/spacingFolderBundles.js');
  const {
    mergeSpacingFolderIntoSpellingResults,
    prepareSpacingFolderMorphCache,
  } = await import('../src/lib/spacingFolderCheck.js');
  const { prepareNonAeoAuxSpacing } = await import(
    '../src/lib/nonAeoAuxSpacing.js'
  );
  const { ensureDeHeadwordsLoaded } = await import(
    '../src/lib/stdictDeHeadwords.js'
  );
  const { ensureStdictPosIndexLoaded } = await import(
    '../src/lib/stdictPosIndex.js'
  );
  const {
    DICT_AUTO_SEARCH_NOUN_ID,
    DICT_AUTO_SEARCH_PRONOUN_ID,
    DICT_AUTO_SEARCH_SPLIT_ID,
    buildDictAutoSearchGroups,
  } = await import('../src/lib/dictAutoSearch.js');
  const { prepareDictAutoSearchMorph } = await import(
    '../src/lib/dictAutoSearchMorphPrepare.js'
  );
  const {
    finalizeVerbBoidaSpacingGroups,
    isVerbBoidaItem,
    verbBoidaRulesForSpacingCheck,
  } = await import('../src/lib/verbBoidaSpacingFolder.js');
  const { enrichCautionYaldaGaneMorph } = await import(
    '../src/lib/cautionYaldaGaneMorphFilter.js'
  );
  const { enrichSpellingDaboInsideCompoundKeep } = await import(
    '../src/lib/daboInsideCompoundKeep.js'
  );
  const { pruneSpellingHitsOnNonBodyLines } = await import(
    '../src/lib/spellingNonBodyLineFilter.js'
  );
  const { pruneSpellingHitsCutMidEojeol } = await import(
    '../src/lib/spellingMidEojeolFilter.js'
  );
  const { mergePageBoundaryJoinsIntoSpellingResults } = await import(
    '../src/lib/pageBoundaryJoinCheck.js'
  );
  const { sortSpellingResultsForDisplay } = await import(
    '../src/utils/main-screen-helpers.js'
  );
  const { ensureDefaultAuxiliaryVerbs } = await import(
    '../src/lib/defaultAuxiliaryVerbs.js'
  );
  const { finalizeConsistencyCheckResults } = await import(
    '../src/lib/checkResultUtils.js'
  );
  const { enrichAuxiliaryGluedFromSpaced } = await import(
    '../src/lib/auxiliaryGluedFromSpaced.js'
  );
  const { enrichAuxiliaryNonAeoSpace } = await import(
    '../src/lib/auxiliaryNonAeoSpace.js'
  );
  const { enrichAuxiliaryDictSolid } = await import(
    '../src/lib/auxiliaryDictSolid.js'
  );
  const { prefetchUnifyKiwiSurfaces } = await import(
    '../src/lib/unifyCandidateDiscover.js'
  );
  const { collectAdnominalMorphSurfaces } = await import(
    '../src/lib/adnominalDependentNoun.js'
  );
  const { collectPunctMorphWindows } = await import(
    '../src/lib/punctSpacing.js'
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
  const consistencyCriteriaActiveRules = resolvedCustomRules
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

  console.log('toggles', {
    dictNoun: builtInEnabled[DICT_AUTO_SEARCH_NOUN_ID] === true,
    dictPronoun: builtInEnabled[DICT_AUTO_SEARCH_PRONOUN_ID] === true,
    dictSplit: isCautionToggleOn(cautionEnabled, DICT_AUTO_SEARCH_SPLIT_ID),
    spacing: spacingEnabledMap,
    spellingRules: spellingActiveRules.length,
    consistencyRules: consistencyCriteriaActiveRules.length,
  });

  const globalExcludePhrases = [];
  const manuscriptEojeols = new Set();
  let manuscriptEojeolOcc = 0;
  for (const page of pageTexts) {
    for (const eo of hangulEojeolsIn(page.text)) {
      manuscriptEojeols.add(eo);
      manuscriptEojeolOcc += 1;
    }
  }
  console.log(
    `원고 한글 어절  ${manuscriptEojeolOcc}회 / 고유 ${manuscriptEojeols.size}`,
  );

  const tAll = performance.now();
  const tSpell = performance.now();

  // --- 맞춤법 탭 (앱 runSpelling과 같은 순서) ---
  let merged = [];
  await withLabel('맞춤법·규칙 prefetch', async () => {
    const { results } = await runRuleCheckAsync(
      pageTexts,
      spellingActiveRules,
      { globalExcludePhrases },
    );
    merged = results;
  });

  if (isSpacingCategoryEnabled()) {
    if (spacingEnabledMap.nonAeoAux) {
      await withLabel('맞춤법·비아/어+보조', async () => {
        await prepareNonAeoAuxSpacing(pageTexts, {
          bootKiwi: async () => false,
        });
      });
    }
    if (spacingEnabledMap.dependentRieulKka) {
      await Promise.all([
        ensureDeHeadwordsLoaded(),
        ensureStdictPosIndexLoaded(),
      ]);
    }
    await withLabel('맞춤법·띄어쓰기폴더(관형·구두점)', async () => {
      await prepareSpacingFolderMorphCache(pageTexts, spacingEnabledMap);
    });
    merged = [
      ...merged,
      ...mergeSpacingFolderIntoSpellingResults(
        pageTexts,
        merged,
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
    await ensureStdictPosIndexLoaded();
    await withLabel('맞춤법·사전 자동검색', async () => {
      const morph =
        dictNounOn || dictSplitOn
          ? await prepareDictAutoSearchMorph(pageTexts, merged, {
              spelling: dictNounOn,
              split: dictSplitOn,
            })
          : null;
      const autoGroups = buildDictAutoSearchGroups(
        pageTexts,
        merged,
        { noun: dictNounOn, pronoun: dictPronounOn, meaningSplit: dictSplitOn },
        morph ? { analyze: morph.analyze } : {},
      );
      if (autoGroups.length) merged = [...merged, ...autoGroups];
    });
  }

  const boidaRules = verbBoidaRulesForSpacingCheck(
    resolvedCustomRules,
    spacingEnabledMap,
  );
  if (boidaRules.length) {
    await withLabel('맞춤법·보다 규칙', async () => {
      const { results: boidaGrouped } = await runRuleCheckAsync(
        pageTexts,
        boidaRules,
        { globalExcludePhrases },
      );
      const boidaGroups = await finalizeVerbBoidaSpacingGroups(
        boidaGrouped,
        boidaRules,
        pageTexts,
        { globalExcludePhrases },
      );
      if (boidaGroups.length) merged = [...merged, ...boidaGroups];
    });
  }

  merged = await withLabel('맞춤법·얇다/가늘다(가는)', async () =>
    enrichCautionYaldaGaneMorph(merged, pageTexts),
  );
  merged = await withLabel('맞춤법·다보 낱말 안', async () =>
    enrichSpellingDaboInsideCompoundKeep(merged, pageTexts),
  );
  merged = pruneSpellingHitsOnNonBodyLines(merged, pageTexts);
  merged = pruneSpellingHitsCutMidEojeol(merged, pageTexts);
  merged = await withLabel('맞춤법·쪽 경계 이음', async () =>
    mergePageBoundaryJoinsIntoSpellingResults(
      pageTexts,
      merged,
      spellingActiveRules,
      { globalExcludePhrases },
    ),
  );
  const spellingSorted = sortSpellingResultsForDisplay(merged, pageTexts);
  const spellingHits = spellingSorted.reduce(
    (n, g) => n + (g.instances?.length ?? 0),
    0,
  );
  const spellSec = (performance.now() - tSpell) / 1000;
  console.log(
    `맞춤법 탭 합계  ${spellSec.toFixed(1)}s  결과 ${spellingHits}건`,
  );

  const tCons = performance.now();

  // --- 표기 통일 탭: 후보 prefetch (패널) + 기준 검수(본조 등) ---
  await withLabel('표기통일·후보 prefetch', async () => {
    await prefetchUnifyKiwiSurfaces(pageTexts);
  });

  await withLabel('표기통일·기준검수(본조·합성어)', async () => {
    const { results: grouped } = await runRuleCheckAsync(
      pageTexts,
      consistencyCriteriaActiveRules,
      { globalExcludePhrases },
    );
    const withZeroRows = finalizeConsistencyCheckResults(
      await enrichAuxiliaryDictSolid(
        await enrichAuxiliaryNonAeoSpace(
          await enrichAuxiliaryGluedFromSpaced(
            finalizeConsistencyCheckResults(
              grouped,
              consistencyCriteriaActiveRules,
            ),
            pageTexts,
            {
              rules: consistencyCriteriaActiveRules,
              globalExcludePhrases,
            },
          ),
          pageTexts,
          {
            rules: resolvedCustomRules,
            globalExcludePhrases,
          },
        ),
      ),
      consistencyCriteriaActiveRules,
    );
    const hits = withZeroRows.reduce(
      (n, g) => n + (g.instances?.length ?? 0),
      0,
    );
    const consSec = (performance.now() - tCons) / 1000;
    console.log(
      'consistency groups',
      withZeroRows.length,
      'hits',
      hits,
    );
    console.log(`표기 통일 탭 합계  ${consSec.toFixed(1)}s  결과 ${hits}건`);
  });

  // 기본 꺼진 경로 — 켰을 때 문자열만 (HTTP는 캐시 때문에 덜 나갈 수 있음)
  const adn = [];
  const punct = [];
  for (const page of pageTexts) {
    adn.push(...collectAdnominalMorphSurfaces(page.text));
    punct.push(...collectPunctMorphWindows(page.text));
  }
  console.log('off-by-default unique surfaces', {
    adnominal: new Set(adn).size,
    punct: new Set(punct).size,
  });

  console.log('\n=== Bareun HTTP ===');
  let req = 0;
  for (const [label, b] of buckets) {
    if (!b.requests && !b.texts.size) continue;
    console.log(
      [
        label,
        `${(b.ms / 1000).toFixed(1)}s`,
        `요청 ${b.requests}`,
        `성공 ${b.ok}`,
        `실패 ${b.fail}`,
        `문자열 ${b.texts.size}`,
        `어절 ${b.hangulEojeols.size}`,
        `토큰 ${b.hangulTokens}`,
      ].join('\t'),
    );
    req += b.requests;
  }
  console.log(
    [
      '합계',
      `${((performance.now() - tAll) / 1000).toFixed(1)}s`,
      `요청 ${req}`,
      `고유문자열 ${allSent.size}`,
      `고유어절 ${allHangulEojeols.size}`,
      `한글토큰 ${allHangulTokens}`,
    ].join('\t'),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
