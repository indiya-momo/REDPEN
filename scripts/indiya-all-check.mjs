/**
 * 인디야 모두 검수 ①~⑤ — 검수전 TXT → TSV 3종
 * ① 맞춤법 규칙  ② 외래어  ③ 편집자 검토  → spelling.tsv (분류 칸)
 * ④ 본용언·보조용언 (묶음 전체 선택)       → bonbojo.tsv
 * ⑤ 표기 통일 (붙임/띄움 혼용 찾기)       → unify.tsv
 *
 * 사용 (저장소 루트):
 *   npx vite-node scripts/indiya-all-check.mjs --txt="<검수전.txt>" [--outDir=tmp/indiya-check] [--max-pages=N]
 *
 * 표본: --max-pages=3 후 사용자 허락 → 전체(플래그 없이) 1회
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
Object.assign(process.env, loadEnv('development', root, ''))
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href

const ORIGIN = 'http://localhost:5173'

function argValue(name, fallback = '') {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`))
  return hit ? hit.slice(name.length + 1) : fallback
}

const txtPath = argValue('--txt')
const outDir = path.resolve(
  root,
  argValue('--outDir', 'tmp/indiya-check'),
)
const maxPages = Number(argValue('--max-pages', '0')) || 0

if (!txtPath) {
  console.error(
    '사용: npx vite-node scripts/indiya-all-check.mjs --txt="<검수전.txt>" [--outDir=tmp/indiya-check] [--max-pages=N]',
  )
  process.exit(1)
}

const origFetch = globalThis.fetch.bind(globalThis)
globalThis.fetch = async (input, init = {}) => {
  let url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : String(input?.url ?? input)
  if (url.startsWith('/')) url = ORIGIN + url
  return origFetch(url, init)
}

function parseMarkedTxt(raw) {
  const normalized = String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
  const re = /\n+--- p\.(\d+) ---\n+/g
  /** @type {{ pageNum: number, text: string }[]} */
  const pages = []
  let lastIndex = 0
  let lastPage = 1
  let m
  while ((m = re.exec(normalized))) {
    const body = normalized.slice(lastIndex, m.index).replace(/^\n+|\n+$/g, '')
    pages.push({ pageNum: lastPage, text: body })
    lastPage = Number(m[1])
    lastIndex = m.index + m[0].length
  }
  const tail = normalized.slice(lastIndex).replace(/^\n+|\n+$/g, '')
  pages.push({ pageNum: lastPage, text: tail })
  return pages.filter((p) => p.text.trim())
}

function tsvEscape(s) {
  return String(s ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\t/g, ' ')
    .trim()
}

function writeTsv(filePath, lines) {
  mkdirSync(path.dirname(filePath), { recursive: true })
  writeFileSync(filePath, lines.join('\n'), 'utf8')
}

/** ⑤ 외래어 이름 표기 통일 (패트리샤/페트리샤) → name-variant.tsv */
async function runLoanName5(pages, outPath) {
  const { runLoanNameVariantUnifyInApp } = await import(
    '../src/lib/loanNameVariant/runInApp.js'
  )
  const groups = await runLoanNameVariantUnifyInApp(pages)
  const lines = [['번호', '쪽', '입력', '대치어', '묶음', '도움말'].join('\t')]
  for (const g of groups) {
    for (const inst of g.instances ?? []) {
      lines.push(
        ['⑤', inst.pageNum, inst.matchedText, inst.suggestedText, g.label, g.tip]
          .map((v) => String(v ?? '').replace(/[\t\n]/g, ' '))
          .join('\t'),
      )
    }
  }
  writeTsv(outPath, lines)
  console.log('name-variant', groups.length)
}

