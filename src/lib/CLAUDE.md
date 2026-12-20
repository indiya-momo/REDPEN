# src/lib — 규칙 엔진 · PDF 추출

- 맞춤법·띄어쓰기 규칙: `ruleEngine.js`(적용 순서·게이트), `cautionRules.js`(조항 정의). 고치기 전 `.agents/skills/korean-proofreading/rule-map.md` 필독.
- `ruleEngine.js`·`cautionRules.js`는 `.cursor/rules/beta-freeze.mdc` 대상 — 변경 전 그 파일 읽기.
- PDF 추출/읽기순서: `pdfService.js`(렌더·좌표·cmap), `pdfTxtParagraph.js`(문단 재구성), `pdfHeadingExtract.js`(제목 후보). 읽기순서 바꾸면 `npm run bench:reading-order`로 한 쪽만 확인(전체 금지).
- 형태소 분석 엔진은 `kiwiMorph/`·`bareunMorph/` 하위 폴더(각 CLAUDE.md 참고), 여기 루트 파일은 그 결과를 쓰는 쪽.
