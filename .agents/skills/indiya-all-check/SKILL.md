---
name: indiya-all-check
description: >-
  Dump 인디야 모두 검수 ①~⑤ results from a 검수전 TXT into TSV files
  (spelling / bonbojo / unify). Use when the user asks for 인디야 결과,
  1~5번, ①~⑤, 모두 검수, all-check, 본보조·표기통일까지 포함 덤프,
  or comparison with 부산대 after pdf-to-txt. Always run all five steps;
  do not stop at spelling-only.
---

# 인디야 모두 검수 ①~⑤ → TSV

앱 `runAllCheck` 타임라인과 같다 (`src/lib/allCheckEstimate.js`).

| 번호 | 내용 | 산출 |
|------|------|------|
| ① | 맞춤법 규칙 | `spelling.tsv` (`번호`·`분류`) |
| ② | 외래어 표기법 | 같은 파일 |
| ③ | 편집자 검토 필요 | 같은 파일 |
| ④ | 본용언·보조용언 (묶음 **전체 선택**) | `bonbojo.tsv` |
| ⑤ | 표기 통일 (붙임/띄움 혼용 찾기) | `unify.tsv` |

엔진 코드는 이 파일에 옮기지 않는다. 실행은 저장소 루트에서만.

## 입력

- **검수전 TXT** (`--- p.N ---` 쪽 표지). PDF면 먼저 `pdf-to-txt` skill.
- 부산대·외부 검사기용 최종 본문은 `_join_txt_linebreak_morph` 결과지만, **이 스킬의 인디야 덤프는 검수전(쪽 표지 있음)** 을 쓴다.

## 절차 (예외 없음)

1. **표본** — 쪽 3장만:

   ```
   npx vite-node scripts/indiya-all-check.mjs --txt="<검수전.txt>" --outDir=tmp/indiya-check-sample --max-pages=3
   ```

2. 산출 경로·건수를 보여 주고 **전체 허락**을 받는다.

3. **전체 1회** (허락 후만):

   ```
   npx vite-node scripts/indiya-all-check.mjs --txt="<검수전.txt>" --outDir=tmp/indiya-check
   ```

4. 사용자에게 파일마다 **클릭 가능한 `file:///` 링크**와 절대 경로를 준다 (`user-work-form.mdc`).

## 지킬 것

- **①~⑤를 빠짐없이** 돌린다. 맞춤법만 하고 ④·⑤를 빼지 않는다.
- ④는 `setAllAuxiliaryVerbBundles(..., true)`와 같다. 기본 켜진 하다·지다만 돌리지 않는다.
- 편집자 검토의 미등재 복합명사 붙임(`unlistedCompoundNounCaution`)은 **같은 원고에서 줄기 4회 미만이면 내지 않는다**(한두 번만 나온 말은 설계상 범위 밖·누락이 아님). 카드는 「띄움, 붙임」 두 후보·제50항 검토이며, 전용 「붙여 써도 됨」 버튼은 없다.
- 외부 `pypdf` 등으로 원고를 다시 뽑지 않는다.
- 대량 전체는 표본 허락 없이 두세 번 돌리지 않는다 (`user-goal-no-narrow.mdc`).
