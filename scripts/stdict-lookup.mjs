/**
 * 표준국어대사전 로컬 조회 (키 없이, 레포의 색인만 읽음).
 * 사용: node scripts/stdict-lookup.mjs 살아생전 그중 꺼져가다
 * 출력: 단어마다 JSON 한 줄 (stdict.py와 같은 모양, 뜻풀이는 없음)
 *   {"query":"그중","status":"found","hits":[{"word":"그중","raw":"그-중","pos":"명사"}],"arrow":false}
 *   status: found | not_found | unavailable(색인 파일 없음)
 *   arrow: 뜻풀이가 모두 「→」인 표제어(stdict-arrow-keys.json)면 true. 다른 표제어로 보내는 말이므로 그 표제어를 확인한다.
 * 키 규칙: NFC + 한글 음절만 (앱 hangulOnlyKey와 같음). 띄어쓰기·붙임표는 키에서 사라지므로
 *   "한 단어로 올랐는가(히트+품사)"만 말해 주고 붙임/띄움을 단정하지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'public', 'data');

function hangulOnlyKey(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[^가-힣]/gu, '');
}

/** 사전 표기 → 표제어: -, ^ 와 동음이의 번호(끝 숫자) 제거 */
function cleanWord(raw) {
  return String(raw ?? '')
    .replace(/[-^]/gu, '')
    .replace(/\d+$/u, '')
    .trim();
}

const words = process.argv.slice(2).map((w) => w.trim()).filter(Boolean);
if (!words.length) {
  console.error('사용: node scripts/stdict-lookup.mjs <단어> [단어 ...]');
  process.exit(1);
}

let index;
let arrowKeys;
try {
  index = JSON.parse(
    fs.readFileSync(path.join(dataDir, 'stdict-pos-index.json'), 'utf8'),
  ).index;
  arrowKeys = new Set(
    JSON.parse(
      fs.readFileSync(path.join(dataDir, 'stdict-arrow-keys.json'), 'utf8'),
    ).keys,
  );
} catch (err) {
  for (const w of words) {
    console.log(
      JSON.stringify({ query: w, status: 'unavailable', reason: String(err.message) }),
    );
  }
  process.exit(2);
}

for (const w of words) {
  const key = hangulOnlyKey(w);
  const raw = key ? index[key] : undefined;
  const hits = Array.isArray(raw)
    ? raw.map((h) => ({ word: cleanWord(h.word), raw: h.word, pos: h.pos }))
    : [];
  console.log(
    JSON.stringify({
      query: w,
      status: hits.length ? 'found' : 'not_found',
      hits,
      arrow: arrowKeys.has(key),
    }),
  );
}
