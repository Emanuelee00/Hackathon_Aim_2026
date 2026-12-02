import datetime as dt
from io import BytesIO

from features.equipe.quotes import clients, history
from features.equipe.quotes import invoicing as modeles
from features.equipe.quotes.history.excel import read_documents, total
from openpyxl import Workbook, load_workbook

LINES = [
    h
    for n in range(1, 5)
    for h in (f"Prestation {n}", f"Qté {n}", f"Prix unit. {n}", f"Total {n}")
]
CLIENT = ["Nom", "Adresse", "Code postal", "Ville", "Adresse mail", "Nature prestation"]
INVOICES = [
    "N° FA",
    "Date",
    *CLIENT,
    *LINES,
    "Total HT",
    "Acompte versé",
    "Total HT à payer",
    "Edit",
    "Envoi",
]
INVOICES += ["Paiement acompte", "Paiement solde"]
QUOTES = ["N° DE", "Date", *CLIENT, *LINES, "Total HT", "Edit", "Envoi"]


def cells(number, day, lines, name):
    row = [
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
        row += [designation, quantity, price, (quantity or 0) * (price or 0)]
    return row


def workbook() -> bytes:
    """Made like the team's « Facturation » file, with invented clients."""
    book = Workbook()
    quotes = book.active
    quotes.title = "Devis"
    quotes.append(QUOTES)
    quotes.append(
        [
            *cells(
                "DE-2026-001", 2, [("Location de salle", 1.0, 550.0)], "Atelier Soleil"
            ),
            None,
            False,
            True,
        ]
    )
    quotes.append(["DE-2026-002"])
    quotes.append(cells("DE-2026-003", 5, [], "Chantier Solidaire"))
    page = book.create_sheet("Factures")
    page.append(INVOICES)
    salle = [("Location de salle", 1.0, 550.0), ("Déjeuner", 15.0, 15.0)]
    page.append(
        [
            *cells("FA-2026-001", 4, salle, "Atelier Soleil"),
            None,
            0.0,
            None,
            False,
            True,
            "SO",
            True,
        ]
    )
    page.append(
        [
            *cells("FA-2026-002", 9, [("Chapelle", 4.0, 35.0)], "Danse du lundi"),
            None,
            0.0,
            None,
            False,
            True,
            "SO",
            False,
        ]
    )
    page.append(
        [
            *cells(
                "AV-2026-01", 10, [("Location de salle", 1.0, 550.0)], "ATELIER  SOLEIL"
            ),
            None,
            0.0,
            None,
            False,
            True,
            "SO",
            True,
        ]
    )
    page.append([None] * 20)
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def team(client_as):
    client = client_as("equipe")
    for router in (history.router, clients.router, modeles.router):
        client.app.include_router(router)
    return client


def imported(client_as):
    client = team(client_as)
    sent = client.post("/api/historique/import", files={"file": ("f.xlsx", workbook())})
    return client, sent.json()


def test_the_invoices_and_quotes_sheets_are_read_line_by_line():
    found = read_documents(workbook())
    first, second, credit = found["facture"]
    assert first["number"] == "FA-2026-001" and first["date"] == "2026-03-04"
    assert first["postal_code"] == "13001" and total(first) == 775
    assert (first["sent"], first["paid"], first["deposit_paid"]) == (True, True, None)
    assert not second["paid"] and credit["number"] == "AV-2026-01"
    # A number kept ready (no date) is left out; a quote without its benefits is kept, at 0 €.
    assert [q["number"] for q in found["devis"]] == ["DE-2026-001", "DE-2026-003"]
    assert found["devis"][1]["lines"] == [] and total(found["devis"][1]) == 0


def test_the_history_is_imported_once_and_the_numbers_follow(client_as):
    client, sent = imported(client_as)
    assert sent["facture"] == {"added": 3, "known": 0, "refused": []}
    assert sent["devis"]["added"] == 2
    again = client.post(
        "/api/historique/import", files={"file": ("f.xlsx", workbook())}
    ).json()
    assert again["facture"]["added"] == 0 and again["facture"]["known"] == 3
    numbers = [e["number"] for e in client.get("/api/historique/facture").json()]
    assert numbers == ["FA-2026-001", "FA-2026-002", "AV-2026-01"]
    last = modeles.last_numbers()
    assert (last["facture-2026"], last["avoir-2026"], last["devis-2026"]) == (2, 1, 3)
    refused = client.post("/api/historique/import", files={"file": ("x.xlsx", b"rien")})
    assert refused.status_code == 422


def test_each_document_is_on_its_clients_card(client_as):
    client, _ = imported(client_as)
    cards = client.get("/api/clients").json()
    # « ATELIER  SOLEIL » and « Atelier Soleil » are one client.
    assert [c["name"] for c in cards] == [
        "Atelier Soleil",
        "Chantier Solidaire",
        "Danse du lundi",
    ]
    soleil = cards[0]["id"]
    invoices = client.get("/api/historique/facture").json()
    assert [e["client"] for e in invoices] == [soleil, cards[2]["id"], soleil]
    assert client.get("/api/historique/devis").json()[0]["client"] == soleil
    assert cards[0]["email"] == "a@exemple.org"


def test_an_invoice_downloaded_again_keeps_its_payment(client_as):
    client, _ = imported(client_as)
    [first] = [
        e
        for e in client.get("/api/historique/facture").json()
        if e["number"] == "FA-2026-001"
    ]
    again = {
        k: v for k, v in first.items() if k not in ("sent", "paid", "deposit_paid")
    }
    assert (
        client.put("/api/historique/facture/FA-2026-001", json=again).json()["paid"]
        is True
    )
    unpaid = client.put(
        "/api/historique/facture/FA-2026-001", json={**again, "paid": False}
    )
    assert unpaid.json()["paid"] is False
    assert (
        client.put("/api/historique/facture/FA-2026-009", json=again).status_code == 422
    )
    assert client.get("/api/historique/rien").status_code == 404
    assert client.delete("/api/historique/facture/FA-2026-001").status_code == 204
    assert len(client.get("/api/historique/facture").json()) == 2


def test_the_history_goes_to_excel_with_what_is_left_to_collect(client_as):
    client, _ = imported(client_as)
    page = load_workbook(
        BytesIO(client.get("/api/historique/facture/excel").content)
    ).active
    rows = list(page.iter_rows(min_row=2, values_only=True))
    assert [r[0] for r in rows] == ["FA-2026-001", "FA-2026-002", "AV-2026-01"]
    assert rows[1][6] == 140 and rows[0][6] == 0
    quotes = load_workbook(
        BytesIO(client.get("/api/historique/devis/excel").content)
    ).active
    assert [c.value for c in quotes[1]] == [
        "N°",
        "Date",
        "Client",
        "Nature prestation",
        "Total HT",
    ]


def test_a_client_card_is_edited_but_never_doubled(client_as):
    client, _ = imported(client_as)
    card = client.get("/api/clients").json()[2]
    changed = {**card, "phone": "06 00 00 00 00", "note": "Le lundi soir"}
    assert (
        client.put(f"/api/clients/{card['id']}", json=changed).json()["phone"]
        == "06 00 00 00 00"
    )
    double = client.put(
        f"/api/clients/{card['id']}", json={**changed, "name": "atelier soleil"}
    )
    assert double.status_code == 409
    assert client.delete(f"/api/clients/{card['id']}").status_code == 204
    assert len(client.get("/api/clients").json()) == 2


def test_only_the_team_sees_the_history_and_the_clients(client_as):
    team(client_as)
    resident = client_as("residents")
    for router in (history.router, clients.router):
        resident.app.include_router(router)
    assert resident.get("/api/historique/facture").status_code == 403
    assert resident.get("/api/clients").status_code == 403