async function bootKiwi() {
  const { loadKiwiNode, resolveKiwiNodePaths } = await import(
    '../src/lib/kiwiMorph/loadNode.js'
  )
  const { setKiwiInstance } = await import('../src/lib/kiwiMorph/runtime.js')
  const kiwiPaths = resolveKiwiNodePaths(root)
  if (!kiwiPaths.ready) {
    console.warn('kiwi model missing — morph paths degraded')
    return
  }
  const kiwi = await loadKiwiNode({ rootDir: root })
  setKiwiInstance(kiwi)
  console.log('kiwi ready')
}

/** ①②③ — 맞춤법 탭 (분류: 맞춤법 규칙 / 외래어 / 편집자 검토 필요 / 띄어쓰기) */
async function runSpelling123(pages, outPath) {
  const {
    BUILT_IN_RULES,
    buildSpellingCheckRuleFromBuiltIn,
    getBuiltInTip,
    isBuiltInRuleEnabled,
    migrateBuiltInEnabled,
  } = await import('../src/lib/builtInRules.js')
  const {
    buildCautionCheckRules,
    defaultCautionEnabled,
    isCautionToggleOn,
  } = await import('../src/lib/cautionRules.js')
  const { isLoanwordSpellingRule } = await import('../src/lib/loanwordCheckRules.js')
  const { runRuleCheckAsync } = await import('../src/lib/ruleEngine.js')
  const { normalizeSpacingFolderEnabled } = await import(
    '../src/lib/spacingFolderBundles.js'
  )
  const {
    mergeSpacingFolderIntoSpellingResults,
    prepareSpacingFolderMorphCache,
  } = await import('../src/lib/spacingFolderCheck.js')
  const { prepareNonAeoAuxSpacing } = await import('../src/lib/nonAeoAuxSpacing.js')
  const { ensureDeHeadwordsLoaded } = await import('../src/lib/stdictDeHeadwords.js')
  const { ensureStdictPosIndexLoaded } = await import('../src/lib/stdictPosIndex.js')
  const {
    DICT_AUTO_SEARCH_NOUN_ID,
    DICT_AUTO_SEARCH_PRONOUN_ID,
    DICT_AUTO_SEARCH_SPLIT_ID,
    buildDictAutoSearchGroups,
  } = await import('../src/lib/dictAutoSearch.js')
  const { prepareDictAutoSearchMorph } = await import(
    '../src/lib/dictAutoSearchMorphPrepare.js'
  )
  const {
    finalizeVerbBoidaSpacingGroups,
    isVerbBoidaItem,
    verbBoidaRulesForSpacingCheck,
  } = await import('../src/lib/verbBoidaSpacingFolder.js')
  const { enrichCautionYaldaGaneMorph } = await import(
    '../src/lib/cautionYaldaGaneMorphFilter.js'
  )
  const { enrichCautionDoeDwaeMorph } = await import(
    '../src/lib/cautionDoeDwaeMorphFilter.js'
  )
  const { enrichCautionKiwiMorph } = await import(
    '../src/lib/cautionKiwiMorphFilter.js'
  )
  const { enrichSpellingDaboInsideCompoundKeep } = await import(
    '../src/lib/daboInsideCompoundKeep.js'
  )
  const { pruneSpellingHitsOnNonBodyLines } = await import(
    '../src/lib/spellingNonBodyLineFilter.js'
  )
  const { pruneSpellingHitsCutMidEojeol } = await import(
    '../src/lib/spellingMidEojeolFilter.js'
  )
  const { mergePageBoundaryJoinsIntoSpellingResults } = await import(
    '../src/lib/pageBoundaryJoinCheck.js'
  )
  const { sortSpellingResultsForDisplay } = await import(
    '../src/utils/main-screen-helpers.js'
  )
  const { ensureDefaultAuxiliaryVerbs } = await import(
    '../src/lib/defaultAuxiliaryVerbs.js'
  )

  const builtInEnabled = migrateBuiltInEnabled({})
  const cautionEnabled = defaultCautionEnabled()
  const spacingEnabledMap = normalizeSpacingFolderEnabled()
  const spellingActiveRules = [
    ...BUILT_IN_RULES.filter((r) => isBuiltInRuleEnabled(builtInEnabled, r)).map(
      (r) =>
        buildSpellingCheckRuleFromBuiltIn({
          ...r,
          enabled: true,
          category: isLoanwordSpellingRule(r) ? 'loanword' : 'spelling',
        }),
    ),
    ...buildCautionCheckRules(cautionEnabled).map((r) => ({ ...r, enabled: true })),
  ]
  const resolvedCustomRules = ensureDefaultAuxiliaryVerbs([])
  const globalExcludePhrases = []

  const t0 = performance.now()
  let { results: merged } = await runRuleCheckAsync(pages, spellingActiveRules, {
    globalExcludePhrases,
  })

  if (spacingEnabledMap.nonAeoAux) {
    await prepareNonAeoAuxSpacing(pages, { bootKiwi: async () => false })
  }
  if (spacingEnabledMap.dependentRieulKka) {
    await Promise.all([ensureDeHeadwordsLoaded(), ensureStdictPosIndexLoaded()])
  }
  await prepareSpacingFolderMorphCache(pages, spacingEnabledMap)
  merged = [
    ...merged,
    ...mergeSpacingFolderIntoSpellingResults(pages, merged, spacingEnabledMap),
  ]

  const dictNounOn = builtInEnabled[DICT_AUTO_SEARCH_NOUN_ID] === true
  const dictPronounOn = builtInEnabled[DICT_AUTO_SEARCH_PRONOUN_ID] === true
  const dictSplitOn = isCautionToggleOn(cautionEnabled, DICT_AUTO_SEARCH_SPLIT_ID)
  if (dictNounOn || dictPronounOn || dictSplitOn) {
    await ensureStdictPosIndexLoaded()
    const morph =
      dictNounOn || dictSplitOn
        ? await prepareDictAutoSearchMorph(pages, merged, {
            spelling: dictNounOn,
            split: dictSplitOn,
          })
        : null
    const autoGroups = buildDictAutoSearchGroups(
      pages,
      merged,
      { noun: dictNounOn, pronoun: dictPronounOn, meaningSplit: dictSplitOn },
      morph ? { analyze: morph.analyze } : {},
    )
    if (autoGroups.length) merged = [...merged, ...autoGroups]
  }
  const {
    UNLISTED_COMPOUND_NOUN_CAUTION_ID,
    buildUnlistedCompoundNounCautionGroups,
  } = await import('../src/lib/unlistedCompoundNounCaution.js')
  if (isCautionToggleOn(cautionEnabled, UNLISTED_COMPOUND_NOUN_CAUTION_ID)) {
    await ensureStdictPosIndexLoaded()
    const compoundGroups = buildUnlistedCompoundNounCautionGroups(pages)
    if (compoundGroups.length) merged = [...merged, ...compoundGroups]
  }

  const boidaRules = verbBoidaRulesForSpacingCheck(
    resolvedCustomRules,
    spacingEnabledMap,
  )
  if (boidaRules.length) {
    const { results: boidaGrouped } = await runRuleCheckAsync(pages, boidaRules, {
      globalExcludePhrases,
    })
    const boidaGroups = await finalizeVerbBoidaSpacingGroups(
      boidaGrouped,
      boidaRules,
      pages,
      { globalExcludePhrases },
    )
    if (boidaGroups.length) merged = [...merged, ...boidaGroups]
  }

  merged = await enrichCautionYaldaGaneMorph(merged, pages)
  merged = await enrichCautionDoeDwaeMorph(merged, pages)
  merged = await enrichCautionKiwiMorph(merged, pages)
  merged = await enrichSpellingDaboInsideCompoundKeep(merged, pages)
  merged = pruneSpellingHitsOnNonBodyLines(merged, pages)
  merged = pruneSpellingHitsCutMidEojeol(merged, pages)
  merged = await mergePageBoundaryJoinsIntoSpellingResults(
    pages,
    merged,
    spellingActiveRules,
    { globalExcludePhrases },
  )
  const spellingSorted = sortSpellingResultsForDisplay(merged, pages)

  const lines = ['번호\t쪽\t입력\t대치어\t도움말\t분류']
  /** @type {Record<string, number>} */
  const counts = {
    '① 맞춤법 규칙': 0,
    '② 외래어': 0,
    '③ 편집자 검토 필요': 0,
    띄어쓰기: 0,
  }
  let rows = 0
  for (const group of spellingSorted) {
    const isCaution = group.category === 'caution'
    const isSpacing = String(group.category ?? '').startsWith('spacing:')
    let number = '①'
    let category = '맞춤법 규칙'
    if (isCaution) {
      number = '③'
      category = '편집자 검토 필요'
    } else if (group.category === 'loanword') {
      number = '②'
      category = '외래어'
    } else if (isSpacing) {
      number = '①'
      category = '띄어쓰기'
    }
    const tip =
      String(group.tip || '').trim() ||
      getBuiltInTip(group.find, group.replace, group.spellingRuleId) ||
      ''
    const fallbackReplace = String(group.replace ?? '').trim()
    for (const inst of group.instances || []) {
      const matched = String(inst.matchedText ?? '').trim()
      if (!matched) continue
      const suggested = isCaution
        ? ''
        : String(inst.suggestedText ?? fallbackReplace).trim()
      lines.push(
        [
          number,
          inst.pageNum ?? '',
          tsvEscape(matched),
          tsvEscape(suggested),
          tsvEscape(tip),
          tsvEscape(category),
        ].join('\t'),
      )
      rows += 1
      const key =
        number === '③'
          ? '③ 편집자 검토 필요'
          : number === '②'
            ? '② 외래어'
            : category === '띄어쓰기'
              ? '띄어쓰기'
              : '① 맞춤법 규칙'
      counts[key] = (counts[key] || 0) + 1
    }
  }
  writeTsv(outPath, lines)
  console.log(
    '①②③ spelling.tsv',
    rows,
    counts,
    `${((performance.now() - t0) / 1000).toFixed(1)}s`,
  )
  return rows
}

