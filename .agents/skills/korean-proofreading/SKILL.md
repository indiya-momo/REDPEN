---
name: korean-proofreading
description: >-
  Index for Hangul orthography, spacing, sheet rules, spelling unification,
  auxiliary verbs, and morph (Kiwi / Bareun) in 인디야.
  Read rule-map.md before changing spelling/spacing/caution/sheet matching,
  unify, bon-bojo, or morph.
  Use when the user mentions 맞춤법, 띄어쓰기, 조항, 시트 규칙, 편집자 검토,
  표준국어대사전 등재, 표기 통일, 본조, 보조용언, 형태소, Kiwi, 바른,
  spacingFolderBundles, dictAutoSearch, or rule-map.
---

# 한글 맞춤법 · 띄어쓰기 — 색인

규정 전문·시트 행·판정 코드를 이 파일에 옮겨 적지 않는다. 원본은 아래 네 곳이고, 이음은 `rule-map.md` 하나다.

맞춤법·띄어·시트 규칙을 고치기 전에 **`rule-map.md`를 읽는다.**

## 원본 네 종

| 성격 | 원본 | 하지 말 것 |
|------|------|------------|
| 데이터 | `src/data/spelling-rules.json`, `src/data/caution-rules.json`, `src/data/bon-bojo-rules.json`, `src/lib/listedNounJoinExcept.js`, `public/data/stdict-pos-index.json` | 시트 행을 skill에 복제 |
| 조문 | `src/lib/hangulOrthographyArticles.js` (한글 맞춤법만) | 세종 표기법을 제품 근거로 끌어오기 |
| 판정 | `src/lib/spacingFolderBundles.js` (띄어쓰기 묶음 단일 원본)과 표가 가리키는 모듈 | 묶음 목록을 표에 다시 베끼기 |
| 결정 | `project-docs/` 설계 문서 | 베타 freeze를 이 파일에 복제 (`.cursor/rules/beta-freeze.mdc`) |

## 원고를 교정할 때

이 skill은 규칙 **코드**를 고칠 때 보는 색인이다. 원고(PDF 추출 텍스트, 한글 문서 등)를 직접 교정·검토할 때는 배포용 교정 skill의 절차와 등급(틀림·허용·검토)을 따른다. 배포용의 references는 빌드할 때 생기므로 먼저 `tmp/`(git 무시)로 만든다.

```
node scripts/build-proofreading-skill.mjs --out tmp/korean-proofreading
```

그다음 `tmp/korean-proofreading/SKILL.md`를 읽고 따른다.

- 한글 문서: `hwp-reader` skill로 본문을 먼저 뽑는다.
- PDF: `pdf-to-txt` skill의 절차를 따른다 (`txt:export` → `_join_txt_linebreak_morph`). `pypdf` 등 우회 금지 (`.cursor/rules/internal-engine-first.mdc`).
- 형태소: 저장소에서는 `node scripts/morph-lookup.mjs "문장"` (제품 `kiwiMorph`). `morph.py`는 배포판 전용.
- 사전: 등재 여부·품사는 `stdict` skill(`node scripts/stdict-lookup.mjs "단어"`)로 확인한다. 추측 금지.
- 표기 통일 1차 찾기: `npx vite-node scripts/unify-lookup.mjs "<검수전.txt>"` (제품 엔진). 글로 된 절차(`consistency.md`)는 배포판용.
- 인디야 모두 검수 ①~⑤ TSV 덤프: `indiya-all-check` skill (`npx vite-node scripts/indiya-all-check.mjs --txt="<검수전.txt>"`).

## 설계 문서 위치

설계 문서는 **`project-docs/`** 에 둔다. **`docs/`에 두지 않는다.** `docs/`는 GitHub Pages 배포 산출물이라, 배포 커밋이 비우면 설계 문서가 함께 지워진다.

## 이번 `rule-map.md` 범위

띄어쓰기 폴더, 시트 폴더, 표기 통일(검수 모듈), 형태소 진입(Kiwi·바른 두 행), 본조(검수 모듈), 사전 색인(`stdictPosIndex.js`)까지 두었다. 형태소는 파일마다 행을 두지 않는다. 배포용 교정 skill로 이어지는 원본은 `rule-map.md`의 「배포용 교정 skill」 절에 있다.

## 갱신

조항·기능·상태 칸의 분류는 설계 결정이다. 모듈·경로 칸을 코드와 같은 커밋에서 고치는 예외는 **아직 적용하지 않는다** (모모집사 승인 전).

코드와 화면 라벨이 어긋난 곳은 코드를 맞추지 말고 표에 기록한다.
