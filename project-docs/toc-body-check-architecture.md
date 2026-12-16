# 목차 · 본문 일치 확인 — 코드 구조 (다른 AI/리뷰용)

작성 목적: 결과가 이상할 때 **어느 단계에서 끊기는지** 코드 기준으로 추적하기 위한 문서.

---

## 1. 한 줄 요약

1. 사용자가 붙여 넣은 **TXT 목차**를 파싱 → `{ title, tocPage }[]` (쪽수는 **인쇄 쪽**)
2. PDF 파일 쪽마다 **쪽 대장** 도장을 찍는다 → `{ pageNum, printStart, printEnd }` (펼침면이면 `24-25`)
3. 쪽 대장으로 **목차판 제외**·**본문 시작 쪽** 적용 → `searchPages`
4. 항목마다 **찾는 규칙 하나**(`locateTocTitle`)로 최대 1건
5. `classifyTocTitle` → `match` | `missing` | `mismatch`, 목차 쪽이 아닌 곳에서만 찾았으면 `mismatch`(`page-differs`)

## 2. 두 가지 기준 (2026-12-16 단순화)

### 기준 ① 쪽 대장 하나 — 인쇄 쪽 기준
- 모든 쪽 판단(제외, 찾기, 쪽수 다름 표시)은 `printPageIndex.js`의 쪽 대장만 본다.
- 도장은 화면의 인쇄 쪽 표시(`usePrintedPageDisplay().formatPageText` → `"24-25"`)를 그대로 읽는다. 변환 방향은 **파일 쪽 → 인쇄 쪽** 하나뿐.
- 목차판 제외: 장에 실린 인쇄 쪽 중 **하나라도** 제외 목록에 있으면 뺀다(목차 줄이 제목으로 잡히지 않게). 펼침면 23-24처럼 목차판과 본문이 한 장에 걸치면 그 장은 빠진다.

### 기준 ② 찾는 규칙 하나
> 목차에 적힌 쪽이 실린 장을 먼저 펼친다. 거기 없으면 그 쪽에서 가까운 장부터 한 장씩 넘겨 가며 찾는다. 거리가 같으면 뒤쪽을 먼저 본다.

- 목차 쪽이 실린 장이 아닌 곳에서만 찾았으면 → **불일치 예상 · 목차 쪽수와 다름** (`tocMismatchReason: 'page-differs'`, 허용 오차 0쪽).
- 한 장 안에서 어느 줄을 고를지(큰 글씨 제목 줄 > 제목 후보 줄 > 본문)는 `findFirstValidTitleOnPages`가 정한다(변경 없음).
- 한계: 목차 쪽 밖에서는 "가까운 장"이 "제목 줄"보다 우선한다. 가까운 장의 본문 언급이 먼 장의 진짜 제목보다 먼저 잡힐 수 있다(어차피 `page-differs`로 표시됨).

