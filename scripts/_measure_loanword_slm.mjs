/**
 * 외래어 원어 추정(카나나 SLM) + 외래어 표기 엔진 판정 측정. 읽기 전용, 앱 코드 불변.
 *
 * 정답지: 시트 spelling_rules 외래어 행(C·C1·C2, 켜진 것).
 *   - 틀린 표기(finds)  → 틀림이나 검토로 잡히고 고칠 말이 시트 replace와 같아야 한다.
 *   - 바른 표기(replace) → 맞음이나 엔진 일치여야 한다(오탐 확인).
 *
 * 준비: 카나나 서버를 먼저 켠다(/카). 기본 주소 http://127.0.0.1:8000/v1/chat/completions
 * 실행(부분, 기본 20건씩):
 *   node --import ./scripts/_json-import-hook.mjs scripts/_measure_loanword_slm.mjs --group=C --limit=20
 * 옵션: --group=C|C1|C2|all  --limit=N(그룹·종류마다)  --endpoint=URL
 * 결과: tmp/loanword-slm-measure-<시각>.json, 요약은 화면에.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dictionary as cmu } from 'cmu-pronouncing-dictionary';
import yongrye from '../src/lib/loanword/yongryeEnglish.json';
import { convertPhrase } from '../src/lib/loanword/convertLoanword.js';
import { lookupYongrye } from '../src/lib/loanword/yongryeDictionary.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : def;
};
const GROUP = arg('group', 'C');
const LIMIT = Number(arg('limit', '20'));
const ENDPOINT = arg('endpoint', process.env.LOANWORD_SLM_ENDPOINT || 'http://127.0.0.1:8000/v1/chat/completions');
const MODEL = 'kakaocorp/kanana-2-1.3b-instruct';
const compact = (s) => String(s ?? '').replace(/\s+/g, '');

/* ---------- 정답지 ---------- */

function loadCases() {
  const rows = JSON.parse(readFileSync(join(ROOT, 'src/data/spelling-rules.json'), 'utf8'));
  const groups = GROUP === 'all' ? ['C', 'C1', 'C2'] : [GROUP];
  const wrong = [];
  const right = new Map();
  for (const r of rows) {
    if (!r.enabled || !groups.includes(r.dividerGroup)) continue;
    const finds = r.finds?.length ? r.finds : [r.find];
    for (const f of finds) {
      const expected = r.findReplaces?.[f] ?? r.replace;
      wrong.push({ group: r.dividerGroup, word: f, expected });
      if (!right.has(expected)) right.set(expected, { group: r.dividerGroup, word: expected, expected });
    }
  }
  return { wrong: wrong.slice(0, LIMIT), right: [...right.values()].slice(0, LIMIT) };
}

/* ---------- 카나나 ---------- */

const SYSTEM =
  '너는 한국어 글 속 외래어의 원어를 찾는다. 한글 표기 하나를 받으면 외래어인지 판단하고, ' +
  '외래어면 원어를 로마자 철자로 적는다. 철자가 틀린 한글 표기여도 원래 단어를 적는다. ' +
  'JSON 한 줄만 답한다. 예: {"loan":true,"src":"message"} 또는 {"loan":false}';

async function askKanana(word) {
  const started = Date.now();
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `한글 표기: ${word}` },
        ],
      }),
      signal: AbortSignal.timeout(300_000),
    });
    const body = await res.json();
    const text = String(body?.choices?.[0]?.message?.content ?? '');
    const m = text.match(/\{[^{}]*\}/);
    let parsed = null;
    try {
      parsed = m ? JSON.parse(m[0]) : null;
    } catch {
      parsed = null;
    }
    return { raw: text, loan: parsed?.loan === true, src: parsed?.src ? String(parsed.src).trim() : null, ms: Date.now() - started };
  } catch (err) {
    return { raw: '', loan: false, src: null, error: String(err), ms: Date.now() - started };
  }
}

