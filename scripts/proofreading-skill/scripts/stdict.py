#!/usr/bin/env python3
"""『표준국어대사전』 Open API로 표제어를 찾는다 (표준 라이브러리만 씀).

쓰기:
    python stdict.py 살아생전 그중 꺼져가다

환경 변수:
    STDICT_API_KEY   https://stdict.korean.go.kr/openapi/openApiInfo.do 에서 발급

출력: 단어마다 JSON 한 줄.
    {"query": "그중", "status": "found", "hits": [{"word": "그중", "pos": "명사", "definition": "...", "arrow": false}]}
    status: found | not_found | unavailable(키 없음·연결 실패)
    arrow: 뜻풀이가 「→」로 시작하면 true. 사전이 다른 표제어로 보낸다는 뜻이므로 그 표제어를 확인한다.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

API_URL = "https://stdict.korean.go.kr/api/search.do"


def search_url(key: str, word: str) -> str:
    params = {
        "key": key,
        "q": word,
        "req_type": "json",
        "advanced": "y",
        "method": "exact",
        "type1": "word",
        "num": "10",
        "start": "1",
    }
    return f"{API_URL}?{urllib.parse.urlencode(params)}"


def as_list(value):
    if isinstance(value, list):
        return value
    return [value] if value else []


def parse_hits(data) -> list:
    """API 응답에서 표제어·품사·뜻풀이를 뽑는다. 표제어의 - ^ 는 지운다."""
    if not isinstance(data, dict) or data.get("error") or data.get("error_code"):
        return []
    channel = data.get("channel") if isinstance(data.get("channel"), dict) else data
    hits = []
    for item in as_list(channel.get("item")):
        if not isinstance(item, dict):
            continue
        word = str(item.get("word", "")).replace("-", "").replace("^", "").strip()
        for sense in as_list(item.get("sense")) or [{}]:
            pos = str(item.get("pos") or sense.get("pos") or "").strip()
            definition = str(sense.get("definition", "")).strip()
            hits.append(
                {
                    "word": word,
                    "pos": pos,
                    "definition": definition,
                    "arrow": definition.startswith("→"),
                }
            )
    return hits


def lookup(word: str, key: str) -> dict:
    if not key:
        return {"query": word, "status": "unavailable", "reason": "STDICT_API_KEY 없음"}
    try:
        with urllib.request.urlopen(search_url(key, word), timeout=10) as res:
            body = res.read().decode("utf-8").strip()
    except Exception as err:  # 연결 실패도 판정을 멈추지 않는다
        return {"query": word, "status": "unavailable", "reason": str(err)}
    # 결과가 없으면 API가 빈 문자열을 주는 경우가 있다.
    if not body:
        return {"query": word, "status": "not_found", "hits": []}
    try:
        hits = parse_hits(json.loads(body))
    except json.JSONDecodeError:
        return {"query": word, "status": "unavailable", "reason": "응답이 JSON이 아님"}
    return {"query": word, "status": "found" if hits else "not_found", "hits": hits}


def main(argv: list) -> int:
    words = [w.strip() for w in argv if w.strip()]
    if not words:
        print(__doc__)
        return 1
    key = os.environ.get("STDICT_API_KEY", "").strip()
    for word in words:
        print(json.dumps(lookup(word, key), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
