/**
 * 검수 스크립트(scripts/indiya-all-check.mjs) 전용 — 앱은 쓰지 않는다.
 *
 * 검수 스크립트는 사전 파일 4개를 로컬 서버(vite)로 받아 온다. 각 모듈은 받지 못하면
 * 오류 없이 빈 사전으로 넘어가서, 서버가 꺼져 있으면 결과만 조용히 빠진다
 * (예: 사전 자동 검색 0건). 그래서 검수 시작 전에 4개를 모두 받아 보고,
 * 하나라도 못 받으면 어떤 파일인지 적은 오류로 멈춘다.
 */

/** 검수 스크립트가 받아 오는 사전 파일 (public/ 기준 경로) */
export const CHECK_SCRIPT_DICT_FILES = Object.freeze([
  'data/stdict-pos-index.json', // 사전 색인(품사)
  'data/stdict-verb-forms.json', // 동사 활용형
  'data/stdict-link-index.json', // 사전 연결
  'data/stdict-de-headwords.json', // -데 표제어
]);

/**
 * @param {{
 *   urlFor: (dataPath: string) => string,
 *   fetchImpl?: typeof fetch,
 * }} opts
 */
export async function assertCheckScriptDictFilesReachable(opts) {
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  /** @type {string[]} */
  const failed = [];
  for (const dataPath of CHECK_SCRIPT_DICT_FILES) {
    const url = opts.urlFor(dataPath);
    try {
      const res = await fetchFn(url);
      if (!res?.ok) {
        failed.push(`${dataPath} (HTTP ${res?.status ?? '?'})`);
        continue;
      }
      await res.json();
    } catch (e) {
      failed.push(`${dataPath} (${e?.message || String(e)})`);
    }
  }
  if (failed.length) {
    throw new Error(
      `사전 파일을 받지 못해 검수를 멈춥니다. 로컬 서버(npm run dev)가 켜져 있는지 확인하세요.\n- ${failed.join('\n- ')}`,
    );
  }
}
