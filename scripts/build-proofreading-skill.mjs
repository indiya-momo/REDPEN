#!/usr/bin/env node
/**
 * 배포용 맞춤법 skill(korean-proofreading)을 시트 JSON과 「한글 맞춤법」 조항에서 뽑아 만든다.
 *
 * 쓰기: node scripts/build-proofreading-skill.mjs --out "<바탕화면>/korean-proofreading"
 *
 * - references/articles.md, spelling.md, spacing.md, review.md, NOTICE.md 는 매번 새로 쓴다(손으로 고치지 않는다).
 * - README.md(판 번호를 채움), SKILL.md, requirements.txt, references/consistency.md, scripts/*.py 는 scripts/proofreading-skill/ 의 원본을 복사한다.
 * - PDF→TXT·kiwiMorph·unify 는 배포 폴더에 넣지 않는다. SKILL.md 에 인디야 저장소 CLI
 *   (npm run txt:export, scripts/_join_txt_linebreak_morph.mjs) 안내만 둔다.
 * - scripts/loanword.mjs 는 src/lib/loanword/ 엔진 + 용례집 + CMU 발음 사전을 esbuild로 한 파일로 묶는다.
 *   Firebase·kornorms 프록시 경로는 넣지 않는다 (loanword-entry 가 loanwordQuery 를 부르지 않음).
 * - 꺼진 시트 행(enabled:false)은 맞춤법 목록에 싣지 않는다. 편집자 검토 항목은 켜짐·꺼짐과 무관하게 싣는다.
 * - B0 「율·률」은 제11항 한 줄과 시드 예시만 싣고, 전개된 finds는 싣지 않는다.
 * - 외래어 표기법(C·C1·C2)과 교육부 개정 용어(F)는 싣지 않는다.
 * - 조문은 고시 문장·용례만 싣고 해설(commentary)은 싣지 않는다.
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  YUL_RYUL_SEED_FINDS,
  isYulRyulSpellingRow,
  wrongYulRyulForm,
} from '../src/lib/yulRyulFindsExpand.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HAND_DIR = join(ROOT, 'scripts', 'proofreading-skill');

const SPACING_ARTICLES = new Set([41, 42, 43, 44, 45, 46, 47, 48, 49, 50]);
const SPELLING_GROUPS = ['B0', 'B1', 'B2'];
const DICT_GROUPS = ['A1', 'A2', 'A'];
const REVIEW_TITLES = ['띄어쓰기로 뜻이 달라지는 경우(명사)', '띄어쓰기로 뜻이 달라지는 경우(용언 등)', '헷갈리기 쉬운 경우'];
const SPACING_TITLES = ['붙여 쓰는 경우', '띄어 쓰는 경우', '앞말에 따라 띄어쓰기가 달라지는 경우'];

const MATCH_MODE_TEXT = {
  'spaced-before': '앞말과 띄어 썼을 때 본다',
  'attached-before': '앞말에 붙여 썼을 때 본다',
  'any-before': '앞말과 띄었든 붙였든 본다',
  'numeral-det-before': '수 관형사 뒤에서 본다',
};

const STDICT_NOTICE =
  '이 절의 목록은 국립국어원 『표준국어대사전』(2026-11-06 내려받기)의 표제어를 바탕으로 만들었다. ' +
  '『표준국어대사전』은 CC BY-SA 2.0 KR에 따라 이용할 수 있다. https://creativecommons.org/licenses/by-sa/2.0/kr/';

function parseArgs(argv) {
  const i = argv.indexOf('--out');
  if (i < 0 || !argv[i + 1]) {
    console.error('사용법: node scripts/build-proofreading-skill.mjs --out <폴더>');
    process.exit(1);
  }
  return { out: resolve(argv[i + 1]) };
}

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const oneLine = (s = '') => String(s).replace(/\s*\n\s*/g, ' / ').trim();

/* ---------- 조문 ---------- */

