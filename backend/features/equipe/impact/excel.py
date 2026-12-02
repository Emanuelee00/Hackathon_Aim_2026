"""The impact tables to and from Excel: one sheet per table, its headings on the first line, so a file saved from the site
reads back the same. The preparatory file itself also reads: its "Indicateur | Chiffre" sheet becomes one row.
"""

from datetime import date, datetime
from io import BytesIO
from uuid import uuid4

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill

from .sheets import SHEETS

HEAD = PatternFill("solid", fgColor="E7DCEE")
STRUCTURE = "Structure"


def _plain(label: object) -> str:
    return str(label or "").strip().casefold().replace("’", "'")


def _text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime | date):
        return value.isoformat()[:10]
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _indicator_figures(page, sheet: dict) -> list[dict]:
    """The preparatory file: one indicator per line, its figure next to it."""
    keys = {_plain(c["label"]): c["key"] for c in sheet["columns"]}
    # Read-only sheets cut a line at its last filled cell: an indicator without a figure has one value.
    lines = ((*line, None)[:2] for line in page.iter_rows(min_row=2, values_only=True))
    row = {
        keys[_plain(label)]: _text(figure)
        for label, figure in lines
        if _plain(label) in keys and _text(figure)
    }
    return [{"id": uuid4().hex, **row}] if row else []


def _rows(page, sheet: dict) -> list[dict]:
    columns = sheet["columns"]
    keys = {_plain(c["label"]): c["key"] for c in columns}
    headings = next(page.iter_rows(max_row=1, values_only=True), ())
    # Read-only sheets also cut the heading line: an empty last heading is simply missing.
    headings = (*headings, *[None] * (len(columns) - len(headings)))
    if [_plain(h) for h in headings[:2]] == ["indicateur", "chiffre"]:
        return _indicator_figures(page, sheet)
    if not any(_plain(h) in keys for h in headings):
        return []
    # A heading left empty takes the column of the same place (the file's last "Menu listes" column has none).
    found = {}
    for index, heading in enumerate(headings):
        key = keys.get(_plain(heading))
        if not key and not _plain(heading) and index < len(columns):
            key = columns[index]["key"]
        if key:
            found[index] = key
    rows = []
    for values in page.iter_rows(min_row=2, values_only=True):
        row = {key: _text(values[i]) for i, key in found.items() if i < len(values)}
        row = {key: value for key, value in row.items() if value}
        if row:
            rows.append({"id": uuid4().hex, **row})
    return rows


def read_tables(content: bytes) -> dict[str, list[dict]]:
    """The tables found in the file, by sheet id; a sheet the file lacks is left out."""
    book = load_workbook(BytesIO(content), data_only=True, read_only=True)
    pages = {_plain(name): book[name] for name in book.sheetnames}
    return {
        sheet["id"]: _rows(pages[_plain(sheet["title"])], sheet)
        for sheet in SHEETS
        if _plain(sheet["title"]) in pages
    }


def _cell(value: str, kind: str) -> object:
    if kind == "date":
        try:
            return date.fromisoformat(value)
        except ValueError:
            return value
    if kind == "number":
        try:
            number = float(value.replace(",", ".").replace(" ", ""))
            return int(number) if number.is_integer() else number
        except ValueError:
            return value
    return value


def write_tables(blocks: list[tuple[str | None, dict[str, list[dict]]]]) -> bytes:
    """One sheet per table. With several structures, a first column says whose line it is."""
    book = Workbook()
    book.remove(book.active)
    several = len(blocks) > 1 or blocks[0][0] is not None
    for sheet in SHEETS:
        page = book.create_sheet(sheet["title"])
        columns = sheet["columns"]
        page.append(([STRUCTURE] if several else []) + [c["label"] for c in columns])
        for name, tables in blocks:
            for row in tables.get(sheet["id"], []):
                cells = [_cell(str(row.get(c["key"], "")), c["kind"]) for c in columns]
                page.append(([name] if several else []) + cells)
        for cell in page[1]:
            cell.font = Font(bold=True)
            cell.fill = HEAD
        widths = ([180] if several else []) + [c["width"] for c in columns]
        for index, width in enumerate(widths):
            letter = page.cell(1, index + 1).column_letter
            page.column_dimensions[letter].width = width / 7
            for cell in page[letter][1:]:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
                if isinstance(cell.value, date):
                    cell.number_format = "DD/MM/YYYY"
        page.freeze_panes = "B2"
    output = BytesIO()
    book.save(output)
    return output.getvalue()
