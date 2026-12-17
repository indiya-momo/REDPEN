# 편집배열표 — 구현 계획

날짜: 2026-12-16  
설계: `2026-12-16-editorial-sheet-design.md`  
격자 위치: 목차 · 본문 패널 안

## 단계

1. **`src/toc-body/lib/editorialSheet.js`** (+ 시험)  
   - `buildEditorialSheet(entries, pages, index, tocSourcePages)`  
   - 기존 `buildHashiraChapterRanges` · 도비라(부 시작~첫 장 직전) · 줄 32칸 · `kind`: named|bu|dovira|jang|gap  
   - `listHashiraRanges` / `runHashiraCheck`가 이 ranges를 쓰도록 이관(중복 구간 로직 제거)

2. **`EditorialSheetGrid.jsx`** (+ CSS)  
   - 목차 패널(`TocBodySetupPanel` children 또는 결과 위)에 32열 격자  
   - 연한 색·대시 이름표(부·장은 한 줄 이어진 칸, 부는 once)  
   - 도비라만 PDF 썸네일(기존 `renderPageToCanvas` 소량)  
   - 가로줄 없음. 매 줄 8·16·24 뒤 진한 세로선  
   - 화면 문구·버튼 라벨은 사용자가 주기 전 넣지 않음(격자만)

3. **엑셀 내보내기**  
   - 같은 ranges → xlsx(또는 프로젝트 기존 시트 유틸). 32열·병합·연한 색·쪽번호  
   - 받기 동작만. 새 UI 문구 없이 기존 패턴이 있으면 따름. 없으면 구현 전 한 줄로 받음

4. **검수 연결**  
   - `useTocBodyCheck`: 검수 시 표 생성 → state  
   - `runTocBodyCheck` / `runHashiraCheck`: 기대·검색 범위를 표 ranges로  
   - 면주 설계 §3 「기대 장」= 표 소속

## 검증

- `npx vitest run src/toc-body/lib/editorialSheet.js`에 대응하는 시험 파일  
- 표본 PDF: 구간 리스트가 설계 §7과 같음  
- 패널에 격자 표시, 도비라만 썸네일

## 순서 제약

데이터(1) → 격자(2) → 연결(4). 엑셀(3)은 2와 병행 가능.  
샘플 구간 1권만 맞춘 뒤 전체 연결.
