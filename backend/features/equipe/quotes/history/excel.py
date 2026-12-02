"""The team's « Facturation » workbook (sheets « Factures » and « Devis ») to history entries, and back: the file
downloaded has the same sheets and columns, so it can be imported again (as the funding tracker)."""

import datetime as dt
from io import BytesIO

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill

# The column of the numbers says what a sheet holds; the sheet's name, when the file is written.
NUMBERS = {"N° FA": "facture", "N° DE": "devis"}
SHEETS = {"facture": ("Factures", "N° FA"), "devis": ("Devis", "N° DE")}
CLIENT = [
    "Date",
    "Nom",
    "Adresse",
    "Code postal",
    "Ville",
    "Adresse mail",
    "Nature prestation",
]
SLOTS = 4  # the workbook offers « Prestation 1 » … « Prestation 4 »; more when a document has more lines
YES_NO = {"TRUE": True, "VRAI": True, "FALSE": False, "FAUX": False}


def _text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return " ".join(str(value).split())


def _flag(value: object) -> bool | None:
    """TRUE / FALSE, or « SO » (sans objet): no deposit to pay."""
    if isinstance(value, bool):
        return value
    return YES_NO.get(_text(value).upper())


def _number(value: object) -> float:
    try:
        return float(value or 0)  # type: ignore[arg-type]
    except TypeError, ValueError:
        return 0.0


def _lines(row: dict) -> list[dict]:
    lines, n = [], 1
    while f"Prestation {n}" in row:
        designation = _text(row.get(f"Prestation {n}"))
        quantity = _number(row.get(f"Qté {n}"))
        if designation and quantity > 0:
            price = _number(row.get(f"Prix unit. {n}"))
            lines.append(
                {"designation": designation, "quantity": quantity, "unit_price": price}
            )
        n += 1
    return lines


def _entry(row: dict, column: str) -> dict | None:
    """A line with a number and a date; a number kept ready (no date) is not a document yet."""
    number = _text(row.get(column))
    when = row.get("Date")
    if not number or not isinstance(when, dt.datetime | dt.date):
        return None
    return {
        "number": number,
        "date": (when.date() if isinstance(when, dt.datetime) else when).isoformat(),
        "name": _text(row.get("Nom")),
        "address": str(row.get("Adresse") or "").strip(),
        "postal_code": _text(row.get("Code postal")),
        "city": _text(row.get("Ville")),
        "email": _text(row.get("Adresse mail")),
        "nature": _text(row.get("Nature prestation")),
        "lines": _lines(row),
        "deposit": _number(row.get("Acompte versé")),
        "quote": _text(row.get("Devis associé")),
        "sent": bool(_flag(row.get("Envoi"))),
        "deposit_paid": _flag(row.get("Paiement acompte")),
        "paid": bool(_flag(row.get("Paiement solde"))),
    }


def read_documents(content: bytes) -> dict[str, list[dict]]:
    """The invoices and the quotes of the workbook, by kind (« facture », « devis »)."""
    book = load_workbook(BytesIO(content), data_only=True, read_only=True)
    found: dict[str, list[dict]] = {kind: [] for kind in NUMBERS.values()}
    for page in book.worksheets:
        lines = page.iter_rows(values_only=True)
        heading = [_text(v) for v in next(lines, ())]
        column = next((c for c in NUMBERS if c in heading), None)
        if column and not found[NUMBERS[column]]:
            rows = (dict(zip(heading, line, strict=False)) for line in lines)
            found[NUMBERS[column]] = [e for row in rows if (e := _entry(row, column))]
    return found


def total(entry: dict) -> float:
    return round(
        sum(line["quantity"] * line["unit_price"] for line in entry["lines"]), 2
    )


def _heading(kind: str, slots: int) -> list[str]:
    lines = [
        f"{name} {n}"
        for n in range(1, slots + 1)
        for name in ("Prestation", "Qté", "Prix unit.", "Total")
    ]
    money = ["Acompte versé", "Total HT à payer"] if kind == "facture" else []
    follow = (
        ["Envoi", "Paiement acompte", "Paiement solde", "Devis associé"]
        if kind == "facture"
        else ["Envoi"]
    )
    return [SHEETS[kind][1], *CLIENT, *lines, "Total HT", *money, *follow]


def _row(kind: str, entry: dict, slots: int) -> list:
    amount = total(entry)
    lines = [
        value
        for line in entry["lines"]
        for value in (
            line["designation"],
            line["quantity"],
            line["unit_price"],
            round(line["quantity"] * line["unit_price"], 2),
        )
    ]
    lines += [None] * (slots * 4 - len(lines))
    client = [
        entry["name"],
        entry["address"],
        entry["postal_code"],
        entry["city"],
        entry.get("email", ""),
        entry["nature"],
    ]
    row = [
        entry["number"],
        dt.date.fromisoformat(entry["date"]),
        *client,
        *lines,
        amount,
    ]
    if kind == "devis":
        return [*row, bool(entry.get("sent"))]
    paid_deposit = "SO" if entry.get("deposit_paid") is None else entry["deposit_paid"]
    due = round(amount - entry.get("deposit", 0), 2)
    follow = [
        bool(entry.get("sent")),
        paid_deposit,
        bool(entry.get("paid")),
        entry.get("quote", ""),
    ]
    return [*row, entry.get("deposit", 0), due, *follow]


def _sheet(book: Workbook, kind: str, entries: list[dict]) -> None:
    page = book.create_sheet(SHEETS[kind][0])
    slots = max([SLOTS, *(len(e["lines"]) for e in entries)])
    page.append(_heading(kind, slots))
    for cell in page[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="6B2C7E")
    for entry in entries:
        page.append(_row(kind, entry, slots))
        page.cell(page.max_row, 2).number_format = "DD/MM/YYYY"
    for letter, width in (("A", 14), ("B", 12), ("C", 30), ("D", 30), ("I", 36)):
        page.column_dimensions[letter].width = width
    page.freeze_panes = "B2"


def write_documents(documents: dict[str, list[dict]]) -> bytes:
    """The workbook as the team's « Facturation »: a sheet « Factures », a sheet « Devis »."""
    book = Workbook()
    book.remove(book.active)
    for kind in SHEETS:
        _sheet(book, kind, documents.get(kind, []))
    output = BytesIO()
    book.save(output)
    return output.getvalue()
