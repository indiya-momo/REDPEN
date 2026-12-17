# 면주(하시라) — 구현 계획

날짜: 2026-12-16  
설계: `2026-12-16-hashira-running-header-design.md`

## 단계

1. `src/toc-body/lib/hashiraCheck.js` — 기대 장, 가장자리 읽기, 판정, 묶기. 시험 `hashiraCheck.test.js`.
2. `runTocBodyCheck`는 그대로. 훅에서 `runHashiraCheck(...)` 결과를 이어 붙인다.
3. `buildTocBodyResultSections`에 **면주(하시라)** 칸. 목차 항목·전체 발견 수에서 제외.
4. 결과 카드: **없음**만 힌트. 장·글자 문제는 면주·기대 문자열과 쪽 알약만(문구는 아직 없음).

## 검증

`npx vitest run src/toc-body/lib/hashiraCheck.test.js`
