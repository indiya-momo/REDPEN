# korean-proofreading (배포판)

판: 인디야 {{VERSION}} 규칙 기준 ({{DATE}} 생성)

인디야(indiya.vercel.app)의 맞춤법·띄어쓰기·표기 통일 규칙을, 인디야 없이도 AI 에이전트가 쓸 수 있게 묶은 skill이다.

## 배포판과 인디야 본체의 차이

| | 배포판 (이 폴더) | 인디야 본체 |
|---|---|---|
| 오류 후보 찾기 | AI가 `references/*.md` 규칙을 읽고 원고와 대조 | 프로그램(규칙 엔진·형태소 분석)이 시트 규칙으로 후보를 찾음 |
| 문맥 판단 | AI | 사람(편집자). 엔진은 「틀림」「검토」로 나눠 보여 줌 |
| 재현성 | AI 모델·원고 길이에 따라 달라질 수 있음 | 같은 원고면 같은 결과. 회귀 시험으로 지킴 |
| 규칙 원본 | 인디야 시트에서 생성한 Markdown | 같은 시트 (JSON) |

배포판은 "AI가 Markdown을 읽고 찾는" 방식이다. 이는 설치 없이 어디서나 쓰게 하려는 선택이다. "프로그램이 후보를 찾고 판단은 따로 하는" 구조는 이미 인디야 본체에 있다. 같은 원고를 반복해서 검사하거나 결과를 그대로 재현해야 하는 경우에는 인디야 본체를 쓴다.

## 그 밖에

- `references/`의 `articles.md`, `spelling.md`, `spacing.md`, `review.md`와 `NOTICE.md`, 이 README는 인디야 저장소의 `scripts/build-proofreading-skill.mjs`로 시트에서 만든다. 손으로 고치지 않는다.
- Python 도구 준비: `pip install -r requirements.txt` (모두 선택).
