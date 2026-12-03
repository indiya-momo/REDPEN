/**
 * 표기 통일(붙임/띄움 혼용) 찾기 1차 — 제품 discoverSpacingUnifyCandidatesAsync 그대로.
 * 사용: npx vite-node scripts/unify-lookup.mjs "<검수전.txt 또는 형태소줄붙임.txt>" [--max=N]
 * 입력: `--- p.N ---` 쪽 표지가 있는 TXT (txt:export / _join_txt_linebreak_morph 결과)
 * 출력: 묶음마다 JSON 한 줄
 *   {"key":"...","recommended":"...","total":5,"variants":[{"form":"...","count":3,"pages":[12,40]}],"morphFilterActive":true}
 * 1차 찾기만 한다 (enrich·하이라이트 없음). Kiwi 모델이 없으면 morphFilterActive:false 로 표시하고 계속한다.
 * 쪽 글자는 PDF에서 직접 만든 것이 아니라 TXT에서 읽으므로, 앱 화면과 결과가 조금 다를 수 있다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverSpacingUnifyCandidatesAsync } from '../src/lib/unifyCandidateDiscover.js';
import { loadKiwiNode } from '../src/lib/kiwiMorph/loadNode.js';
import { clearKiwiInstance } from '../src/lib/kiwiMorph/runtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const inPath = args.find((a) => !a.startsWith('--'));
const maxArg = args.find((a) => a.startsWith('--max='));
const maxClusters = maxArg ? Number(maxArg.slice(6)) : Infinity;

if (!inPath || !fs.existsSync(inPath) || !(maxClusters > 0)) {
  console.error('사용: npx vite-node scripts/unify-lookup.mjs "<TXT 경로>" [--max=N]');
  process.exit(1);
}

/** @returns {{ pageNum: number, text: string }[]} */
function parsePages(raw) {
  const text = String(raw ?? '').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const chunks = text.split(/\n\n(?=--- p\.\d+ ---(?:\n|$))/u);
  const pages = [];
  chunks.forEach((chunk, i) => {
    let body = chunk;
    let pageNum = i + 1;
    const m = body.match(/^--- p\.(\d+) ---\n?/u);
    if (m) {
      pageNum = Number(m[1]);
      body = body.slice(m[0].length);
    }
    pages.push({ pageNum, text: body.replace(/\s+$/u, '') });
  });
  return pages;
}

try {
  await loadKiwiNode({ rootDir: root, register: true });
} catch {
  /* 모델 없으면 morphFilterActive:false 로 계속 */
}

const pages = parsePages(fs.readFileSync(inPath, 'utf8'));
const result = await discoverSpacingUnifyCandidatesAsync(pages, {
  includeRaw: true,
  maxClusters,
});
const morphFilterActive = Boolean(result.morphFilterActive);

for (const c of result.clusters) {
  const variants = c.variants.map((form) => ({
    form,
    count: c.counts[form] ?? 0,
    pages: [
      ...new Set((c.occurrencesByVariant[form] ?? []).map((o) => o.pageNum)),
    ].sort((a, b) => a - b),
  }));
  console.log(
    JSON.stringify({
      key: c.key,
      recommended: c.recommendedUnify,
      total: c.totalCount,
      variants,
      morphFilterActive,
    }),
  );
}
clearKiwiInstance();
