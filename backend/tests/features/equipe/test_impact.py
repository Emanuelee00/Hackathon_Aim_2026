from io import BytesIO

from features.equipe import impact
from features.equipe.impact.routes import SEED
from features.equipe.impact.workbook import CHOICES, read_book, write_book
from openpyxl import Workbook
from openpyxl.worksheet.datavalidation import DataValidation


def clients(client_as):
    trio = client_as("equipe"), client_as("partenaires"), client_as("residents")
    for client in trio:
        client.app.include_router(impact.router)
    return trio


def preparatory_like() -> bytes:
    """A small workbook made like the team's: an indicator list and a per-person table."""
    book = Workbook()
    page = book.active
    page.title = "Benenova Marseille"
    for line in [
        ("BENENOVA", "Choix", "Mars 2026", "Commentaire libre"),
        ("Votre activité",),
        ("Nombre d'ouvertures", "On le mesure déjà", "8", "le mardi"),
        ("Bénévoles accueillis", None, None, None),
    ]:
        page.append(line)
    menu = DataValidation(type="list", formula1="'Menu listes'!$E$2:$E$4")
    page.add_data_validation(menu)
    menu.add("B3:B4")
    has = book.create_sheet("HAS")
    has.append(("HAS", "Date d'arrivée", "Cause de départ", "Commentaire libre"))
    has.append(("Pour chaque dame hébergée",))
    has.append(("Dame A", "2026-11-02", "", "Arrivée par le 115"))
    rule = DataValidation(type="list", formula1="'Menu listes'!$E$2:$E$4")
    has.add_data_validation(rule)
    rule.add("B2:D2")
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def test_every_structure_starts_with_its_sheet_of_the_workbook():
    assert set(SEED) == {
        "chez-marthe",
        "has",
        "just",
        "sista4good",
        "cantines",
        "benenova",
        "_modele",
    }
    sistas = SEED["sista4good"][0]
    # The Sistas' month columns are figures of their month.
    assert sistas["monthly"] and not SEED["has"][0]["monthly"]
    assert [c["label"] for c in sistas["columns"]] == [
        "Indicateur",
        "Choix",
        "Commentaire libre",
    ]
    participants = next(
        r for r in sistas["rows"] if r.get("c0") == "Nombre de participant.e.s"
    )
    assert participants["2026-02"] == "50"
    assert SEED["has"][0]["rows"][0]["kind"] == "choices"


def test_indicator_lists_and_per_person_tables_read_and_write_back():
    book = read_book(preparatory_like())
    [benenova] = book["Benenova Marseille"]
    assert [c["kind"] for c in benenova["columns"]] == ["text", "choice", "text"]
    assert [r.get("kind") for r in benenova["rows"]] == ["part", None, None]
    assert benenova["rows"][1]["2026-03"] == "8" and benenova["monthly"]
    [has] = book["HAS"]
    assert has["columns"][0]["label"] == "Repère (sans nom)"
    assert has["columns"][1]["kind"] == "date"
    assert [r.get("kind") for r in has["rows"]] == ["choices", None]
    back = read_book(write_book(list(book.items())))

    def without_ids(found):
        return {
            title: [
                {
                    **t,
                    "rows": [
                        {k: v for k, v in r.items() if k != "id"} for r in t["rows"]
                    ],
                }
                for t in tables
            ]
            for title, tables in found.items()
        }

    assert without_ids(back) == without_ids(book)


def test_an_association_only_sees_and_changes_its_own_tables(client_as):
    team, asso, resident = clients(client_as)
    seen = asso.get("/api/impact").json()
    assert seen["mine"] == "benenova" and seen["choices"] == CHOICES
    [table] = seen["tables"]["benenova"]
    assert table["title"] == "BENENOVA"
    table["rows"][1]["c2"] = "Le mardi et le jeudi"
    table["rows"][1]["intruder"] = "x"
    assert asso.put("/api/impact/benenova/t1", json=table).status_code == 200
    assert asso.put("/api/impact/has/t1", json=table).status_code == 403
    assert (
        asso.put("/api/impact/benenova/t9", json={**table, "id": "t9"}).status_code
        == 404
    )
    assert resident.get("/api/impact").json()["structures"] == []
    saved = team.get("/api/impact").json()["tables"]["benenova"][0]["rows"][1]
    assert saved["c2"] == "Le mardi et le jeudi" and "intruder" not in saved
    assert asso.get("/api/impact/excel").status_code == 403
    assert team.get("/api/impact/excel").status_code == 200


def test_an_association_imports_its_own_sheet_of_the_teams_file(client_as):
    _, asso, _ = clients(client_as)
    sent = asso.post(
        "/api/impact/benenova/import", files={"file": ("m.xlsx", preparatory_like())}
    )
    assert sent.status_code == 200
    [table] = sent.json()["tables"]
    assert table["rows"][1]["c2"] == "le mardi"
    refused = asso.post(
        "/api/impact/benenova/import", files={"file": ("x.xlsx", b"not excel")}
    )
    assert refused.status_code == 422


def test_the_teams_file_has_one_sheet_per_structure(client_as):
    team, _, _ = clients(client_as)
    book = read_book(team.get("/api/impact/excel").content)
    assert list(book) == [
        "CHEZ MARTHE",
        "HAS",
        "JUST",
        "Les Sistas",
        "Les Petites Cantines",
        "Benenova Marseille",
    ]
    assert len(book["Les Sistas"]) == 2


def test_an_empty_line_does_not_cut_a_table_in_two():
    [table] = read_book(preparatory_like())["Benenova Marseille"]
    table["rows"].insert(1, {"id": "blank"})
    [back] = read_book(write_book([("Benenova Marseille", [table])]))[
        "Benenova Marseille"
    ]
    assert len(back["rows"]) == 3


def test_the_team_keeps_its_place_totals(client_as):
    team, asso, _ = clients(client_as)
    total = {
        "id": "dames",
        "name": "Dames accueillies",
        "sources": {"benenova": {"table": "t1", "row": "r1"}, "has": {"table": "t1"}},
    }
    assert team.put("/api/impact/totals", json=[total]).status_code == 200
    assert team.get("/api/impact").json()["totals"] == [
        {**total, "sources": {**total["sources"], "has": {"table": "t1", "row": None}}}
    ]
    assert asso.put("/api/impact/totals", json=[total]).status_code == 403
    assert asso.get("/api/impact").json()["totals"] == []


def test_a_month_figure_is_kept_only_in_a_monthly_table(client_as):
    team, _, _ = clients(client_as)
    [table] = team.get("/api/impact").json()["tables"]["benenova"]
    table["rows"][1]["2026-11"] = "12"
    team.put("/api/impact/benenova/t1", json=table)
    [has] = team.get("/api/impact").json()["tables"]["has"]
    has["rows"][0]["2026-11"] = "12"
    team.put("/api/impact/has/t1", json=has)
    tables = team.get("/api/impact").json()["tables"]
    assert tables["benenova"][0]["rows"][1]["2026-11"] == "12"
    assert "2026-11" not in tables["has"][0]["rows"][0]
