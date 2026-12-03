# -*- coding: utf-8 -*-
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from pathlib import Path

OUT = Path(r"C:\Users\gikan\Desktop\바른-띄어쓰기-넣을줄.xlsx")

# 한쪽으로 확정되고, 맞춤법 시트에 없으며, 폴더·본조가 안 잡는 것만.
ROWS = [
    ("신경 써", "신경써", "신경 써", "띄움", "명사+용언"),
    ("문제 되다", "문제되다", "문제 되다", "띄움", ""),
    ("의미 있는", "의미있는", "의미 있는", "띄움", "명사+있는"),
    ("해야 할지", "해야 할 지", "해야 할지", "붙임", "어미 -ㄹ지. 의존명사 지와 다름"),
    ("할수록", "할 수록", "할수록", "붙임", "어미 -ㄹ수록. 할 수밖에는 의존명사 수"),
    ("이와 같이", "이와같이", "이와 같이", "띄움", ""),
    ("놀러 가다", "놀러가다", "놀러 가다", "띄움", ""),
    ("밀어 넣다", "밀어넣다", "밀어 넣다", "띄움", ""),
    ("흉내 내다", "흉내내다", "흉내 내다", "띄움", ""),
    ("방과 후", "방과후", "방과 후", "띄움", ""),
    ("홍길동 씨", "홍길동씨", "홍길동 씨", "띄움", "호칭 씨"),
    ("2월 말", "2월말", "2월 말", "띄움", ""),
    ("하루 종일", "하루종일", "하루 종일", "띄움", ""),
    ("그다음 날", "그다음날", "그다음 날", "띄움", ""),
    ("잘 지내", "잘지내", "잘 지내", "띄움", ""),
    ("별수 없다", "별수없다", "별수 없다", "띄움", ""),
    ("할 뻔하다", "할뻔하다", "할 뻔하다", "띄움", ""),
    ("매 순간", "매순간", "매 순간", "띄움", ""),
    ("어느 한쪽", "어느 한 쪽", "어느 한쪽", "붙임", ""),
    ("재제출", "재 제출", "재제출", "붙임", "접두사 재-"),
    ("비상시", "비상 시", "비상시", "붙임", ""),
    ("눈치채다", "눈치 채다", "눈치채다", "붙임", ""),
    ("이날", "이 날", "이날", "붙임", ""),
    ("재미없다", "재미 없다", "재미없다", "붙임", ""),
    ("상처받다", "상처 받다", "상처받다", "붙임", ""),
    ("궁금해하다", "궁금해 하다", "궁금해하다", "붙임", ""),
    ("하나둘씩", "하나 둘씩", "하나둘씩", "붙임", ""),
    ("연월일", "연 월 일", "연월일", "붙임", ""),
    ("오래전", "오래 전", "오래전", "붙임", ""),
    ("수년", "수 년", "수년", "붙임", "십수 년은 띄움(제43항)"),
    ("왼손·오른손", "왼 손 / 오른 손", "왼손·오른손", "붙임", ""),
    ("신임받다", "신임 받다", "신임받다", "붙임", ""),
    ("드나들듯이", "드나들 듯이", "드나들듯이", "붙임", "연결 어미 -듯이. 살펴보았듯이도 같음"),
]

HEADERS = ["표시", "찾을 것", "고칠 것", "방향", "비고"]


def main():
    wb = Workbook()
    ws = wb.active
    ws.title = "더할 것"
    font = Font(name="Arial", size=11)
    font_h = Font(name="Arial", size=11, bold=True, color="FFFFFF")
    font_note = Font(name="Arial", size=10, italic=True, color="475467")
    thin = Border(
        left=Side(style="thin", color="D0D5DD"),
        right=Side(style="thin", color="D0D5DD"),
        top=Side(style="thin", color="D0D5DD"),
        bottom=Side(style="thin", color="D0D5DD"),
    )
    fill_h = PatternFill("solid", fgColor="1F4E79")
    fill_space = PatternFill("solid", fgColor="DBEAFE")
    fill_glue = PatternFill("solid", fgColor="D1FAE5")
    wrap = Alignment(wrap_text=True, vertical="center")

    ws["A1"] = "맞춤법 시트에 더할 만한 줄만. 이미 있는 것·폴더·본조·뜻 갈림·허용 둘 다는 빼 둠. 원문 https://bareun.ai/qa/collections/spacing (2026-12-02)"
    ws["A1"].font = font_note
    ws.merge_cells("A1:E1")
    ws.row_dimensions[1].height = 22

    for col, h in enumerate(HEADERS, 1):
        cell = ws.cell(2, col, h)
        cell.font = font_h
        cell.fill = fill_h
        cell.border = thin

    for i, row in enumerate(ROWS, 1):
        r = i + 2
        for col, val in enumerate(row, 1):
            cell = ws.cell(r, col, val)
            cell.font = font
            cell.alignment = wrap
            cell.border = thin
        ws.cell(r, 4).fill = fill_space if row[3] == "띄움" else fill_glue
        ws.row_dimensions[r].height = 28

    widths = [16, 18, 16, 8, 48]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A3"
    ws.auto_filter.ref = f"A2:E{len(ROWS) + 2}"
    ws.sheet_view.showGridLines = False
    wb.save(OUT)
    print(OUT)
    print(len(ROWS))


if __name__ == "__main__":
    main()
