---
name: stdict
description: >-
  Look up a word in 표준국어대사전 with 인디야's local index (no API key). Use
  whenever a word's 사전 등재 여부, 품사, or 「→」 표제어 is in question: '사전에
  있어?', '표준국어대사전 등재', '품사', '한 단어야?', 표기 통일·띄어쓰기 판정.
  Never answer from memory; look it up.
---

# 표준국어대사전 조회 (로컬)

저장소(`main_renew`) 루트에서 실행한다. 등재 여부·품사는 추정하지 말고 이 명령으로 확인한다.

```
node scripts/stdict-lookup.mjs 살아생전 그중 꺼져가다
```

단어마다 JSON 한 줄이 나온다.

```
{"query":"그중","status":"found","hits":[{"word":"그중","raw":"그-중","pos":"명사"}],"arrow":false}
```

- `status`: `found` | `not_found` | `unavailable`(색인 파일 없음, 종료 코드 2)
- `word`: `-`·`^`·동음이의 번호를 지운 표제어, `raw`: 사전 원표기
- `arrow: true`: 뜻풀이가 모두 「→」인 표제어. 다른 표제어로 보내는 말이므로 그 표제어를 확인한다.

## 읽는 법

- 키는 한글 음절만 남기므로 `그중`과 `그 중`은 같은 항목이다. 히트는 "한 단어로 올랐다(+품사)"까지만 말해 주고, 붙임/띄움은 단정하지 않는다.
- 용언 활용형(`꺼져가다` 등)은 이 명령에 없다. `not_found`여도 사전에 없다고 단정하지 않는다 (`public/data/stdict-verb-forms.json`).
- 뜻풀이는 색인에 없다.

## 더 필요할 때

- 뜻풀이: `STDICT_API_KEY`가 있으면 `python scripts/proofreading-skill/scripts/stdict.py <단어>` (Open API).
- 원표기·뜻풀이 전체: 레포 밖에 내려받은 표준국어대사전 JSON 폴더가 있으면 그것으로 확인한다. 레포에는 넣지 않는다.
