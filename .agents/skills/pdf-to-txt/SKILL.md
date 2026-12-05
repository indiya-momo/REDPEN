---
name: pdf-to-txt
description: >-
  Convert a PDF manuscript to TXT with 인디야's own engine (txt:export, then
  _join_txt_linebreak_morph). Use whenever a PDF's text must be read,
  extracted, or proofread: 'PDF 읽어줘', 'PDF 텍스트 뽑기', '원고 PDF 교정',
  'PDF 맞춤법·띄어쓰기 검사', PDF→TXT, 검수전, txt:export, 형태소줄붙임.
  Never use pypdf, pdftotext, or other ad-hoc extractors.
---

# PDF → TXT (인디야 엔진)

저장소(`main_renew`) 루트에서 실행한다. 엔진 코드는 이 파일에 옮기지 않는다.

## 절차

1. **검수전 TXT** (조판된 PDF에서 글자를 원고 상태로 뽑는 공정)

   ```
   npm run txt:export -- "<pdf 경로>" "<outDir>"
   ```

   - 결과: `<PDF 이름>_검수전.txt` (쪽 표지 `--- p.N ---`, UTF-8 BOM + CRLF)
   - `outDir`는 반드시 지정한다. 생략하면 `OneDrive\바탕 화면`으로 가므로, 바탕화면은 `C:\Users\gikan\Desktop`으로 쓴다.
   - 같은 파일이 `tmp/`에도 한 부 생긴다.
   - PDF 상한 150MB. 넘으면 파일을 나눈다.

2. **형태소 줄붙임** (조판 때문에 단어 중간에서 끊긴 줄만 이어 붙이는 공정)

   ```
   node scripts/_join_txt_linebreak_morph.mjs "<검수전.txt>" ["<out.txt>"]
   ```

   - 결과: `<이름>_형태소줄붙임.txt` (out 생략 시 입력 옆). 검사·붙여넣기용 최종본이다.
   - Kiwi를 불러오므로 첫 실행이 느릴 수 있다. 끝에 `joins=` 건수와 붙인 자리 표본 15개가 나온다.
   - 형태소 한가운데 끊김에 더해, 조사·어미·접미사 앞 끊김(예: `쉽|게`, `사건들|을`, `이|루었다`)도 스크립트 안에서 잇는다. 이름 줄처럼 조사 글자 뒤에 새 어휘가 오는 자리(`편집|이승민`)는 잇지 않는다.

## 지킬 것

- `pypdf` 등 외부 추출기로 우회하지 않는다 (`.cursor/rules/internal-engine-first.mdc`).
- 큰 PDF는 `pdf=`, `pages=`, `chars=` 로그가 나오는지로 성공을 확인하고, 출력 파일이 비어 있으면(종료 코드 2) 글자 없는 스캔본인지 먼저 본다.
- 엔진을 고쳐야 하면 이 skill이 아니라 해당 스크립트·`src/lib/` 모듈을 고친다.
