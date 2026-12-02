"""The impact workbook (« Mesures d'impact_Tableau à renseigner.xlsx ») to and from tables.

One sheet per structure. A sheet holds one or more tables, separated by empty lines; a table's first line holds its
title then its column headings. Where the file offers the « Choix » menu (whether a figure is measured already),
the cell is a choice: in an indicator list the menu sits in the second column and lines without it are part titles;
in a table with one line per person hosted, the line of menus under the headings says which columns are measured.
An indicator list may hold one column per month (« Mars 2026 », or « Mars » for the current year): on the site those
figures belong to their month (row["2026-03"]), shown one month at a time, and come back as month columns in Excel.
The same reading gives the starting tables (seed.json) and reads back a file saved from the site.
"""

import re
import unicodedata
from datetime import datetime
from io import BytesIO
from uuid import uuid4
from zoneinfo import ZoneInfo

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

from features.structures import sheet_name

CHOICES = [
    "On le mesure déjà",
    "On ne le fait pas encore mais on pourrait",
    "On ne le fait pas car pas pertinent",
]
HEAD = PatternFill("solid", fgColor="E7DCEE")
PART = PatternFill("solid", fgColor="F6EEF8")
PX_PER_CHAR = 7
MONTH = re.compile(r"\d{4}-\d{2}")
MONTH_NAMES = [
    "Janvier",
    "Février",
    "Mars",
    "Avril",
    "Mai",
    "Juin",
    "Juillet",
    "Août",
    "Septembre",
    "Octobre",
    "Novembre",
    "Décembre",
]
# Widths the site accepts for a column, in pixels (routes.Column).
MIN_WIDTH, MAX_WIDTH = 20, 2000


def text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    value = str(value).strip()
    # Figures typed as text in the file ("50.0") read as figures.
    return value[:-2] if re.fullmatch(r"\d+\.0", value) else value


def _choice_cells(page) -> set[tuple[int, int]]:
    cells = set()
    for rule in page.data_validations.dataValidation:
        if rule.type == "list":
            for area in rule.sqref.ranges:
                for row in range(area.min_row, area.max_row + 1):
                    for column in range(area.min_col, area.max_col + 1):
                        cells.add((row, column))
    return cells


def _blocks(lines: list[tuple]) -> list[list[tuple[int, tuple]]]:
    """Runs of lines that are not empty: one table each."""
    blocks, current = [], []
    for number, line in enumerate(lines, start=1):
        if any(text(v) for v in line):
            current.append((number, line))
        elif current:
            blocks.append(current)
            current = []
    return blocks + ([current] if current else [])


def _plain(label: str) -> str:
    return unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode()


PLAIN_MONTHS = [_plain(name).lower() for name in MONTH_NAMES]


def month_key(label: str, year: int) -> str | None:
    """« Mars 2026 » or « Fevrier » (the given year): the month a heading names, as "2026-03"."""
    found = re.fullmatch(r"([a-z]+)\s*(\d{4})?", _plain(label).lower().strip())
    if not found or found[1] not in PLAIN_MONTHS:
        return None
    return f"{found[2] or year}-{PLAIN_MONTHS.index(found[1]) + 1:02d}"


def month_label(key: str) -> str:
    year, month = key.split("-")
    return f"{MONTH_NAMES[int(month) - 1]} {year}"


def _kind(label: str, choice: bool) -> str:
    if choice:
        return "choice"
    if label.lower().startswith("date"):
        return "date"
    return "text"


