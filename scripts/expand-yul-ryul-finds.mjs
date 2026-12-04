/**
 * B0 「율·률」 finds 전개 — 표준국어대사전 색인의 틀린 꼴을 같은 행 finds에 합침.
 *
 *   npm run expand-yul-ryul-finds
 *
 * sync-spelling 뒤에 돌린다. 시트 finds는 시드(성장율·취업율·합격율)만 둔다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  YUL_RYUL_SKIP_ARROW_SOURCES,
  applyYulRyulFindsToRow,
  buildYulRyulFindPairs,
  isYulRyulSpellingRow,
} from '../src/lib/yulRyulFindsExpand.js';
import { buildSpellingRulesMeta } from '../src/lib/spellingRulesFingerprint.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const SRC_JSON = path.join(root, 'src/data/spelling-rules.json');
const PUBLIC_JSON = path.join(root, 'public/data/spelling-rules.json');
const META_JSON = path.join(root, 'public/data/spelling-rules-meta.json');
const POS_INDEX = path.join(root, 'public/data/stdict-pos-index.json');
const ARROW_KEYS = path.join(root, 'public/data/stdict-arrow-keys.json');

/**
 * @param {object[]} rows
 */
function writeSpellingMeta(rows) {
  let syncedAt = new Date().toISOString();
  try {
    const prev = JSON.parse(fs.readFileSync(META_JSON, 'utf8'));
    if (typeof prev?.syncedAt === 'string' && prev.syncedAt) syncedAt = prev.syncedAt;
  } catch {
    /* 메타 없음 */
  }
  const meta = buildSpellingRulesMeta(rows, syncedAt);
  fs.writeFileSync(META_JSON, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`[expand-yul-ryul] meta fingerprint ${meta.fingerprint}`);
}

function main() {
  const posIndexData = JSON.parse(fs.readFileSync(POS_INDEX, 'utf8'));
  const arrowJson = JSON.parse(fs.readFileSync(ARROW_KEYS, 'utf8'));
  const arrowKeys = Array.isArray(arrowJson?.keys) ? arrowJson.keys : [];
  const built = buildYulRyulFindPairs(posIndexData, { arrowKeys });
  const arrowFinds = YUL_RYUL_SKIP_ARROW_SOURCES.map((typo) => {
    const pair = built.pairs.find((p) => p.find === typo);
    return pair ? `${pair.find}>${pair.replace}` : `${typo}(없음)`;
  });

  console.log(
    `[expand-yul-ryul] sources=${built.sources.length} pairs=${built.pairs.length}` +
      ` skipArrow=${built.skippedArrow.join('·')}` +
      ` skipException=${built.skippedException.join('·')}` +
      (built.skippedCollision.length
        ? ` skipCollision=${built.skippedCollision.length}`
        : ''),
  );
  console.log(`[expand-yul-ryul] arrow→correct ${arrowFinds.join(', ')}`);

  const rules = JSON.parse(fs.readFileSync(SRC_JSON, 'utf8'));
  if (!Array.isArray(rules)) {
    console.error('[expand-yul-ryul] spelling-rules.json 배열이 아닙니다');
    process.exit(1);
  }

  const rowIndex = rules.findIndex((row) => isYulRyulSpellingRow(row));
  if (rowIndex < 0) {
    console.error('[expand-yul-ryul] displayLabel 「율·률」 행이 없습니다');
    process.exit(1);
  }

  /** @type {Map<string, Set<number>>} */
  const ownersByForm = new Map();
  rules.forEach((r, idx) => {
    const forms = [r?.find, ...(Array.isArray(r?.finds) ? r.finds : [])];
    for (const f of forms) {
      const k = String(f ?? '').trim();
      if (!k) continue;
      if (!ownersByForm.has(k)) ownersByForm.set(k, new Set());
      ownersByForm.get(k).add(idx);
    }
  });
  const ownedByOtherRow = (form) =>
    [...(ownersByForm.get(form) ?? [])].some((o) => o !== rowIndex);

  const kept = built.pairs.filter((p) => !ownedByOtherRow(p.find));
  const dropped = built.pairs.length - kept.length;
  if (dropped) {
    console.log(`[expand-yul-ryul] skip-dup ${dropped} (다른 행 find)`);
  }

  const next = rules.slice();
  next[rowIndex] = applyYulRyulFindsToRow(rules[rowIndex], kept);
  const json = `${JSON.stringify(next, null, 2)}\n`;
  fs.writeFileSync(SRC_JSON, json, 'utf8');
  fs.writeFileSync(PUBLIC_JSON, json, 'utf8');
  writeSpellingMeta(next);
  const finds = next[rowIndex].finds ?? [];
  console.log(
    `[expand-yul-ryul] done — finds=${finds.length} row.find=${next[rowIndex].find}`,
  );
}

main();