function renderArticle(a) {
  const head = [a.chapter, a.section].filter(Boolean).join(' · ');
  const out = [`### 제${a.number}항${head ? ` (${head})` : ''}`, '', a.text];
  const list = (items) => items.forEach((e) => out.push(`- ${e}`));
  const notProviso = (e) => e !== a.proviso && !(a.provisoExamples ?? []).includes(e);
  // 앱 규정 화면(HangulOrthographyScreen)과 같은 순서로 고른다. ruleExamples는 표·묶음과 겹치는 날것이다.
  if (a.wordGroups?.length) {
    for (const g of a.wordGroups) {
      if (g.heading) out.push('', g.heading);
      for (const r of g.rules ?? []) {
        if (typeof r === 'string') out.push(`- ${r}`);
        else if (r?.cells) out.push(`- ${r.cells.join(' · ')}`);
      }
    }
  } else if (a.ruleTables?.length) {
    for (const t of a.ruleTables) {
      out.push('', `| ${t.header.join(' | ')} |`, `|${t.header.map(() => '---').join('|')}|`);
      t.rows.forEach((r) => out.push(`| ${r.join(' | ')} |`));
    }
    const rest = (a.ruleExamples ?? []).slice(a.ruleTables[0].rows.length).filter(notProviso);
    if (rest.length) { out.push(''); list(rest); }
  } else if (a.ruleGroups?.length) {
    for (const g of a.ruleGroups) {
      out.push('', g.heading);
      list(g.rows);
    }
  } else if (a.ruleGrid?.length) {
    out.push('');
    a.ruleGrid.forEach((r) => out.push(`- ${r.join(' · ')}`));
    const rest = (a.ruleExamples ?? []).slice(a.ruleGrid.length);
    if (rest.length) list(rest);
  } else if (a.ruleExamples?.length) {
    out.push('');
    list(a.ruleExamples.filter(notProviso));
  }
  if (a.proviso) out.push('', a.proviso);
  if (a.provisoExamples?.length) { out.push(''); list(a.provisoExamples); }
  return out.join('\n');
}

function articleSourceLine(src) {
  return `출처: 국립국어원 「${src.title}」, ${src.notice}. 조문과 용례만 싣고 해설은 싣지 않았다.`;
}

/* ---------- 시트 맞춤법 행 ---------- */

/** 한 규칙 행을 「틀린 꼴 → 맞는 꼴」 쌍으로 푼다. 맞는 꼴을 모를 때는 null. */
function rowPairs(row, { joinIfUnmapped }) {
  const finds = row.finds?.length ? row.finds : [row.find];
  const map = row.findReplaces ?? {};
  return finds.map((f) => {
    if (map[f]) return [f, map[f]];
    if (f === row.find) return [f, row.replace];
    return [f, joinIfUnmapped ? f.replace(/ /g, '') : null];
  });
}

function yulRyulSeedReplace(row, find) {
  if (find === row.find && row.replace) return row.replace;
  if (row.findReplaces?.[find]) return row.findReplaces[find];
  return wrongYulRyulForm(find);
}

function renderYulRyulSpellingRow(row) {
  const examples = YUL_RYUL_SEED_FINDS.flatMap((f) => {
    const r = yulRyulSeedReplace(row, f);
    return r ? [`${f} → ${r}`] : [];
  });
  return `- 제11항: 모음·ㄴ 받침 뒤는 율, 그 밖은 률 — ${examples.join(' · ')}`;
}

function renderSpellingRow(row) {
  if (isYulRyulSpellingRow(row)) return renderYulRyulSpellingRow(row);
  const pairs = rowPairs(row, { joinIfUnmapped: false });
  const known = pairs.filter(([, r]) => r !== null);
  const unknown = pairs.filter(([, r]) => r === null).map(([f]) => f);
  const parts = known.map(([f, r]) => `${f} → ${r}`);
  // 어간만 적은 행: 나머지 활용형은 같은 맞는 꼴의 어간으로 고친다.
  if (unknown.length) parts.push(`${unknown.join(', ')} → ${row.replace}(같은 어간으로)`);
  let line = `- ${parts.join(' · ')}`;
  if (row.tip) line += ` — ${oneLine(row.tip)}`;
  if (row.excludeWords?.length) line += ` (예외: ${row.excludeWords.join(', ')})`;
  return line;
}

function renderDictRow(row) {
  const pairs = rowPairs(row, { joinIfUnmapped: true });
  let line = `- ${pairs.map(([f, r]) => `${f} → ${r}`).join(' · ')}`;
  if (row.excludeWords?.length) line += ` (예외: ${row.excludeWords.join(', ')})`;
  return line;
}

function groupRows(rows, groups) {
  return groups
    .map((g) => {
      const rs = rows.filter((r) => r.dividerGroup === g && r.enabled);
      return rs.length ? { label: rs[0].dividerLabel, rows: rs } : null;
    })
    .filter(Boolean);
}

/* ---------- 편집자 검토(caution) ---------- */

