/**
 * 범주별 교정 계획 §4.1 단계 0 — Kiwi 로컬 스파이크.
 * 기본은 앱의 kiwi-nlp(0.23). 0.24.1은 앱 의존성을 바꾸지 않고
 * KIWI_PKG · KIWI_MODEL_DIR · SPIKE_TAG 로만 돌린다.
 *
 * 사용: node scripts/category-proof-stage0-spike.mjs
 * 선택: STDICT_BASE=http://127.0.0.1:5173  (Vite 띄운 뒤 사전 exact 보조)
 * 모델: tmp/kiwi-models/models/cong/base/ (typo.dict 제외)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const kiwiPkgRoot = process.env.KIWI_PKG
  ? path.resolve(process.env.KIWI_PKG)
  : path.join(root, 'node_modules/kiwi-nlp');
const wasmPath = path.join(kiwiPkgRoot, 'dist/kiwi-wasm.wasm');
const modelDir = process.env.KIWI_MODEL_DIR
  ? path.resolve(process.env.KIWI_MODEL_DIR)
  : path.join(root, 'tmp/kiwi-models/models/cong/base');
const outTag = process.env.SPIKE_TAG?.trim() || '';
const outJson = path.join(
  root,
  'tmp',
  outTag
    ? `category-proof-stage0-spike-${outTag}.json`
    : 'category-proof-stage0-spike.json',
);
const outMd = outJson.replace(/\.json$/, '.md');

const MODEL_FILES = [
  'combiningRule.txt',
  'default.dict',
  'extract.mdl',
  'multi.dict',
  'sj.morph',
  'cong.mdl',
  'nounchr.mdl',
  'dialect.dict',
];

/**
 * @typedef {{
 *   id: string,
 *   text: string,
 *   expect: string,
 *   dictQueries: string[],
 * }} SpikeCase
 */

