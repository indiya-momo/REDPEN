/**
 * 배포용 skill의 scripts/loanword.mjs 진입점.
 * build-proofreading-skill.mjs 가 esbuild로 엔진·용례집·CMU 사전을 한 파일로 묶는다.
 * 엔진 코드는 src/lib/loanword/ 가 원본이며 여기서는 부르기만 한다.
 */
import { dictionary as cmu } from 'cmu-pronouncing-dictionary';
import yongrye from '../../src/lib/loanword/yongryeEnglish.json';
import { convertPhrase } from '../../src/lib/loanword/convertLoanword.js';
import { lookupYongrye } from '../../src/lib/loanword/yongryeDictionary.js';
import { convertKanaPhrase, isKanaQuery } from '../../src/lib/loanword/kanaTranscribe.js';
import { lookupYongryeByHangul } from '../../src/lib/loanword/loanwordQuery.js';

const USAGE = `외래어 표기 확인 (외래어 표기법 + 국립국어원 용례)

쓰기:
  node loanword.mjs message            원어(영어 철자) → 표기
  node loanword.mjs ドラえもん          일본어 가나 → 표기
  node loanword.mjs 메시지             한글 표기 → 용례에 있는지
  node loanword.mjs 메세지=message     한글 표기가 맞는지 판정

판정(verdict):
  맞음        용례 표기와 같다
  틀림        일반 용어 용례가 있고 표기가 다르다
  엔진 일치   용례는 없고 규칙 엔진 표기와 같다
  검토        용례가 인명·지명뿐이라 같은 대상인지 모르거나,
              용례가 없고 규칙 엔진 표기와 다르다(관용 표기일 수 있음)
  확인 불가   원어를 변환하지 못했다`;

const compact = (s) => String(s ?? '').replace(/\s+/g, '');

const PROPER = new Set(['인명', '지명']);

/** 용례 항목 목록 → 표기들, 그리고 인명·지명뿐인지 */
function summarize(entries) {
  return {
    forms: [...new Set(entries.map((e) => e.h))],
    properOnly: entries.length > 0 && entries.every((e) => PROPER.has(e.c)),
  };
}

function fromSource(src) {
  if (isKanaQuery(src)) {
    const r = convertKanaPhrase(src);
    return { source: src, kind: 'kana', official: [], properOnly: false, engine: r.found ? r.results[0].hangul : null };
  }
  // 여러 단어 지명·복합어는 용례집에 통째로 올라 있는 경우가 있다(las vegas).
  const whole = lookupYongrye(src, yongrye);
  if (whole.length) {
    const { forms, properOnly } = summarize(whole);
    // 여러 단어 이름이 통째로 맞으면 같은 대상으로 본다. 한 단어(margaret, italy)만 모호하다.
    const multiWord = /\s/.test(src.trim());
    return { source: src, kind: 'latin', official: forms, properOnly: properOnly && !multiWord, engine: null, estimated: false };
  }
  const r = convertPhrase(src, cmu, yongrye);
  const allOfficial = r.words.length > 0 && r.words.every((w) => w.source === 'yongrye');
  if (allOfficial) {
    // 단어마다 용례 표기를 이어 붙인 것이 용례 표기다.
    const entries = r.words.flatMap((w) => lookupYongrye(w.word, yongrye));
    return { source: src, kind: 'latin', official: [r.hangul], properOnly: summarize(entries).properOnly, engine: null, estimated: false };
  }
  // 일부 단어만 용례에 있으면(big data의 data) 그 일부를 전체 정답으로 쓰지 않는다.
  // r.hangul은 용례 단어 + 엔진 단어를 이어 붙인 전체 표기다.
  return { source: src, kind: 'latin', official: [], properOnly: false, engine: r.found ? r.hangul : null, estimated: r.estimated };
}

function judge(hangul, src) {
  const info = fromSource(src);
  const officialMatch = info.official.some((h) => compact(h) === compact(hangul));
  let verdict;
  if (info.official.length) {
    // 용례가 인명·지명뿐이면 다른 사람·다른 곳일 수 있다(margaret → 휘트먼, italy → 이털리).
    verdict = officialMatch ? '맞음' : info.properOnly ? '검토' : '틀림';
  } else if (!info.engine) verdict = '확인 불가';
  else verdict = compact(info.engine) === compact(hangul) ? '엔진 일치' : '검토';
  const suggestion = info.official[0] ?? info.engine ?? null;
  const note = verdict === '검토' && info.official.length ? '용례가 인명·지명뿐이라 같은 대상인지 모름' : undefined;
  return {
    query: hangul,
    ...info,
    verdict,
    suggestion: verdict === '맞음' || verdict === '엔진 일치' ? null : suggestion,
    ...(note ? { note } : {}),
  };
}

function run(arg) {
  const eq = arg.indexOf('=');
  if (eq > 0) return judge(arg.slice(0, eq).trim(), arg.slice(eq + 1).trim());
  if (/[가-힣]/.test(arg)) {
    const hits = lookupYongryeByHangul(arg, yongrye).slice(0, 10);
    return { query: arg, kind: 'hangul', status: hits.length ? 'found' : 'not_found', hits };
  }
  return { query: arg, ...fromSource(arg) };
}

const args = process.argv.slice(2).filter((a) => a.trim());
if (!args.length) {
  console.log(USAGE);
  process.exit(1);
}
for (const a of args) console.log(JSON.stringify(run(a)));