/** ④ 본용언·보조용언 — 묶음 전체 선택 */
async function runBonBojo4(pages, outPath) {
  const { runRuleCheckAsync } = await import('../src/lib/ruleEngine.js')
  const { ensureDefaultAuxiliaryVerbs } = await import(
    '../src/lib/defaultAuxiliaryVerbs.js'
  )
  const {
    setAllAuxiliaryVerbBundles,
    countAuxiliaryVerbBundlesActive,
    listAuxiliaryVerbBundles,
  } = await import('../src/lib/auxiliaryVerbRegister.js')
  const { isVerbBoidaItem } = await import('../src/lib/verbBoidaSpacingFolder.js')
  const {
    finalizeConsistencyCheckResults,
    pruneAuxiliaryOverlappingNonAeoSpacing,
  } = await import('../src/lib/checkResultUtils.js')
  const { prepareNonAeoAuxSpacing } = await import(
    '../src/lib/nonAeoAuxSpacing.js'
  )
  const { enrichAuxiliaryGluedFromSpaced } = await import(
    '../src/lib/auxiliaryGluedFromSpaced.js'
  )
  const { enrichAuxiliaryNonAeoSpace } = await import(
    '../src/lib/auxiliaryNonAeoSpace.js'
  )
  const { enrichAuxiliaryDictSolid } = await import(
    '../src/lib/auxiliaryDictSolid.js'
  )
  const { prefetchUnifyKiwiSurfaces } = await import(
    '../src/lib/unifyCandidateDiscover.js'
  )

  let resolvedCustomRules = ensureDefaultAuxiliaryVerbs([])
  resolvedCustomRules = setAllAuxiliaryVerbBundles(resolvedCustomRules, true)
  console.log(
    '④ bundles',
    countAuxiliaryVerbBundlesActive(resolvedCustomRules),
    '/',
    listAuxiliaryVerbBundles().length,
  )

  const auxiliaryRules = resolvedCustomRules
    .filter(
      (r) =>
        r.enabled &&
        r.patternKind === 'auxiliary-verb' &&
        !r.auxNonAeoGate &&
        !isVerbBoidaItem(r),
    )
    .map((r) => ({ ...r, category: 'consistency' }))
  const globalExcludePhrases = []

  const t0 = performance.now()
  await prefetchUnifyKiwiSurfaces(pages)
  await prepareNonAeoAuxSpacing(pages)
  const { results: grouped } = await runRuleCheckAsync(pages, auxiliaryRules, {
    globalExcludePhrases,
  })
  const withZeroRows = finalizeConsistencyCheckResults(
    pruneAuxiliaryOverlappingNonAeoSpacing(
      await enrichAuxiliaryDictSolid(
        await enrichAuxiliaryNonAeoSpace(
          await enrichAuxiliaryGluedFromSpaced(
            finalizeConsistencyCheckResults(grouped, auxiliaryRules),
            pages,
            { rules: auxiliaryRules, globalExcludePhrases },
          ),
          pages,
          { rules: resolvedCustomRules, globalExcludePhrases },
        ),
        { pageTexts: pages },
      ),
      pages,
    ),
    auxiliaryRules,
  )

  const { formatAuxVerbPairCell } = await import(
    '../src/lib/auxiliaryMorphFilter.js'
  )
  const { auxDictSolidExportFields } = await import(
    '../src/lib/exportResults.js'
  )
  const { AUX_VERB_PAIR_UNIFY_PATTERN_KIND } = await import(
    '../src/lib/auxiliaryVerbPairUnify.js'
  )
  const { countAuxiliaryMatchedSpacingSurfaces } = await import(
    '../src/lib/auxiliaryVerbSpacingSummary.js'
  )
  const lines = ['번호\t쪽\t입력\t용언 + 용언\t대치어\t도움말\t기준']
  const unifyLines = [
    '번호\t용언 + 용언\t등급\t방향\t붙임\t띄움\t총\t대치예',
  ]
  let rows = 0
  let unifyBundles = 0
  for (const group of withZeroRows) {
    if (group.patternKind === AUX_VERB_PAIR_UNIFY_PATTERN_KIND) {
      unifyBundles += 1
      const spacing = countAuxiliaryMatchedSpacingSurfaces(group.instances)
      const sample = (group.instances || []).find((inst) =>
        /\s/.test(String(inst.matchedText ?? '')),
      )
      unifyLines.push(
        [
          '④쌍통일',
          tsvEscape(group.label || ''),
          tsvEscape(group.tip || ''),
          tsvEscape(group.auxPairUnifyDirection || ''),
          spacing.glued,
          spacing.spaced,
          (group.instances || []).length,
          tsvEscape(
            sample
              ? `${sample.matchedText}→${sample.suggestedText}`
              : '',
          ),
        ].join('\t'),
      )
      continue
    }
    const tip = String(group.tip || group.label || group.find || '').trim()
    const label = String(
      group.label || group.find || group.patternKind || group.id || '',
    ).trim()
    const fallbackReplace = String(group.replace ?? '').trim()
    for (const inst of group.instances || []) {
      const matched = String(inst.matchedText ?? '').trim()
      if (!matched) continue
      const solid = auxDictSolidExportFields(inst)
      lines.push(
        [
          '④',
          inst.pageNum ?? '',
          tsvEscape(matched),
          tsvEscape(solid ? solid.lemma : formatAuxVerbPairCell(inst)),
          tsvEscape(
            solid
              ? solid.suggested
              : String(inst.suggestedText ?? fallbackReplace).trim(),
          ),
          tsvEscape(solid ? solid.tip : tip),
          tsvEscape(label),
        ].join('\t'),
      )
      rows += 1
    }
  }
  writeTsv(outPath, lines)
  const unifyPath = path.join(path.dirname(outPath), 'verbpair-unify.tsv')
  writeTsv(unifyPath, unifyLines)
  console.log(
    '④ bonbojo.tsv',
    rows,
    'verbpair-unify',
    unifyBundles,
    `${((performance.now() - t0) / 1000).toFixed(1)}s`,
  )
  return rows
}