/** @type {SpikeCase[]} */
const CASES = [
  {
    id: 'swieo-gara',
    text: '쉬어 가라고',
    expect:
      '보조 또는 본용언+가다. 붙인 쉬어가다 표제어면 붙여라 후보, 없으면 침묵',
    dictQueries: ['쉬어가다', '쉬어 가다', '가다'],
  },
  {
    id: 'haji-malgo-solid',
    text: '하지말고',
    expect: '-지+보조 말다 → 띄어 씀(split) 후보. 본동사·명사면 아님',
    dictQueries: ['말다', '하다'],
  },
  {
    id: 'haji-malda-spaced',
    text: '하지 말다',
    expect: '이미 띄어 있으면 침묵(또는 확인만)',
    dictQueries: ['말다'],
  },
  {
    id: 'jongi-malda',
    text: '종이를 말다',
    expect: '본동사 VV. 띄어쓰기 제안 없음',
    dictQueries: ['말다'],
  },
  {
    id: 'deureoon-lemma',
    text: '들어오다',
    expect: '합성 기본형 등재(동사). 앞단 실험 빨간 뱃지 근거',
    dictQueries: ['들어오다', '들어 오다'],
  },
  {
    id: 'deureo-on',
    text: '들어 온',
    expect: '본용언+오다 띄움. 붙이면 들어온 / 들어오다 계열',
    dictQueries: ['들어오다', '들어온'],
  },
  {
    id: 'nala-olla',
    text: '날아 올라',
    expect: '오르다 쪽. 오다 짧은 올에 잡히면 안 됨(시트 줄기 분리 후)',
    dictQueries: ['날아오르다', '날아오다', '오르다'],
  },
  {
    id: 'gajeo-olge',
    text: '가져 올게',
    expect: '오다 활용(올게). KEEP',
    dictQueries: ['가져오다', '오다'],
  },
  {
    id: 'ttwi-jimala',
    text: '뛰지말라',
    expect: '말라 표면. 1:1·말/VX 여부만 기록. 깨지면 침묵',
    dictQueries: ['말다'],
  },
  {
    id: 'haji-ma',
    text: '하지마',
    expect: '마 계열. 1:1이 깨지는지만 기록',
    dictQueries: ['말다'],
  },
  {
    id: 'haji-mara',
    text: '하지마라',
    expect: '마라 계열. 1:1이 깨지는지만 기록',
    dictQueries: ['말다'],
  },
  {
    id: 'haji-maseyo',
    text: '하지마세요',
    expect: '마세요 계열. 1:1이 깨지는지만 기록',
    dictQueries: ['말다'],
  },
  {
    id: 'haji-malayo',
    text: '하지말아요',
    expect: '말아요 표면. 1:1·말/VX 여부만 기록',
    dictQueries: ['말다'],
  },
  {
    id: 'haji-malja',
    text: '하지말자',
    expect: '말자 표면. 1:1·말/VX 여부만 기록',
    dictQueries: ['말다'],
  },
  {
    id: 'gmarket',
    text: '지마켓',
    expect: 'KEEP. 지마 단독과 겹침. 제안 없음',
    dictQueries: [],
  },
  {
    id: 'geugeot-malgo',
    text: '그것 말고',
    expect: 'KEEP. 이미 띄어 쓴 말고. 제안 없음',
    dictQueries: [],
  },
  {
    id: 'haji-malgo-spaced',
    text: '하지 말고',
    expect: '이미 띄어 씀. 침묵',
    dictQueries: ['말다'],
  },
  {
    id: 'geu-mal',
    text: '그 말',
    expect: '명사 말. 띄어쓰기 제안 없음',
    dictQueries: ['말'],
  },
  {
    id: 'mari',
    text: '말이',
    expect: '명사+조사 또는 본동사. 보조 말다 split 아님',
    dictQueries: ['말'],
  },
  {
    id: 'sangaji',
    text: '산가지',
    expect: '주의 겹침 후보. 태그만 기록',
    dictQueries: ['산가지'],
  },
  {
    id: 'gyeongje-bunseokga',
    text: '경제 분석가',
    expect: '명사+명사. 표제어 하나여도 붙여라 단정 아님',
    dictQueries: ['경제분석가', '분석가'],
  },
  {
    id: 'ma-bare',
    text: '마',
    expect: '말다 준말. 1순위에 말다가 있는지. 상위 3개만 기록',
    dictQueries: [],
    topN: 3,
  },
  {
    id: 'mara-bare',
    text: '마라',
    expect: '마라(말아라) 준말. 1:1과 말/VX',
    dictQueries: [],
    topN: 3,
  },
  {
    id: 'mayo-bare',
    text: '마요',
    expect: '마요(말아요) 준말. 1:1과 말/VX',
    dictQueries: [],
    topN: 3,
  },
  {
    id: 'maseyo-bare',
    text: '마세요',
    expect: '마+세요. ㄹ 탈락. 1:1',
    dictQueries: [],
    topN: 3,
  },
  {
    id: 'mala-bare',
    text: '말라',
    expect: '1순위가 마르인지, 말+라가 아래인지',
    dictQueries: ['마르다', '말다'],
    topN: 3,
  },
  {
    id: 'mara-full',
    text: '말아',
    expect: '말다 본말 -아. 1:1',
    dictQueries: [],
  },
  {
    id: 'marara-full',
    text: '말아라',
    expect: '말다 본말 -아라. 1:1',
    dictQueries: [],
  },
  {
    id: 'malayo-full',
    text: '말아요',
    expect: '말다 본말 -아요. 1:1',
    dictQueries: [],
  },
  {
    id: 'maseo-full',
    text: '말아서',
    expect: '말아 활용. 1:1이 깨지는지',
    dictQueries: [],
  },
  {
    id: 'haji-mara-full',
    text: '하지말아',
    expect: '하지+말아. 1:1·말/VX',
    dictQueries: [],
  },
  {
    id: 'haji-marara',
    text: '하지말아라',
    expect: '하지+말아라. 1:1·말/VX',
    dictQueries: [],
  },
  {
    id: 'haji-maseo',
    text: '하지말아서',
    expect: '하지+말아서. 1:1·말/VX',
    dictQueries: [],
  },
  {
    id: 'haji-mayo',
    text: '하지마요',
    expect: '하지+마요 준말. 1:1',
    dictQueries: [],
  },
  {
    id: 'haji-malaya',
    text: '하지말아야',
    expect: '하지+말아야. 1:1이 깨지면 침묵. 태그는 단언하지 않음',
    dictQueries: [],
  },
];

function loadModelFiles(dir, names) {
  /** @type {Record<string, Uint8Array>} */
  const out = {};
  for (const name of names) {
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) throw new Error(`모델 파일 없음: ${p}`);
    out[name] = new Uint8Array(fs.readFileSync(p));
  }
  return out;
}

function summarizeTokens(tokens) {
  return (tokens ?? []).map((t) => `${t.str}/${t.tag}`).join(' ');
}

function surface1to1(input, tokens) {
  for (const t of tokens ?? []) {
    if (input.slice(t.position, t.position + t.length) !== t.str) return false;
  }
  return true;
}

/**
 * @param {string} q
 * @param {string} [base]
 */
