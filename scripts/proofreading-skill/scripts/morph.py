#!/usr/bin/env python3
"""형태소 분석: Kiwi(설치형)를 먼저 쓰고, 안 되면 바른 API를 쓴다.

쓰기:
    python morph.py "불이 꺼져간다."
    echo "글 여러 줄" | python morph.py

준비:
    Kiwi  : pip install kiwipiepy   (키 필요 없음, 인터넷 없이 동작)
    바른  : 환경 변수 BAREUN_API_KEY (https://bareun.ai 에서 발급). Kiwi가 없거나 실패할 때만 쓴다.
            바른을 쓰면 분석할 문장이 바른 서버로 간다. 출간 전 원고처럼 밖으로 보내면 안 되는 글은
            MORPH_LOCAL_ONLY=1 로 막는다(Kiwi만 쓰고, 안 되면 unavailable).

출력: 문장마다 JSON 한 줄.
    {"engine": "kiwi", "text": "...", "tokens": [{"form": "꺼지", "tag": "VV", "start": 3, "len": 2}, ...]}
    1순위 분석 하나만 낸다. 둘 다 안 되면 {"engine": null, "status": "unavailable", ...}.
    tag는 세종 품사 태그(NNG 일반 명사, NNB 의존 명사, VV 동사, VX 보조 용언, ETM 관형형 어미, JK* 조사 등).
"""
import json
import os
import sys
import urllib.request

BAREUN_URL = os.environ.get("BAREUN_API_URL", "https://api.bareun.ai").rstrip("/")


def analyze_kiwi(texts: list):
    try:
        from kiwipiepy import Kiwi
    except ImportError:
        return None, "kiwipiepy가 설치되지 않음"
    try:
        kiwi = Kiwi()
        out = []
        for text in texts:
            tokens = kiwi.analyze(text, top_n=1)[0][0]
            out.append(
                [{"form": t.form, "tag": t.tag, "start": t.start, "len": t.len} for t in tokens]
            )
        return out, None
    except Exception as err:
        return None, f"Kiwi 실패: {err}"


def parse_bareun(body: dict, count: int) -> list:
    """바른 AnalyzeSyntaxList 응답을 문장별 토큰 목록으로 바꾼다."""
    sentences = body.get("sentences") or []
    out = []
    for i in range(count):
        sentence = sentences[i] if i < len(sentences) else {}
        tokens = []
        for word in sentence.get("tokens") or []:
            for m in word.get("morphemes") or []:
                span = m.get("text") or {}
                form = str(span.get("content") or "")
                if not form:
                    continue
                tokens.append(
                    {
                        "form": form,
                        "tag": str(m.get("tag") or ""),
                        "start": int(span.get("begin_offset") or span.get("beginOffset") or 0),
                        "len": int(span.get("length") or len(form)),
                    }
                )
        out.append(tokens)
    return out


def analyze_bareun(texts: list):
    if os.environ.get("MORPH_LOCAL_ONLY", "").strip() not in ("", "0"):
        return None, "MORPH_LOCAL_ONLY라 바른을 쓰지 않음"
    key = os.environ.get("BAREUN_API_KEY", "").strip()
    if not key:
        return None, "BAREUN_API_KEY 없음"
    payload = json.dumps(
        {
            "sentences": texts,
            "language": "ko-KR",
            "encoding_type": "UTF16",
            "auto_spacing": False,
            "auto_jointing": False,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{BAREUN_URL}/bareun.LanguageService/AnalyzeSyntaxList",
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json", "api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            body = json.loads(res.read().decode("utf-8"))
    except Exception as err:
        return None, f"바른 실패: {str(err).replace(key, '***')}"
    return parse_bareun(body, len(texts)), None


def main(argv: list) -> int:
    texts = [a for a in argv if a.strip()] or [l.strip() for l in sys.stdin if l.strip()]
    if not texts:
        print(__doc__)
        return 1
    reasons = []
    for engine, fn in (("kiwi", analyze_kiwi), ("bareun", analyze_bareun)):
        result, reason = fn(texts)
        if result is not None:
            for text, tokens in zip(texts, result):
                print(json.dumps({"engine": engine, "text": text, "tokens": tokens}, ensure_ascii=False))
            return 0
        reasons.append(reason)
    print(json.dumps({"engine": None, "status": "unavailable", "reasons": reasons}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