/** ⑤ 표기 통일하기 */
async function runUnify5(pages, outPath) {
  const { discoverSpacingUnifyCandidatesAsync } = await import(
    '../src/lib/unifyCandidateDiscover.js'
  )
  const t0 = performance.now()
  const result = await discoverSpacingUnifyCandidatesAsync(pages, {
    includeRaw: true,
  })
  const lines = ['번호\t추천\t총횟수\t변형\t횟수\t쪽']
  let rows = 0
  for (const c of result.clusters) {
    const recommended = c.recommendedUnify || ''
    for (const form of c.variants) {
      const count = c.counts[form] ?? 0
      const pageList = [
        ...new Set((c.occurrencesByVariant[form] ?? []).map((o) => o.pageNum)),
      ]
        .sort((a, b) => a - b)
        .join(',')
      lines.push(
        [
          '⑤',
          tsvEscape(recommended),
          c.totalCount,
          tsvEscape(form),
          count,
          pageList,
        ].join('\t'),
      )
      rows += 1
    }
  }
  writeTsv(outPath, lines)
  console.log(
    '⑤ unify.tsv',
    'clusters',
    result.clusters.length,
    'rows',
    rows,
    'morphFilter',
    Boolean(result.morphFilterActive),
    `${((performance.now() - t0) / 1000).toFixed(1)}s`,
  )
  return { clusters: result.clusters.length, rows }
}

