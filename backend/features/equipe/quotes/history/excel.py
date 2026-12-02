"""The « Factures » and « Devis » sheets of the team's « Facturation » workbook to history entries, and back to Excel."""

import datetime as dt
from io import BytesIO

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill

LINES = 4  # « Prestation 1 » … « Prestation 4 »
# The column of the numbers says what a sheet holds.
NUMBERS = {"N° FA": "facture", "N° DE": "devis"}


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
    text = _text(value).upper()
    return {"TRUE": True, "VRAI": True, "FALSE": False, "FAUX": False}.get(text)


def _number(value: object) -> float:
    try:
        return float(value or 0)  # type: ignore[arg-type]
    except TypeError, ValueError:
        return 0.0


def _entry(row: dict, column: str) -> dict | None:
    number = _text(row.get(column))
    when = row.get("Date")
    if not number or not isinstance(when, dt.datetime | dt.date):
        return None
    lines = []
    for n in range(1, LINES + 1):
        designation = _text(row.get(f"Prestation {n}"))
        quantity = _number(row.get(f"Qté {n}"))
        if designation and quantity > 0:
            price = _number(row.get(f"Prix unit. {n}"))
            lines.append(
                {"designation": designation, "quantity": quantity, "unit_price": price}
            )
    if not lines:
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
        "lines": lines,
        "deposit": _number(row.get("Acompte versé")),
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


# The columns of the file for the accountant, with their widths.
COLUMNS = [
    ("N°", 14),
    ("Date", 12),
    ("Client", 32),
    ("Nature prestation", 48),
    ("Total HT", 12),
    ("Acompte versé", 14),
    ("Reste à payer", 14),
    ("Envoyée", 10),
    ("Payée", 10),
]


def _line(entry: dict) -> list:
    amount = total(entry)
    left = 0 if entry["paid"] else round(amount - entry["deposit"], 2)
    yes = {True: "oui", False: "non"}
    return [
        entry["number"],
        dt.date.fromisoformat(entry["date"]),
        entry["name"],
        entry["nature"],
        amount,
        entry["deposit"],
        left,
        yes[entry["sent"]],
        yes[entry["paid"]],
    ]


# A quote has no payment: its file stops at the total.
SHOWN = {"facture": len(COLUMNS), "devis": 5}


def write_documents(entries: list[dict], kind: str) -> bytes:
    """One line per invoice (as « Tableau FA », with what is still to collect) or per quote."""
    columns = COLUMNS[: SHOWN[kind]]
    book = Workbook()
    page = book.active
    page.title = "Factures" if kind == "facture" else "Devis"
    page.append([name for name, _ in columns])
    for cell, (_, width) in zip(page[1], columns, strict=True):
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="6B2C7E")
        page.column_dimensions[cell.column_letter].width = width
    for entry in entries:
        page.append(_line(entry)[: SHOWN[kind]])
        page.cell(page.max_row, 2).number_format = "DD/MM/YYYY"
    page.freeze_panes = "A2"
    output = BytesIO()
    book.save(output)
    return output.getvalue()
