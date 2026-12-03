---
name: hwp-reader
description: >-
  Read Korean Hangul documents (.hwp, .hwpx) as Markdown text in the 인디야 repo.
  Use when the user mentions a .hwp/.hwpx file, 한글 파일, 한글 문서, 아래아한글,
  or wants to compare a PDF's extracted text with the original Hangul manuscript.
---

# 한글 문서 읽기

스크립트 원본은 `scripts/proofreading-skill/scripts/hwp_text.py` 하나다. 이 skill은 그것을 실행만 한다. 복사본을 만들지 않는다.

## 쓰기

```
python scripts/proofreading-skill/scripts/hwp_text.py "<파일.hwp>" -o tmp/<이름>.md
```

- 준비: Python 3.10 이상, `pip install pyhwp2md`.
- 결과는 **`tmp/`(git 무시)에만** 쓴다. 원고 본문을 저장소의 다른 곳에 두거나 커밋하지 않는다. REDPEN은 공개 저장소다.
- 긴 원고는 `-o`로 저장한 뒤 나누어 읽는다.

## 알아 둘 것

- 쪽 번호와 줄바꿈 위치가 PDF와 다르다. PDF 추출 결과(`page.text`)와 대조할 때는 쪽이 아니라 문단·앞뒤 글자로 맞춘다.
- 글자 모양·그림은 남지 않는다. 복잡한 표는 흐트러질 수 있다.
- 암호가 걸렸거나 손상된 문서는 읽지 못한다. 그때는 사용자에게 알린다.