function renderCautionItem(item) {
  // 시트 표시 이름의 「^」는 앱 안 기호라 배포 문서에서는 label을 쓴다.
  const name = item.displayLabel && !item.displayLabel.includes('^') ? item.displayLabel : item.label;
  const out = [`- **${name}** — ${oneLine(item.tip)}`];
  if (MATCH_MODE_TEXT[item.matchMode]) out.push(`  - 보는 자리: ${MATCH_MODE_TEXT[item.matchMode]}`);
  if (item.stems?.length) out.push(`  - 찾는 꼴: ${item.stems.join(', ')}`);
  if (item.except?.length) out.push(`  - 지적하지 않는 말: ${item.except.join(', ')}`);
  return out.join('\n');
}

function renderCautionTitles(groups, titles) {
  const out = [];
  for (const title of titles) {
    const items = groups.filter((g) => g.title === title).flatMap((g) => g.items);
    if (!items.length) continue;
    out.push(`### ${title}`, '', ...items.map(renderCautionItem), '');
  }
  return out.join('\n');
}

/* ---------- 본용언 + 보조 용언 ---------- */

function renderBonBojo(bonBojo) {
  const out = [];
  for (const g of bonBojo.groups) {
    const rules = String(g.tip ?? '')
      .split(/\s*\d\)\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    out.push('원칙:', '', ...rules.map((r, i) => `${i + 1}. ${r}`), '');
    out.push(`이 원칙이 적용되는 보조 용언(기본형 줄기): ${g.items.map((i) => i.label).join(', ')}`, '');
  }
  return out.join('\n');
}

/* ---------- 외래어 표기 엔진 묶기 ---------- */