async function lookupStdict(q, base) {
  if (!base) {
    return { skipped: true, hits: [], error: null };
  }
  const url = `${base.replace(/\/$/, '')}/api/stdict?q=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (res.status === 503) {
      return { skipped: false, hits: [], error: 'STDICT_KEY_MISSING' };
    }
    if (!res.ok) {
      return { skipped: false, hits: [], error: `HTTP_${res.status}` };
    }
    const data = await res.json();
    const items = data?.channel?.item;
    const list = Array.isArray(items) ? items : items ? [items] : [];
    const hits = list.map((it) => ({
      word: String(it.word ?? '').replace(/[-^]/g, ''),
      pos: String(it.pos ?? it.sense?.pos ?? ''),
    }));
    return { skipped: false, hits, error: null };
  } catch (err) {
    return {
      skipped: false,
      hits: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function formatDictCell(lookups) {
  if (!lookups?.length) return '—';
  return lookups
    .map((row) => {
      if (row.skipped) return `${row.q}: (사전 조회 생략)`;
      if (row.error) return `${row.q}: 오류 ${row.error}`;
      if (!row.hits.length) return `${row.q}: 미등재`;
      const bits = row.hits
        .slice(0, 3)
        .map((h) => `${h.word}(${h.pos || '?'})`)
        .join(', ');
      return `${row.q}: ${bits}`;
    })
    .join('<br>');
}

async function main() {
  if (!fs.existsSync(path.join(modelDir, 'cong.mdl'))) {
    console.error('모델 없음:', modelDir);
    process.exit(1);
  }

  const { KiwiBuilder, Match } = await import(
    pathToFileURL(path.join(kiwiPkgRoot, 'dist/index.js')).href
  );
  const pkg = JSON.parse(
    fs.readFileSync(path.join(kiwiPkgRoot, 'package.json'), 'utf8'),
  );
  const stdictBase =
    process.env.STDICT_BASE?.trim() ||
    process.env.VITE_DEV_ORIGIN?.trim() ||
    '';

  const builder = await KiwiBuilder.create(wasmPath);
  const kiwi = await builder.build({
    modelFiles: loadModelFiles(modelDir, MODEL_FILES),
    modelType: 'cong',
    loadDefaultDict: true,
    loadMultiDict: true,
    loadTypoDict: false,
  });

  /** @type {object[]} */
  const rows = [];
  for (const c of CASES) {
    const topN = c.topN > 1 ? c.topN : 1;
    const ranked =
      topN > 1
        ? kiwi.analyzeTopN(c.text, topN, Match.all)
        : [kiwi.analyze(c.text, Match.all)];
    const raw = ranked[0];
    const tokens = raw?.tokens ?? [];
    const candidates = ranked.map((row, index) => ({
      rank: index + 1,
      summary: summarizeTokens(row?.tokens),
      surface1to1: surface1to1(c.text, row?.tokens),
      score: row?.score,
    }));
    const lookups = [];
    for (const q of c.dictQueries) {
      const result = await lookupStdict(q, stdictBase || undefined);
      lookups.push({ q, ...result });
    }
    rows.push({
      id: c.id,
      text: c.text,
      expect: c.expect,
      summary: summarizeTokens(tokens),
      surface1to1: surface1to1(c.text, tokens),
      score: raw?.score,
      candidates: candidates.length > 1 ? candidates : undefined,
      tokens: tokens.map((t) => ({
        str: t.str,
        tag: t.tag,
        position: t.position,
        length: t.length,
      })),
      dict: lookups,
    });
    console.log(`\n[${c.id}] ${c.text}`);
    console.log('  Kiwi:', summarizeTokens(tokens));
    console.log('  1:1:', surface1to1(c.text, tokens));
    if (candidates.length > 1) {
      for (const cand of candidates) {
        console.log(`  #${cand.rank} 1:1=${cand.surface1to1 ? 'Y' : 'N'} ${cand.summary}`);
      }
    }
    for (const d of lookups) {
      if (d.skipped) {
        console.log(`  dict ${d.q}: skipped`);
      } else if (d.error) {
        console.log(`  dict ${d.q}: ${d.error}`);
      } else if (!d.hits.length) {
        console.log(`  dict ${d.q}: missing`);
      } else {
        console.log(
          `  dict ${d.q}:`,
          d.hits.map((h) => `${h.word}/${h.pos}`).join(', '),
        );
      }
    }
  }

  const report = {
    at: new Date().toISOString(),
    kiwiNlpVersion: pkg.version,
    kiwiNlpLicense: pkg.license,
    modelPack: `${path.relative(root, modelDir).replace(/\\/g, '/')} (no typo.dict)`,
    match: 'Match.all',
    stdictBase: stdictBase || null,
    cases: rows,
  };

  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');

  const md = [
    '# 범주별 교정 — 단계 0 Kiwi 스파이크',
    '',
    `- kiwi-nlp: **${pkg.version}** (${pkg.license})`,
    `- 모델: \`tmp/kiwi-models/models/cong/base\` (typo 제외)`,
    `- Match: \`Match.all\``,
    `- 사전 API: ${stdictBase ? `\`${stdictBase}/api/stdict\`` : '생략 (STDICT_BASE 미설정)'}`,
    `- 시각: ${report.at}`,
    '',
    '| 문장 | 기대(가설) | Kiwi 태그 | 1:1 | 사전 exact |',
    '|------|------------|-----------|-----|------------|',
    ...rows.map(
      (r) =>
        `| ${r.text} | ${r.expect} | \`${r.summary}\` | ${r.surface1to1 ? 'Y' : 'N'} | ${formatDictCell(r.dict)} |`,
    ),
    '',
    `JSON: \`${path.relative(root, outJson).replace(/\\/g, '/')}\``,
    '',
  ].join('\n');
  fs.writeFileSync(outMd, md, 'utf8');

  console.log('\n→', outJson);
  console.log('→', outMd);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
