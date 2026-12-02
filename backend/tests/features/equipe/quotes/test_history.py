import datetime as dt
from io import BytesIO

from features.equipe.quotes import history
from features.equipe.quotes import invoicing as modeles
from features.equipe.quotes.history.excel import read_invoices, total
from openpyxl import Workbook, load_workbook

HEADING = [
    "N° FA",
    "Date",
    "Nom",
    "Adresse",
    "Code postal",
    "Ville",
    "Adresse mail",
    "Nature prestation",
]
for n in range(1, 5):
    HEADING += [f"Prestation {n}", f"Qté {n}", f"Prix unit. {n}", f"Total {n}"]
HEADING += [
    "Total HT",
    "Acompte versé",
    "Total HT à payer",
    "Edit",
    "Envoi",
    "Paiement acompte",
    "Paiement solde",
]


def workbook() -> bytes:
    """Made like the team's « Facturation » file, with invented clients."""
    book = Workbook()
    book.active.title = "Devis"
    page = book.create_sheet("Factures")
    page.append(HEADING)

    def row(number, day, lines, paid, name="Atelier Soleil"):
        cells = [
            number,
            dt.date(2026, 3, day),
            name,
            "1 rue Exemple",
            13001.0,
            "Marseille",
            "a@exemple.org",
            "Séminaire",
        ]
        for designation, quantity, price in [
            *lines,
            *[(None, None, None)] * (4 - len(lines)),
        ]:
            cells += [designation, quantity, price, (quantity or 0) * (price or 0)]
        cells += [None, 0.0, None, False, True, "SO", paid]
        page.append(cells)

    row(
        "FA-2026-001",
        4,
        [("Location de salle", 1.0, 550.0), ("Déjeuner", 15.0, 15.0)],
        True,
    )
    row("FA-2026-002", 9, [("Location de la chapelle", 4.0, 35.0)], False)
    row("AV-2026-01", 10, [("Location de salle", 1.0, 550.0)], True)
    page.append([None] * 20)
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def team(client_as):
    client = client_as("equipe")
    client.app.include_router(history.router)
    client.app.include_router(modeles.router)
    return client


def test_the_invoices_sheet_is_read_line_by_line():
    first, second, credit = read_invoices(workbook())
    assert first["number"] == "FA-2026-001" and first["date"] == "2026-03-04"
    assert first["postal_code"] == "13001" and total(first) == 775
    assert (first["sent"], first["paid"], first["deposit_paid"]) == (True, True, None)
    assert not second["paid"] and credit["number"] == "AV-2026-01"


def test_the_history_is_imported_once_and_the_numbers_follow(client_as):
    client = team(client_as)
    sent = client.post(
        "/api/factures/import", files={"file": ("f.xlsx", workbook())}
    ).json()
    assert sent == {"added": 3, "known": 0, "refused": []}
    again = client.post(
        "/api/factures/import", files={"file": ("f.xlsx", workbook())}
    ).json()
    assert again["added"] == 0 and again["known"] == 3
    assert [e["number"] for e in client.get("/api/factures").json()] == [
        "FA-2026-001",
        "FA-2026-002",
        "AV-2026-01",
    ]
    # The next invoice comes after the last one imported.
    numbers = modeles.last_numbers()
    assert numbers["facture-2026"] == 2 and numbers["avoir-2026"] == 1
    refused = client.post("/api/factures/import", files={"file": ("x.xlsx", b"rien")})
    assert refused.status_code == 422


def test_an_invoice_downloaded_again_keeps_its_payment(client_as):
    client = team(client_as)
    client.post("/api/factures/import", files={"file": ("f.xlsx", workbook())})
    [first] = [
        e for e in client.get("/api/factures").json() if e["number"] == "FA-2026-001"
    ]
    again = {
        k: v for k, v in first.items() if k not in ("sent", "paid", "deposit_paid")
    }
    assert client.put("/api/factures/FA-2026-001", json=again).json()["paid"] is True
    assert (
        client.put("/api/factures/FA-2026-001", json={**again, "paid": False}).json()[
            "paid"
        ]
        is False
    )
    assert client.put("/api/factures/FA-2026-009", json=again).status_code == 422
    assert client.delete("/api/factures/FA-2026-001").status_code == 204
    assert len(client.get("/api/factures").json()) == 2


def test_the_history_goes_to_excel_with_what_is_left_to_collect(client_as):
    client = team(client_as)
    client.post("/api/factures/import", files={"file": ("f.xlsx", workbook())})
    page = load_workbook(BytesIO(client.get("/api/factures/excel").content)).active
    rows = list(page.iter_rows(min_row=2, values_only=True))
    assert [r[0] for r in rows] == ["FA-2026-001", "FA-2026-002", "AV-2026-01"]
    assert rows[1][6] == 140 and rows[0][6] == 0


def test_only_the_team_sees_the_history(client_as):
    team(client_as)
    resident = client_as("residents")
    resident.app.include_router(history.router)
    assert resident.get("/api/factures").status_code == 403