async function bundleLoanword(outfile) {
  const { build } = await import('esbuild');
  await build({
    entryPoints: [join(HAND_DIR, 'loanword-entry.mjs')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    legalComments: 'inline',
    // 배포판은 Firebase 없이 돈다. 경로가 다시 붙으면 빌드가 실패하게 막는다.
    external: ['firebase', 'firebase/app', 'firebase/auth', 'firebase-admin'],
    banner: {
      js:
        '// 인디야 외래어 표기 엔진 묶음. 원본: src/lib/loanword/. 손으로 고치지 않는다.\n' +
        '// 포함: 국립국어원 외래어 표기 용례, cmu-pronouncing-dictionary(ISC).\n' +
        '// Firebase·인디야 백엔드 설정은 넣지 않는다.',
    },
    logLevel: 'warning',
    plugins: [
      {
        name: 'block-indiya-firebase',
        setup(buildApi) {
          buildApi.onResolve(
            { filter: /firebase(Auth|IdToken)|firebase-admin|[\\/]firebase[\\/]/ },
            (args) => ({
              path: args.path,
              errors: [
                {
                  text: `배포용 loanword 묶음에 Firebase 경로를 넣을 수 없습니다: ${args.path}`,
                },
              ],
            }),
          );
        },
      },
    ],
  });
}

/* ---------- 파일 쓰기 ---------- */

async function main() {
  const { out } = parseArgs(process.argv.slice(2));
  const { HANGUL_ORTHOGRAPHY_ARTICLES: articles, HANGUL_ORTHOGRAPHY_SOURCE: src } = await import(
    pathToFileURL(join(ROOT, 'src/lib/hangulOrthographyArticles.js')).href
  );
  const spelling = readJson('src/data/spelling-rules.json');
  const caution = readJson('src/data/caution-rules.json').groups;
  const bonBojo = readJson('src/data/bon-bojo-rules.json');

  const refDir = join(out, 'references');
  mkdirSync(refDir, { recursive: true });

  const header = (title) =>
    `# ${title}\n\n> 이 파일은 스크립트가 만든다. 손으로 고치지 말고 원본(시트)을 고친 뒤 다시 만든다.\n`;

  // articles.md — 띄어쓰기 조항은 spacing.md에 있으므로 나머지만
  const articlesMd = [
    header('「한글 맞춤법」 조항 (띄어쓰기 제41~50항 제외)'),
    articleSourceLine(src),
    '',
    articles.filter((a) => !SPACING_ARTICLES.has(a.number)).map(renderArticle).join('\n\n'),
    '',
  ].join('\n');

  // spelling.md
  const spellingMd = [
    header('맞춤법 — 잘못된 표현'),
    '조항 원문은 `articles.md`(띄어쓰기는 `spacing.md`).',
    '',
    '「틀린 꼴 → 맞는 꼴 — 근거」 순서다. 「(같은 어간으로)」는 활용형마다 맞는 꼴의 어간을 살려 고친다는 뜻이다.',
    '',
    ...groupRows(spelling, SPELLING_GROUPS).flatMap((g) => [`### ${g.label}`, '', ...g.rows.map(renderSpellingRow), '']),
  ].join('\n');

  // spacing.md
  const spacingMd = [
    header('띄어쓰기 — 조항, 원칙, 사례'),
    '## 1. 「한글 맞춤법」 띄어쓰기 조항 (제41~50항)',
    '',
    articleSourceLine(src),
    '',
    articles.filter((a) => SPACING_ARTICLES.has(a.number)).map(renderArticle).join('\n\n'),
    '',
    '## 2. 붙여 쓰거나 띄어 쓰는 말',
    '',
    renderCautionTitles(caution, SPACING_TITLES),
    '## 3. 본용언 + 보조 용언',
    '',
    renderBonBojo(bonBojo),
    '## 4. 사전에 한 단어로 오른 말(붙여 쓴다)',
    '',
    STDICT_NOTICE,
    '',
    '띄어 쓴 꼴 → 붙여 쓴 꼴. 여기 없는 말이라도 『표준국어대사전』에 한 단어로 올라 있으면 붙여 쓴다(제2항).',
    '',
    ...groupRows(spelling, DICT_GROUPS).flatMap((g) => [`### ${g.label}`, '', ...g.rows.map(renderDictRow), '']),
  ].join('\n');

  // review.md
  const reviewMd = [
    header('검토 — 띄어쓰기나 철자로 뜻이 갈리는 말'),
    '이 파일의 말은 틀림으로 단정하지 않는다. 문맥으로 뜻을 가린 뒤 「검토」로 표시한다.',
    '',
    STDICT_NOTICE,
    '',
    renderCautionTitles(caution, REVIEW_TITLES),
  ].join('\n');

  const { version } = readJson('package.json');
  const noticeMd = [
    '# 출처와 이용 조건',
    '',
    `판: 인디야 ${version} 규칙 기준 (${new Date().toISOString().slice(0, 10)} 생성)`,
    '',
    `- 「${src.title}」: 국립국어원, ${src.notice}. 조문과 용례를 실었다.`,
    `- 『표준국어대사전』: 국립국어원. 사전 표제어를 바탕으로 만든 목록(references/spacing.md 제4절, references/review.md의 「지적하지 않는 말」 등)은 CC BY-SA 2.0 KR을 따른다. 이 목록을 고쳐 다시 배포할 때도 같은 조건과 출처 표시를 유지한다.`,
    '- 그 밖의 규칙 행과 설명: 인디야(indiya.vercel.app) 편집 기준.',
    '- scripts/: 『표준국어대사전』 오픈 API(국립국어원), 「한국어 어문 규범」 용례 Open API(국립국어원), Kiwi(kiwipiepy), 바른(bareun.ai) API를 부른다. 각 서비스의 이용 약관과 키 발급 조건은 사용자가 따른다.',
    '- scripts/loanword.mjs: 국립국어원 「외래어 표기법」 용례 목록(로컬)과 CMU 발음 사전(cmu-pronouncing-dictionary, ISC 라이선스, Copyright (c) 2015 Zeke Sikelianos)을 묶었다. 온라인 용례는 scripts/kornorms.py가 따로 찾는다.',
    '',
  ].join('\n');

  writeFileSync(join(refDir, 'articles.md'), articlesMd);
  writeFileSync(join(refDir, 'spelling.md'), spellingMd);
  writeFileSync(join(refDir, 'spacing.md'), spacingMd);
  writeFileSync(join(refDir, 'review.md'), reviewMd);
  writeFileSync(join(out, 'NOTICE.md'), noticeMd);
  copyFileSync(join(HAND_DIR, 'SKILL.md'), join(out, 'SKILL.md'));
  copyFileSync(join(HAND_DIR, 'consistency.md'), join(refDir, 'consistency.md'));
  copyFileSync(join(HAND_DIR, 'requirements.txt'), join(out, 'requirements.txt'));
  writeFileSync(
    join(out, 'README.md'),
    readFileSync(join(HAND_DIR, 'README.md'), 'utf8')
      .replace('{{VERSION}}', version)
      .replace('{{DATE}}', new Date().toISOString().slice(0, 10)),
  );
  const toolDir = join(out, 'scripts');
  mkdirSync(toolDir, { recursive: true });
  for (const f of readdirSync(join(HAND_DIR, 'scripts')).filter((n) => n.endsWith('.py'))) {
    copyFileSync(join(HAND_DIR, 'scripts', f), join(toolDir, f));
  }

  await bundleLoanword(join(toolDir, 'loanword.mjs'));
  console.log(`만듦: ${out}`);
}

main();
