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
  틀림        용례가 있고 표기가 다르다
  엔진 일치   용례는 없고 규칙 엔진 표기와 같다
  검토        용례가 없고 규칙 엔진 표기와 다르다(관용 표기일 수 있음)
  확인 불가   원어를 변환하지 못했다`;

const compact = (s) => String(s ?? '').replace(/\s+/g, '');

function fromSource(src) {
  if (isKanaQuery(src)) {
    const r = convertKanaPhrase(src);
    return { source: src, kind: 'kana', official: [], engine: r.found ? r.results[0].hangul : null };
  }
  // 여러 단어 지명·복합어는 용례집에 통째로 올라 있는 경우가 있다(las vegas).
  const whole = [...new Set(lookupYongrye(src, yongrye).map((e) => e.h))];
  if (whole.length) return { source: src, kind: 'latin', official: whole, engine: null, estimated: false };
  const r = convertPhrase(src, cmu, yongrye);
  const official = [...new Set(r.words.flatMap((w) => w.officialForms))];
  // 용례가 없는 단어가 하나라도 있으면 그 부분은 엔진 표기다.
  const engine = r.found ? r.hangul : null;
  const allOfficial = r.words.every((w) => w.source === 'yongrye');
  return {
    source: src,
    kind: 'latin',
    official: allOfficial ? [r.hangul, ...official.filter((h) => h !== r.hangul)] : official,
    engine: allOfficial ? null : engine,
    estimated: r.estimated,
  };
}

function judge(hangul, src) {
  const info = fromSource(src);
  const officialMatch = info.official.some((h) => compact(h) === compact(hangul));
  let verdict;
  if (info.official.length) verdict = officialMatch ? '맞음' : '틀림';
  else if (!info.engine) verdict = '확인 불가';
  else verdict = compact(info.engine) === compact(hangul) ? '엔진 일치' : '검토';
  const suggestion = info.official[0] ?? info.engine ?? null;
  return { query: hangul, ...info, verdict, suggestion: verdict === '맞음' || verdict === '엔진 일치' ? null : suggestion };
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