function readTsvRows(filePath) {
  const raw = readFileSync(filePath, 'utf8')
  const lines = raw.split(/\r?\n/).filter(Boolean)
  if (!lines.length) return { header: [], rows: [] }
  const header = lines[0].split('\t')
  const rows = lines.slice(1).map((line) => {
    const cols = line.split('\t')
    /** @type {Record<string, string>} */
    const row = {}
    header.forEach((h, i) => {
      row[h] = cols[i] ?? ''
    })
    return row
  })
  return { header, rows }
}

/** TSV → 검수 엑셀(④에 용언 + 용언 포함) */
async function writeIndiyaExportXlsx(dir) {
  const ExcelJS = (await import('exceljs')).default
  const { ALL_CHECK_EXPORT_SHEET_NAMES } = await import(
    '../src/lib/allCheckEstimate.js'
  )
  const wb = new ExcelJS.Workbook()
  wb.creator = '인디야'

  const spelling = readTsvRows(path.join(dir, 'spelling.tsv'))
  const byCat = {
    '① 맞춤법 규칙': [],
    '② 외래어': [],
    '③ 편집자 검토 필요': [],
    띄어쓰기: [],
  }
  for (const row of spelling.rows) {
    const cat = row['분류'] || ''
    if (byCat[cat]) byCat[cat].push(row)
    else byCat['① 맞춤법 규칙'].push(row)
  }

  function addSpellingSheet(name, rows) {
    const ws = wb.addWorksheet(name)
    const headers = ['구분', '기준', '설명', '발견 문구', '수정안', '페이지']
    ws.getRow(3).values = [null, ...headers]
    let r = 4
    for (const row of rows) {
      ws.getRow(r).values = [
        null,
        row['분류'] || '',
        row['도움말'] || '',
        '',
        row['입력'] || '',
        row['대치어'] || '',
        row['쪽'] ? `${row['쪽']}P` : '',
      ]
      r += 1
    }
  }

  addSpellingSheet(
    ALL_CHECK_EXPORT_SHEET_NAMES.spelling,
    byCat['① 맞춤법 규칙'],
  )
  addSpellingSheet(ALL_CHECK_EXPORT_SHEET_NAMES.loanword, byCat['② 외래어'])
  addSpellingSheet(
    ALL_CHECK_EXPORT_SHEET_NAMES.caution,
    [...byCat['③ 편집자 검토 필요'], ...byCat['띄어쓰기']],
  )

  const bon = readTsvRows(path.join(dir, 'bonbojo.tsv'))
  {
    const ws = wb.addWorksheet(ALL_CHECK_EXPORT_SHEET_NAMES.auxiliary)
    const headers = [
      '구분',
      '기준',
      '설명',
      '발견 문구',
      '용언 + 용언',
      '수정안',
      '페이지',
    ]
    ws.getRow(3).values = [null, ...headers]
    let r = 4
    for (const row of bon.rows) {
      ws.getRow(r).values = [
        null,
        '본용언·보조용언',
        row['기준'] || '',
        row['도움말'] || '',
        row['입력'] || '',
        row['용언 + 용언'] || '',
        row['대치어'] || '',
        row['쪽'] ? `${row['쪽']}P` : '',
      ]
      r += 1
    }
  }

  const unify = readTsvRows(path.join(dir, 'unify.tsv'))
  {
    const ws = wb.addWorksheet(ALL_CHECK_EXPORT_SHEET_NAMES.unify)
    const headers = ['구분', '기준', '설명', '발견 문구', '수정안', '페이지']
    ws.getRow(3).values = [null, ...headers]
    let r = 4
    for (const row of unify.rows) {
      ws.getRow(r).values = [
        null,
        '표기 통일',
        row['추천'] || '',
        '',
        row['변형'] || '',
        row['추천'] || '',
        row['쪽'] || '',
      ]
      r += 1
    }
  }

  const xlsxPath = path.join(dir, 'indiya-export.xlsx')
  await wb.xlsx.writeFile(xlsxPath)
  const deskName = `261210_스트리트이코노미-4교_인디야.xlsx`
  const deskPath = path.join(
    process.env.USERPROFILE || '',
    'Desktop',
    deskName,
  )
  await wb.xlsx.writeFile(deskPath)
  console.log('xlsx', xlsxPath)
  console.log('desktop', deskPath)
  return { xlsxPath, deskPath }
}

