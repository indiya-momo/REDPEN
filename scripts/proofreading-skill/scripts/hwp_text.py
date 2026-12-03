#!/usr/bin/env python3
"""한글 문서(.hwp, .hwpx)에서 본문을 마크다운으로 뽑는다.

쓰기:
    python hwp_text.py 원고.hwp              화면에 출력
    python hwp_text.py 원고.hwpx -o 원고.md  파일로 저장(긴 원고는 이쪽)

준비:
    pip install pyhwp2md   (Python 3.10 이상. HWP 5.0 이상, HWPX 지원)

알아 둘 것:
    - 글자 모양·색·글꼴은 남지 않는다. 쪽 번호도 없으므로 위치는 문단·앞뒤 글자로 적는다.
    - 그림은 뽑지 않는다. 표는 마크다운 표로 나오지만 복잡한 표는 흐트러질 수 있다.
    - 암호가 걸린 문서는 읽지 못한다.
"""
import argparse
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="한글 문서 본문을 마크다운으로 뽑는다.")
    parser.add_argument("input", help=".hwp 또는 .hwpx 파일")
    parser.add_argument("-o", "--output", help="저장할 .md 파일. 없으면 화면에 출력")
    args = parser.parse_args()

    if not Path(args.input).is_file():
        print(f"파일을 찾을 수 없습니다: {args.input}", file=sys.stderr)
        return 1

    try:
        from pyhwp2md import convert
        from pyhwp2md.exceptions import Pyhwp2mdError
    except ImportError:
        print("pyhwp2md가 설치되지 않았습니다. `pip install pyhwp2md` 후 다시 실행하세요.", file=sys.stderr)
        return 2

    try:
        text = convert(args.input, args.output) if args.output else convert(args.input)
    except Pyhwp2mdError as err:
        print(f"한글 문서를 읽지 못했습니다(암호·손상·지원하지 않는 형식일 수 있음): {err}", file=sys.stderr)
        return 1

    if args.output:
        print(f"저장함: {args.output} ({len(text)}자)")
    else:
        sys.stdout.write(text)
    if not text.strip():
        print("본문이 비어 있습니다. 그림으로만 된 문서일 수 있습니다.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
