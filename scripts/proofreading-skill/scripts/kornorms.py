#!/usr/bin/env python3
"""국립국어원 「한국어 어문 규범」 외래어 용례를 Open API로 찾는다 (표준 라이브러리만 씀).

쓰기:
    python kornorms.py 스타트업 bitcoin
    python kornorms.py 스타트업=startup

환경 변수:
    KORNORMS_SERVICE_KEY   https://korean.go.kr/kornorms/main/openAPI.do 에서 발급

출력: 단어마다 JSON 한 줄.
    {"query": "스타트업", "status": "found", "hits": [{"h": "...", "src": "...", "c": "...", "m": "...", "a": [], "o": []}]}
    status: found | not_found | unavailable(키 없음·연결 실패)
    한글=원어 형태면 용례와 맞춰 verdict(맞음|틀림|검토)와 suggestion도 낸다.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

API_URL = "https://korean.go.kr/kornorms/exampleReqList.do"
LANG_FOREIGN = "0003"


def service_key() -> str:
    return os.environ.get("KORNORMS_SERVICE_KEY", "").strip()


def compact(s: str) -> str:
    return re.sub(r"\s+", "", s or "")


def parse_relate(raw: str | None) -> list[str]:
    text = (raw or "").strip()
    if not text or text == "-":
        return []
    out = []
    for part in re.split(r"[,，]", text):
        part = re.sub(r"\(X\)", "", part, flags=re.I)
        part = re.sub(r"[（(][^)）]*[)）]", "", part).strip()
        if part:
            out.append(part)
    return out


def tag_text(el: ET.Element | None, name: str) -> str:
    if el is None:
        return ""
    child = el.find(name)
    if child is None or child.text is None:
        return ""
    return child.text.strip()


def map_item(el: ET.Element) -> dict:
    h = tag_text(el, "korean_mark")
    entry = {"h": h}
    src = tag_text(el, "srclang_mark")
    c = tag_text(el, "foreign_gubun")
    m = tag_text(el, "mean")
    guk = tag_text(el, "guk_nm")
    lang = tag_text(el, "lang_nm")
    a = parse_relate(tag_text(el, "relate_mark_e"))
    o = parse_relate(tag_text(el, "relate_mark_o"))
    if src:
        entry["src"] = src
    if c:
        entry["c"] = c
    if m:
        entry["m"] = m
    if guk:
        entry["guk"] = guk
    if lang:
        entry["lang"] = lang
    if a:
        entry["a"] = a
    if o:
        entry["o"] = o
    return entry


def parse_xml(body: str) -> tuple[str, str, list]:
    text = body or ""
    if '"StatsVO"' in text or text.lstrip().startswith("{"):
        raise ValueError("응답이 XML이 아님(StatsVO/JSON)")
    root = ET.fromstring(text)
    result_code = ""
    result_msg = ""
    items = []
    for el in root.iter():
        tag = el.tag.split("}")[-1] if "}" in el.tag else el.tag
        if tag == "resultCode" and el.text:
            result_code = el.text.strip()
        elif tag == "resultMsg" and el.text:
            result_msg = el.text.strip()
        elif tag == "items":
            item = map_item(el)
            if item.get("h"):
                items.append(item)
    return result_code, result_msg, items


def request(keyword: str, condition: str, equals: str, key: str, num: int = 20) -> list:
    params = {
        "pageNo": "1",
        "numOfRows": str(num),
        "langType": LANG_FOREIGN,
        "resultType": "xml",
        "searchCondition": condition,
        "searchEquals": equals,
        "searchKeyword": keyword,
        "serviceKey": key,
    }
    url = f"{API_URL}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(
        url,
        headers={"Accept": "application/xml, text/xml, */*", "User-Agent": "korean-proofreading/1"},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=15) as res:
        body = res.read().decode("utf-8", errors="replace")
    code, msg, items = parse_xml(body)
    if code and code not in ("0", "00"):
        raise RuntimeError(f"KORNORMS_{code}:{msg or code}")
    return items


def forms_of(item: dict) -> list[str]:
    return [item.get("h", "")] + list(item.get("a") or []) + list(item.get("o") or [])


def hangul_matches(item: dict, hangul: str) -> bool:
    q_key = compact(hangul)
    return any(compact(f) == q_key for f in forms_of(item) if f)


def search_hangul(word: str, key: str) -> list:
    # 완전일치 우선, 없으면 포함 검색 뒤 공백 무시로 같은 표기만 남긴다.
    q = word.strip()
    for equals in ("equal", "like"):
        items = request(q, "korean_mark", equals, key)
        matched = [i for i in items if hangul_matches(i, q)]
        if matched:
            return matched
    return []


def search_source(src: str, key: str) -> list:
    q = src.strip()
    q_key = compact(q).lower()
    for equals in ("equal", "like"):
        items = request(q, "srclang_mark", equals, key)
        exact = [
            i
            for i in items
            if compact(str(i.get("src") or "")).lower() == q_key
        ]
        if exact:
            return exact
    return []


def judge(hangul: str, hits: list) -> dict:
    if not hits:
        return {}
    generals = [h for h in hits if h.get("c") not in ("인명", "지명")]
    pool = generals or hits
    proper_only = not generals and bool(hits)

    standard = []
    typo_of = []
    for h in pool:
        head = h.get("h") or ""
        if compact(head) == compact(hangul):
            standard.append(head)
        for a in h.get("a") or []:
            if compact(a) == compact(hangul):
                standard.append(head or a)
        for o in h.get("o") or []:
            if compact(o) == compact(hangul):
                typo_of.append(head)
    if standard:
        return {"verdict": "맞음", "suggestion": None}
    if typo_of:
        return {"verdict": "틀림", "suggestion": typo_of[0]}

    official = []
    for h in pool:
        if h.get("h"):
            official.append(h.get("h"))
        for a in h.get("a") or []:
            official.append(a)
    official = list(dict.fromkeys([o for o in official if o]))
    if proper_only:
        return {
            "verdict": "검토",
            "suggestion": official[0] if official else None,
            "note": "용례가 인명·지명뿐이라 같은 대상인지 모름",
        }
    return {"verdict": "틀림", "suggestion": official[0] if official else None}


def lookup(arg: str, key: str) -> dict:
    if not key:
        return {"query": arg, "status": "unavailable", "reason": "KORNORMS_SERVICE_KEY 없음"}
    hangul = ""
    src = ""
    eq = arg.find("=")
    if eq > 0:
        hangul = arg[:eq].strip()
        src = arg[eq + 1 :].strip()
    elif re.search(r"[가-힣]", arg):
        hangul = arg.strip()
    else:
        src = arg.strip()

    query = hangul or src
    try:
        hits = []
        if hangul:
            hits = search_hangul(hangul, key)
            if hits and src:
                # 한글이 같아도 원어가 다른 용례(동음이의)는 빼고, 남는 것이 없으면 원어로 다시 찾는다.
                src_key = compact(src).lower()
                hits = [i for i in hits if compact(str(i.get("src") or "")).lower() == src_key]
        if not hits and src:
            hits = search_source(src, key)
            if hangul and hits:
                matched = [i for i in hits if hangul_matches(i, hangul)]
                if matched:
                    hits = matched
                else:
                    # 원어는 같고 한글만 다른 일반 용어는 틀림 후보로 둔다.
                    # 원어가 다른 복합어(general mortgage 등)는 빼다.
                    src_key = compact(src).lower()
                    hits = [
                        i
                        for i in hits
                        if compact(str(i.get("src") or "")).lower() == src_key
                        and i.get("c") not in ("인명", "지명")
                    ]
    except Exception as err:
        reason = str(err)
        if key and key in reason:
            reason = reason.replace(key, "***")
        return {"query": query, "status": "unavailable", "reason": reason}

    out = {
        "query": query,
        "status": "found" if hits else "not_found",
        "hits": hits,
    }
    if hangul:
        out["hangul"] = hangul
    if src:
        out["source"] = src
    if hangul and hits:
        out.update(judge(hangul, hits))
    return out


def main(argv: list) -> int:
    args = [a.strip() for a in argv if a.strip()]
    if not args:
        print(__doc__)
        return 1
    key = service_key()
    for arg in args:
        print(json.dumps(lookup(arg, key), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