async function main() {
  const absTxt = path.resolve(txtPath)
  let pages = parseMarkedTxt(readFileSync(absTxt, 'utf8'))
  if (maxPages > 0) pages = pages.slice(0, maxPages)
  console.log('txt', absTxt)
  console.log(
    'pages',
    pages.length,
    maxPages > 0 ? `(max-pages=${maxPages})` : '(full)',
  )
  mkdirSync(outDir, { recursive: true })

  // 사전 파일 4개 중 하나라도 못 받으면 빈 사전으로 조용히 넘어가지 않고 여기서 멈춘다.
  const { publicAssetUrl } = await import('../src/lib/publicAssetUrl.js')
  const { assertCheckScriptDictFilesReachable } = await import(
    '../src/lib/checkScriptDictFiles.js'
  )
  await assertCheckScriptDictFilesReachable({ urlFor: (p) => publicAssetUrl(p) })
  console.log('dict files ok')

  await bootKiwi()

  const spellingPath = path.join(outDir, 'spelling.tsv')
  const bonbojoPath = path.join(outDir, 'bonbojo.tsv')
  const unifyPath = path.join(outDir, 'unify.tsv')

  await runSpelling123(pages, spellingPath)
  await runBonBojo4(pages, bonbojoPath)
  await runUnify5(pages, unifyPath)
  await runLoanName5(pages, path.join(outDir, 'name-variant.tsv'))
  await writeIndiyaExportXlsx(outDir)

  console.log('\n=== done ①~⑤ ===')
  console.log(spellingPath)
  console.log(bonbojoPath)
  console.log(unifyPath)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
