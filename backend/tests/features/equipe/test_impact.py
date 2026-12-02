from io import BytesIO
from pathlib import Path

import pytest
from features.equipe import impact
from features.equipe.impact.excel import read_tables, write_tables
from features.equipe.impact.sheets import SHEETS
from openpyxl import Workbook, load_workbook

PREPARATORY = Path(__file__).parents[4] / "Mesures d'impact_Tableau préparatoire.xlsx"


def clients(client_as):
    trio = client_as("equipe"), client_as("partenaires"), client_as("residents")
    for client in trio:
        client.app.include_router(impact.router)
    return trio


def test_column_keys_are_unique_and_kinds_known():
    for sheet in SHEETS:
        keys = [c["key"] for c in sheet["columns"]]
        assert len(keys) == len(set(keys)), sheet["id"]
        assert {c["kind"] for c in sheet["columns"]} <= {
            "text",
            "number",
            "date",
            "choice",
        }
        assert all(c.get("options") for c in sheet["columns"] if c["kind"] == "choice")


def test_an_association_only_sees_and_changes_its_own_tables(client_as):
    team, asso, resident = clients(client_as)
    seen = asso.get("/api/impact").json()
    assert seen["mine"] == "benenova"
    assert [s["id"] for s in seen["structures"]] == ["benenova"]
    # The values of the preparatory file are there from the start.
    activities = [row["activity"] for row in seen["tables"]["benenova"]["lists"]]
    assert activities[:3] == ["Comité opérationnel", "Formation", "Atelier"]
    assert seen["tables"]["benenova"]["indicators"] == []

    rows = [
        {"id": "a", "week": "2026-11-30", "people": "42", "intruder": "x", "notes": ""}
    ]
    assert asso.put("/api/impact/benenova/indicators", json=rows).status_code == 200
    assert asso.put("/api/impact/has/indicators", json=rows).status_code == 403
    assert asso.put("/api/impact/benenova/unknown", json=rows).status_code == 404
    assert resident.get("/api/impact").json()["structures"] == []
    assert resident.put("/api/impact/benenova/indicators", json=rows).status_code == 403

    saved = team.get("/api/impact").json()["tables"]["benenova"]["indicators"]
    assert saved == [{"id": "a", "week": "2026-11-30", "people": "42"}]
    assert asso.get("/api/impact/excel").status_code == 403
    assert team.get("/api/impact/excel").status_code == 200


def test_a_saved_file_reads_back_the_same():
    tables = {
        "indicators": [
            {"id": "1", "week": "2026-11-30", "people": "42", "notes": "Bonne semaine"}
        ],
        "visits": [
            {
                "id": "2",
                "date": "2026-12-01",
                "visitor": "Voisinage",
                "why": "Curiosité",
            }
        ],
        "lists": [{"id": "3", "activity": "Concert", "details": "Où ? carnet"}],
    }
    back = read_tables(write_tables([(None, tables)]))
    for sheet_id, rows in tables.items():
        assert [
            {k: v for k, v in row.items() if k != "id"} for row in back[sheet_id]
        ] == [{k: v for k, v in row.items() if k != "id"} for row in rows]
    assert back["questionnaire"] == []


def test_the_teams_file_says_whose_line_it_is():
    blocks = [
        ("Bénénova", {"indicators": [{"people": "3"}]}),
        ("JUST", {"indicators": [{"people": "5"}]}),
    ]
    page = load_workbook(BytesIO(write_tables(blocks)))["Indicateurs"]
    assert [row[:3] for row in page.iter_rows(values_only=True)] == [
        ("Structure", "Semaine du", "Personnes accueillies (total)"),
        ("Bénénova", None, 3),
        ("JUST", None, 5),
    ]


def test_indicator_figures_of_the_preparatory_layout_become_one_row():
    book = Workbook()
    page = book.active
    page.title = "Indicateurs"
    for line in [
        ("Indicateur", "Chiffre"),
        ("Personnes accueillies (total)", 120),
        ("Passages spontanés", 9),
    ]:
        page.append(line)
    output = BytesIO()
    book.save(output)
    [row] = read_tables(output.getvalue())["indicators"]
    assert {k: v for k, v in row.items() if k != "id"} == {
        "people": "120",
        "walkins": "9",
    }


@pytest.mark.skipif(
    not PREPARATORY.exists(), reason="preparatory file not in this copy"
)
def test_the_preparatory_file_reads_its_menu_lists():
    found = read_tables(PREPARATORY.read_bytes())
    assert found["indicators"] == [] and found["questionnaire"] == []
    first = found["lists"][0]
    assert first["activity"] == "Comité opérationnel"
    assert first["details"] == "Où ? tableau, carnet"
    assert len(found["lists"]) == 12


def test_an_unreadable_file_is_refused(client_as):
    _, asso, _ = clients(client_as)
    sent = asso.post("/api/impact/import", files={"file": ("x.xlsx", b"not excel")})
    assert sent.status_code == 422
