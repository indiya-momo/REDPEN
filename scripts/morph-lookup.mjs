/**
 * 형태소 분석 (저장소 엔진: 제품 kiwiMorph = loadKiwiNode + analyzeLine).
 * 사용: node scripts/morph-lookup.mjs "불이 꺼져간다." "살아생전 그중"
 *       echo "글 여러 줄" | node scripts/morph-lookup.mjs
 * 출력: 문장마다 JSON 한 줄 (morph.py와 같은 모양)
 *   {"engine":"kiwiMorph","text":"...","tokens":[{"form":"꺼지","tag":"VV","start":3,"len":2}, ...]}
 *   tag는 세종 품사 태그. 분석 대상이 아니거나 비면 tokens 는 [].
 * 모델: tmp/kiwi-models (없으면 unavailable, 종료 코드 2).
 * morph.py(kiwipiepy→바른)는 배포판 전용이다. 저장소에서는 쓰지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeLine } from '../src/lib/kiwiMorph/analyze.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { clearKiwiInstance } from '../src/lib/kiwiMorph/runtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let texts = process.argv.slice(2).map((s) => s.trim()).filter(Boolean);
if (!texts.length && !process.stdin.isTTY) {
  texts = fs
    .readFileSync(0, 'utf8')
    .split(/\r?\n/u)
    .map((s) => s.trim())
    .filter(Boolean);
}
if (!texts.length) {
  console.error('사용: node scripts/morph-lookup.mjs "<문장>" [문장 ...]');
  process.exit(1);
}

let kiwi = null;
let reason = 'Kiwi 모델 없음 (tmp/kiwi-models)';
try {
  kiwi = await loadKiwiNode({ rootDir: root, register: true });
} catch (err) {
  reason = String(err?.message ?? err);
}
if (!kiwi?.ready?.()) {
  for (const text of texts) {
    console.log(
      JSON.stringify({ engine: null, status: 'unavailable', text, reason }),
    );
  }
  process.exit(2);
}

for (const text of texts) {
  const result = analyzeLine(text, { kiwi });
  const tokens = (result?.tokens ?? []).map((t) => ({
    form: t.str,
    tag: t.tag,
    start: t.position,
    len: t.length,
  }));
  console.log(JSON.stringify({ engine: 'kiwiMorph', text, tokens }));
}
clearKiwiInstance();