### 기준 ③ 제목 판정 (2026-12-16 추가)
- **제목 줄 떼기** (`titleLine.js`): 줄은 실제로 그 줄에 놓인 글자 조각만으로 만든다. 같은 높이라도 가로로 크게 떨어진 조각(펼침면 반대쪽·옆 단)은 다른 줄. 찾은 제목이 걸친 줄들에 제목 말고 다른 글자가 없으면 「제목 줄」, 있으면 「본문 언급만」. 같은 줄 판단은 작은 글씨 기준(큰 워터마크에 딸려 가지 않게). 공용 `getLineContextAtTextIndex`는 그대로 둔다.
- **기호·로마 숫자 표기** (`titleNotation.js`): 콜론·마침표·쉼표·물음표·느낌표·말줄임·가운뎃점·줄표·물결·등호·따옴표·괄호류와 로마 숫자 Ⅰ/I는 찾을 때 「있어도 없어도 되는 표시」. 판정은 책 한 권 안에서 종류별로 「목차→본문」 표기 방식을 모아 다수는 일치, 소수만 `notation-inconsistent`. 방식이 하나뿐이거나 1위 동률이면 모두 일치. 제목 맨 앞·끝 기호는 목차에도 있을 때만 검색에 넣는다(본문 말줄임 등 끌어오지 않게). 띄어쓰기 차이는 계속 불일치.
- **제목 속 숫자** (`tocBodyCheck.js` 파싱): 쪽 번호는 항목 끝 숫자만. `PART·CHAPTER·제` 바로 뒤 숫자는 제목의 일부. 한 줄 가운데서 항목을 나누는 숫자는 앞이 두 칸 이상 띄어졌을 때만.
- **목차 줄바꿈 자동 잇기** (`parseTocBodyEntries`): 줄 끝 항목에 쪽 번호가 없으면 다음 줄과 잇는다. 다음 줄이 숫자로 시작하면 그 숫자가 앞 항목 쪽 번호. 붙여 쓴 것과 띄어 쓴 것(`titleAlts`)을 모두 찾아 본문과 맞는 쪽을 제목으로 쓴다. 장 제목 줄(PART·CHAPTER·제○장)은 잇지 않는다.
- **제목 줄 우선** (`locateTocTitle`): 1차는 제목 줄로 나온 것만 목차 쪽 → 가까운 장 순으로, 책 전체에 제목 줄이 없을 때만 2차로 본문 언급까지 찾는다.
- **대소문자**: 구분 없이 찾고 「일치」로 판정하되 `tocAdvice: 'case'`로 「통일 권장」 표시.
- **자간 넓힌 제목** (`isLetterSpaced`): PDF에 「퍼 셉 션 의  정 체」처럼 글자마다 빈칸이 든 제목은 빈칸을 무시하고 비교해 일치. 숫자·영문이 섞인 낱말(5단계로)도 글자 사이 빈칸을 허용하고, 제목 끝 기호 앞 한 칸(할 까 ?)도 허용한다.
- **머리말 낱말**: 통째로 못 찾으면 맨 앞 낱말(「대담」 등)을 떼고 다시 찾아, 찾으면 일치 + `tocAdvice: 'prefix'`(수정 권고).
- **쪽 번호 기준 = 지면에 인쇄된 쪽 번호** (`folioIndex.js`): 각 장 맨 위·아래 줄의 숫자(「19」, 「24 • 25」, 펼침면 좌우 숫자)를 읽어 책 전체 규칙(단면 `파일+n`, 펼침면 `2×파일+n`)을 다수결로 정한다. 못 읽으면 「쪽 맞추기」 설정. 설정과 다르면 결과 위에 알림. 책 중간에 쪽 번호가 새로 시작하는 경우는 다수 규칙 하나로만 본다.
- **펼침면 좌우**: 지면 번호로 구한 가운데 금(`splitX`) 기준으로 제목이 놓인 면의 쪽 번호와 비교한다. 한 쪽 오차도 「쪽수 다름」.
- **찾기 단계**: 글자까지 같은 제목 줄 → 제목 줄 → 본문 언급. 줄바꿈 후보 선택은 제목 글자만으로 하고 쪽수는 그 뒤에 따진다.
- **기호 범위**: 글자·숫자·빈칸이 아닌 모든 문자(●, ★ 등 목록에 없는 것도)는 있어도 없어도 되는 표시. 단, 같은 기호가 2개 이상 이어진 덩어리(○○○)는 내용으로 보고 그대로 찾는다. 목록에 없는 기호가 책 안에서 섞이면 「기호」 표기 혼용.
- **눈에 보이는 줄로 찾기** (`buildLineChains`): PDF 글 순서에서 제목 낱말 사이에 본문이 끼어 있으면, 같은 단에서 위아래로 이어지는 본문보다 큰 글씨 줄(1~4줄)을 이어 읽어 찾는다. 기울어진 글자(워터마크)는 줄에서 뺀다. 목차와 조금 다른 큰 글씨 제목은 비슷한 정도로 찾아 불일치 예상.
- **찾기 단계(최종)**: 기호까지 똑같은 제목 줄(글 순서 → 눈에 보이는 줄) → 제목 줄(같은 순서) → 본문 언급. 한 쪽에 제목 줄 후보가 여럿이면 기호까지 같은 것 → 큰 글씨.
- **쪽수는 불일치 예상(글자 다름)에도 따진다.** 둘 다 다르면 「쪽수 다름」을 먼저 표시.
- **면주 「14 • 15」가 조각으로 나뉜 경우**: 나란히 붙은 연속 번호는 한 묶음으로 읽고, 펼침면 가운데 금은 좌우로 멀리 떨어진 번호가 3쪽 이상일 때만 그 가운데, 아니면 글줄 시작 위치의 가운데.
- **글머리 표시**: 목차 항목 5개 이상·30% 이상의 맨 앞에 똑같이 붙은 숫자·기호 낱말(PDF에서 • 가 「2022」로 뽑힌 경우 등)은 글머리 표시로 보고 제목에서 뗀다. 본문 제목 줄 맨 앞에 같은 표시가 붙어 있어도 제목 줄로 본다.
- **「부록 1 | 제목 · 724」**: │ 앞 조각이 「부록 1」「2부」「PART 3」처럼 번호 이름표뿐이면 뒤 제목과 한 항목.
- **표기 혼용 세기 제외**: 목차 뒷부분(날짜 괄호 등)이 본문에 통째로 없는 항목(수정 권고·뒷부분)은 기호 표기 방식 다수결에 넣지 않는다.
- 한계: 공용 PDF 글 추출에서 빠진 제목 글자(같은 쪽에 같은 말이 본문 굵은 글씨로도 있는 경우 등)는 찾을 수 없다.