def _table(block, choices, widths, sheet_title: str) -> dict:
    (_, head), body = block[0], block[1:]
    size = max(max(i + 1 for i, v in enumerate(line) if text(v)) for _, line in block)
    heading = [text(v) for v in (*head, *[None] * size)[:size]]
    title = heading[0] or sheet_title
    # A line of menus under the headings: which columns of a per-person table are measured.
    per_line = {
        n for n, _ in body if sum((n, c) in choices for c in range(2, size + 1)) > 1
    }
    # A list of indicators offers the menu in its second column, line by line.
    indicator = any((n, 2) in choices for n, _ in body if n not in per_line)
    first = "Indicateur" if indicator else heading[0]
    if title.casefold() == sheet_title.casefold() and not indicator:
        first = "Repère (sans nom)"
    # In an indicator list, month columns hold each month's figures.
    year = datetime.now(ZoneInfo("Europe/Paris")).year
    months = {
        i: key
        for i in range(2, size)
        if indicator and (key := month_key(heading[i], year))
    }
    others = [i for i in range(size) if i not in months]
    keys = {**months, **{i: f"c{n}" for n, i in enumerate(others)}}
    columns = [
        {
            "key": keys[index],
            "label": first if index == 0 else heading[index],
            "kind": "text"
            if index == 0
            else _kind(heading[index], indicator and index == 1),
            "width": min(
                MAX_WIDTH,
                max(MIN_WIDTH, round(widths.get(index, 12) * PX_PER_CHAR)),
            ),
        }
        for index in others
    ]
    rows = []
    for number, line in body:
        values = {keys[i]: text(v) for i, v in enumerate(line[:size]) if text(v)}
        row = {"id": uuid4().hex, **values}
        if number in per_line:
            row["kind"] = "choices"
        elif indicator and (number, 2) not in choices:
            row["kind"] = "part"
        rows.append(row)
    return {"title": title, "columns": columns, "rows": rows, "monthly": indicator}


def read_sheet(page) -> list[dict]:
    """The tables of one sheet."""
    choices = _choice_cells(page)
    letters = {
        letter: dimension.width
        for letter, dimension in page.column_dimensions.items()
        if dimension.width
    }
    widths = {
        index: letters[cell.column_letter]
        for index, cell in enumerate(page[1])
        if cell.column_letter in letters
    }
    lines = list(page.iter_rows(values_only=True))
    tables = [_table(b, choices, widths, page.title) for b in _blocks(lines)]
    for index, table in enumerate(tables):
        table["id"] = f"t{index + 1}"
    return tables


def read_book(content: bytes) -> dict[str, list[dict]]:
    """Every visible sheet's tables, by sheet title."""
    book = load_workbook(BytesIO(content))
    return {
        page.title: read_sheet(page)
        for page in book.worksheets
        if page.sheet_state == "visible"
    }


def written_columns(table: dict) -> list[dict]:
    """The table's columns, with one column per month written, after « Choix », for a monthly table."""
    columns = table["columns"]
    if not table.get("monthly"):
        return columns
    months = sorted({k for row in table["rows"] for k in row if MONTH.fullmatch(k)})
    shown = [
        {"key": m, "label": month_label(m), "kind": "text", "width": 110}
        for m in months
    ]
    return [*columns[:2], *shown, *columns[2:]]


def _write_table(page, table: dict, start: int, menu: DataValidation) -> int:
    columns = written_columns(table)
    page.append([table["title"], *[c["label"] for c in columns[1:]]])
    for cell in page[start]:
        cell.font = Font(bold=True)
        cell.fill = HEAD
        cell.alignment = Alignment(wrap_text=True, vertical="top")
    # An empty line would read back as the end of the table: it is left out.
    rows = [r for r in table["rows"] if any(r.get(c["key"]) for c in columns)]
    for offset, row in enumerate(rows, start=1):
        number = start + offset
        page.append([row.get(c["key"], "") for c in columns])
        kind = row.get("kind")
        for index, column in enumerate(columns):
            cell = page.cell(number, index + 1)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            if kind == "part":
                cell.font = Font(bold=True)
                cell.fill = PART
            elif index and (kind == "choices" or column["kind"] == "choice"):
                menu.add(cell.coordinate)
    return start + len(rows) + 3


def write_book(sheets: list[tuple[str, list[dict]]]) -> bytes:
    """One sheet per structure, its tables one under the other, the « Choix » menus in place."""
    book = Workbook()
    book.remove(book.active)
    for title, tables in sheets:
        page = book.create_sheet(sheet_name(title))
        menu = DataValidation(type="list", formula1='"' + ",".join(CHOICES) + '"')
        page.add_data_validation(menu)
        start = 1
        for table in tables:
            start = _write_table(page, table, start, menu)
            page.append([])
            page.append([])
        laid = [written_columns(t) for t in tables]
        widest = max((len(columns) for columns in laid), default=0)
        for index in range(widest):
            width = max(
                columns[index]["width"] for columns in laid if index < len(columns)
            )
            letter = page.cell(1, index + 1).column_letter
            page.column_dimensions[letter].width = max(width / PX_PER_CHAR, 8)
        page.freeze_panes = "B2"
    output = BytesIO()
    book.save(output)
    return output.getvalue()
