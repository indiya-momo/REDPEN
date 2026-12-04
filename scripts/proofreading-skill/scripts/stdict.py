#!/usr/bin/env python3
"""『표준국어대사전』 Open API로 표제어를 찾는다 (표준 라이브러리만 씀).

쓰기:
    python stdict.py 살아생전 그중 꺼져가다

환경 변수:
    STDICT_API_KEY   https://stdict.korean.go.kr/openapi/openApiInfo.do 에서 발급

출력: 단어마다 JSON 한 줄.
    {"query": "그중", "status": "found", "hits": [{"word": "그중", "pos": "명사", "definition": "...", "arrow": false}]}
    status: found | not_found | unavailable(키 없음·연결 실패·API 오류 JSON·빈 본문 키 실패)
    arrow: 뜻풀이가 「→」로 시작하면 true. 사전이 다른 표제어로 보낸다는 뜻이므로 그 표제어를 확인한다.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

API_URL = "https://stdict.korean.go.kr/api/search.do"
# 빈 본문이 키 오류인지 결과 없음인지 가를 때 쓰는 표제어(프로세스당 1회).
_KEY_PROBE_WORD = "사과"
# key 문자열 → 키가 살아 있는지(True/False). 프로세스당 1회만 확인.
_key_alive_by_key = {}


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


def _fetch_body(key: str, word: str) -> str:
    with urllib.request.urlopen(search_url(key, word), timeout=10) as res:
        return res.read().decode("utf-8").strip()


def _body_shows_api_error(body: str) -> str | None:
    """오류 JSON이면 reason용 코드/메시지, 아니면 None."""
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict) or not (data.get("error") or data.get("error_code")):
        return None
    return str(data.get("error_code") or data.get("error") or data.get("message") or "")


def _key_is_alive(key: str) -> bool:
    """빈 본문일 때 키가 살아 있는지. 프로세스당 키마다 「사과」로 1회만 묻는다."""
    cached = _key_alive_by_key.get(key)
    if cached is not None:
        return cached
    try:
        body = _fetch_body(key, _KEY_PROBE_WORD)
    except Exception:
        _key_alive_by_key[key] = False
        return False
    if not body or _body_shows_api_error(body) is not None:
        _key_alive_by_key[key] = False
        return False
    _key_alive_by_key[key] = True
    return True


def _empty_body_result(word: str, key: str) -> dict:
    """빈 본문: 키 확인 후 unavailable 또는 not_found."""
    # 지금 조회가 확인용 표제어면 추가 요청 없이 키 실패로 본다.
    if word == _KEY_PROBE_WORD:
        _key_alive_by_key[key] = False
        return {
            "query": word,
            "status": "unavailable",
            "reason": "STDICT_API_KEY 확인 필요",
        }
    if not _key_is_alive(key):
        return {
            "query": word,
            "status": "unavailable",
            "reason": "STDICT_API_KEY 확인 필요",
        }
    return {"query": word, "status": "not_found", "hits": []}


def lookup(word: str, key: str) -> dict:
    if not key:
        return {"query": word, "status": "unavailable", "reason": "STDICT_API_KEY 없음"}
    try:
        body = _fetch_body(key, word)
    except Exception as err:  # 연결 실패도 판정을 멈추지 않는다
        return {"query": word, "status": "unavailable", "reason": str(err).replace(key, "***")}
    # 결과가 없으면 API가 빈 문자열을 주는 경우가 있다(키 오류와 구분 필요).
    if not body:
        return _empty_body_result(word, key)
    err_code = _body_shows_api_error(body)
    if err_code is not None:
        return {
            "query": word,
            "status": "unavailable",
            "reason": f"API 오류: {err_code}",
        }
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return {"query": word, "status": "unavailable", "reason": "응답이 JSON이 아님"}
    # 정상 JSON이 오면 키가 살아 있다고 기억한다.
    _key_alive_by_key[key] = True
    hits = parse_hits(data)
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