## 3. 파일 맵 (클린 아키텍처 층)

| 층 | 경로 | 역할 |
|----|------|------|
| 규칙 | `src/toc-body/lib/printPageIndex.js` | 쪽 대장 만들기·실림·거리·제외 판단 |
| 규칙 | `src/toc-body/lib/locateTocTitle.js` | 찾는 규칙 하나 |
| 규칙 | `src/toc-body/lib/titleLine.js` | 제목 줄 떼기·「제목만 있는 줄인가」 |
| 규칙 | `src/toc-body/lib/titleNotation.js` | 기호·로마 숫자 표기 열쇠·책 단위 일관성 |
| 규칙 | `src/toc-body/lib/tocBodyCheck.js` | TXT 파싱·제목 정규식·분류·`runTocBodyCheck` |
| 규칙 | `src/toc-body/lib/pdfHeadingExtract.js` | 글자 크기로 제목 줄 추출(다른 검사도 사용) |
| 연결 | `src/toc-body/hooks/useTocBodyCheck.js` | 검수 버튼 → `runTocBodyCheck(…, filePageToPrintLabel)` |
| 화면 | `src/components/MainScreen.jsx` | `filePageToPrintLabel: pageDisplay.formatPageText` 전달 |
| 화면 | `src/toc-body/components/TocBodyResultsPanel.jsx` | 결과 카드, 「목차 쪽수와 다름」 문구 |
| 시험 | `printPageIndex.test.js`, `tocBodyCheck.test.js` | 단위 테스트 |

## 4. 엔트리: `runTocBodyCheck`

```javascript
runTocBodyCheck(
  pages,                 // pdf.pageTexts
  tocBodyText,
  bodyStartPage,         // 본문 시작 인쇄 쪽(보통 null)
  excludePdfTocPages,    // 목차판 인쇄 쪽 "18-23"
  filePageToPrintLabel,  // 파일 쪽 → "24-25". 없으면 파일 쪽 = 인쇄 쪽
)
```

결과 그룹에 추가된 필드: `tocListedPage`(목차 쪽), `tocFoundPrintLabel`(쪽수 다름일 때 찾은 인쇄 쪽).

## 5. 디버그 시 수집할 정보 (항목 1개당)

```text
- parse 결과: title, tocPage
- 쪽 대장: 찾은 장의 printStart–printEnd
- searchPages에서 빠진 pageNum 목록(목차판·본문 시작)
- locateTocTitle 결과: found pageNum, onListedPage
- classifyTocTitle 결과, tocMismatchReason
```

## 6. 변경 이력

- 2026-06: 최초 구현. 인쇄 쪽 필터 → 파일 쪽 fallback → 짧은 제목(shadowed) 예외의 3단 검색, 파일↔인쇄 변환 함수 2개, "왼쪽 쪽+1" 추정 제외. 실제 15항목 책에서 7 누락.
- 2026-12-16: 쪽 대장 하나 + 찾는 규칙 하나로 단순화. 옛 함수(`findInstancesForEntry`, `findInstancesOnPrintPages`, `findInstancesOnFilePages`, `printPageReachesListedPrint`, `printPageCoversListedPrint`, `isTitleShadowedByLongerTocEntry`, `resolveTocEntrySystemPage`, `resolveTocBodyExcludeSystemPages`, `isSystemPageInTocExcludePrintRange`) 삭제.

---

*이 문서는 코드 리뷰·외부 AI 협업용이며, 배포 `docs/` 와는 별도입니다.*
