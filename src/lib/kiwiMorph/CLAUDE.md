# kiwiMorph — Kiwi 형태소 분석(1순위 엔진)

- 서버(`serverAnalyzeService.js`)·로컬(`bootLocal.js`/`loadBrowser.js`) 두 경로 모두 있음. 배포(Vercel)에서도 실제 서버 분석을 돌리고, 실패·시간초과(배치 5초·전체 12초)일 때만 `bareunMorph`로 바른다.
- 같은 원고는 Kiwi든 바른이든 결과가 같아야 함(다르면 버그) — `unifyExclude.js`/`noiseFilterGate.js`가 그 정합 지점.
- 끊김·401·빈 토큰 같은 실패 경로는 늘 함께 확인(정상 경로만 보지 않기).