/* ---------- 엔진 판정 (배포용 loanword-entry.mjs와 같은 순서) ---------- */

function judge(hangul, src) {
  if (!src) return { verdict: '원어 없음', suggestion: null };
  const whole = [...new Set(lookupYongrye(src, yongrye).map((e) => e.h))];
  let official = whole;
  let engine = null;
  if (!whole.length) {
    const r = convertPhrase(src, cmu, yongrye);
    const allOfficial = r.words.every((w) => w.source === 'yongrye');
    official = allOfficial ? [r.hangul] : [];
    engine = !allOfficial && r.found ? r.hangul : null;
  }
  let verdict;
  if (official.length) verdict = official.some((h) => compact(h) === compact(hangul)) ? '맞음' : '틀림';
  else if (!engine) verdict = '확인 불가';
  else verdict = compact(engine) === compact(hangul) ? '엔진 일치' : '검토';
  return { verdict, suggestion: official[0] ?? engine ?? null, official, engine };
}

/* ---------- 실행 ---------- */

async function runSet(name, cases) {
  const out = [];
  for (const [i, c] of cases.entries()) {
    const k = await askKanana(c.word);
    const j = judge(c.word, k.loan ? k.src : null);
    out.push({ ...c, kanana: k, ...j });
    process.stdout.write(`\r${name} ${i + 1}/${cases.length}`);
  }
  process.stdout.write('\n');
  return out;
}

function count(list, pred) {
  return list.filter(pred).length;
}

const { wrong, right } = loadCases();
console.log(`그룹 ${GROUP}, 틀린 표기 ${wrong.length}건 · 바른 표기 ${right.length}건, 서버 ${ENDPOINT}`);
const wrongRes = await runSet('틀린 표기', wrong);
const rightRes = await runSet('바른 표기', right);

const summary = {
  group: GROUP,
  wrong: {
    total: wrongRes.length,
    loanRecognized: count(wrongRes, (r) => r.kanana.loan),
    caught: count(wrongRes, (r) => r.verdict === '틀림' || r.verdict === '검토'),
    caughtAsWrong: count(wrongRes, (r) => r.verdict === '틀림'),
    suggestionMatches: count(wrongRes, (r) => compact(r.suggestion) === compact(r.expected)),
    missed: count(wrongRes, (r) => !['틀림', '검토'].includes(r.verdict)),
  },
  right: {
    total: rightRes.length,
    passed: count(rightRes, (r) => ['맞음', '엔진 일치', '원어 없음', '확인 불가'].includes(r.verdict)),
    falseWrong: count(rightRes, (r) => r.verdict === '틀림'),
    falseReview: count(rightRes, (r) => r.verdict === '검토'),
  },
  errors: count([...wrongRes, ...rightRes], (r) => r.kanana.error),
  avgMs: Math.round(
    [...wrongRes, ...rightRes].reduce((s, r) => s + r.kanana.ms, 0) / Math.max(1, wrongRes.length + rightRes.length),
  ),
};

mkdirSync(join(ROOT, 'tmp'), { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = join(ROOT, 'tmp', `loanword-slm-measure-${stamp}.json`);
writeFileSync(file, JSON.stringify({ summary, wrong: wrongRes, right: rightRes }, null, 2));

const w = summary.wrong;
const r = summary.right;
console.log(`
[틀린 표기 ${w.total}건]
  카나나가 외래어로 본 것   ${w.loanRecognized}
  잡힘(틀림+검토)           ${w.caught}  (그중 틀림 ${w.caughtAsWrong})
  고칠 말이 시트와 같음      ${w.suggestionMatches}
  놓침                      ${w.missed}
[바른 표기 ${r.total}건]
  통과                      ${r.passed}
  틀림으로 잘못 잡음         ${r.falseWrong}
  검토로 잘못 올림           ${r.falseReview}
서버 오류 ${summary.errors}건, 건당 평균 ${summary.avgMs}ms
결과 파일: ${file}`);
