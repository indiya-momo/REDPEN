# bareunMorph — 바른 API(Kiwi 폴백)

- Kiwi 서버가 무응답·오류·시간초과일 때만 호출(`serverAnalyze.js`). Kiwi 결과 모양으로 맞추는 쪽은 `mapToKiwiShape.js`.
- 이 경로로 돌았을 때도 Kiwi 경로와 같은 검수 결과가 나와야 함 — 다르면 `mapToKiwiShape.js`부터 의심.
