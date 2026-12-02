"""HTTP endpoints of the impact tables: each association reads and changes its own, the team every structure's,
and both move them to and from Excel. Each table of each structure is its own document, so two people saving
different tables never overwrite each other.
"""

from typing import Annotated
from urllib.parse import quote
from zipfile import BadZipFile

from core import store
from fastapi import APIRouter, Body, Depends, HTTPException, UploadFile
from fastapi.responses import Response
from openpyxl.utils.exceptions import InvalidFileException

from features.accounts.models import User
from features.accounts.sessions import current_user, team_member
from features.equipe.bilans import BY_ID as STRUCTURES
from features.equipe.bilans import XLSX, own_structure, visible

from .excel import read_tables, write_tables
from .sheets import BY_ID, SHEETS, seed

router = APIRouter(prefix="/api/impact")
Account = Annotated[User, Depends(current_user)]
MAX_ROWS = 2000
MAX_TEXT = 3000


def _key(structure_id: str, sheet_id: str) -> str:
    return f"impact/{structure_id}/{sheet_id}"


def tables(structure_id: str) -> dict[str, list[dict]]:
    return {
        sheet["id"]: store.load_document(_key(structure_id, sheet["id"]))
        or seed(structure_id, sheet["id"])
        for sheet in SHEETS
    }


def clean_rows(sheet: dict, rows: list) -> list[dict]:
    """Only the table's own columns, as short texts; each row keeps its id and colour."""
    if len(rows) > MAX_ROWS:
        raise HTTPException(422, "Trop de lignes dans ce tableau.")
    keys = [c["key"] for c in sheet["columns"]] + ["id", "color"]
    return [
        {k: str(row[k])[:MAX_TEXT] for k in keys if row.get(k) not in (None, "")}
        for row in rows
        if isinstance(row, dict)
    ]


def _allowed(user: User, structure_id: str) -> dict:
    structure = STRUCTURES.get(structure_id)
    if not structure or structure not in visible(user):
        raise HTTPException(403, "Ces tableaux ne sont pas ceux de votre structure.")
    return structure


def _excel(content: bytes, name: str) -> Response:
    disposition = f"attachment; filename*=UTF-8''{quote(name)}"
    return Response(
        content, media_type=XLSX, headers={"Content-Disposition": disposition}
    )


@router.get("")
def read(user: Account) -> dict:
    """The tables' columns, and the tables of every structure this account may see."""
    shown = visible(user)
    return {
        "sheets": SHEETS,
        "structures": [{"id": s["id"], "name": s["name"]} for s in shown],
        "tables": {s["id"]: tables(s["id"]) for s in shown},
        "mine": own_structure(user) if user.role == "partenaires" else None,
    }


@router.put("/{structure_id}/{sheet_id}")
def save(
    structure_id: str, sheet_id: str, user: Account, rows: Annotated[list, Body()]
) -> dict:
    _allowed(user, structure_id)
    sheet = BY_ID.get(sheet_id)
    if not sheet:
        raise HTTPException(404, "Tableau inconnu.")
    cleaned = clean_rows(sheet, rows)
    store.save_document(_key(structure_id, sheet_id), cleaned)
    return {"rows": len(cleaned)}


@router.post("/import")
async def import_file(file: UploadFile, user: Account) -> dict:
    """Reads the file; the page then asks before replacing its tables."""
    if not visible(user):
        raise HTTPException(403, "Ce compte n’est relié à aucune structure.")
    try:
        found = read_tables(await file.read())
    except (BadZipFile, InvalidFileException, OSError, KeyError) as exc:
        raise HTTPException(
            422, "Ce fichier n’est pas un Excel (.xlsx) lisible."
        ) from exc
    if not found:
        raise HTTPException(
            422,
            "Aucun onglet reconnu : Indicateurs, Questionnaire, Passages ou Menu listes.",
        )
    return {"tables": found}


@router.post("/{structure_id}/excel")
def export(
    structure_id: str,
    user: Account,
    shown: Annotated[dict[str, list], Body(embed=True, alias="tables")],
) -> Response:
    """The tables as the page shows them, so a change not saved yet is not missed."""
    structure = _allowed(user, structure_id)
    cleaned = {
        sheet["id"]: clean_rows(sheet, shown.get(sheet["id"], [])) for sheet in SHEETS
    }
    name = f"Mesures d'impact - {structure['name']}.xlsx"
    return _excel(write_tables([(None, cleaned)]), name)


@router.get("/excel")
def export_all(_: Annotated[User, Depends(team_member)]) -> Response:
    """Every structure's tables together, a first column saying whose line it is."""
    blocks = [(s["name"], tables(s["id"])) for s in STRUCTURES.values()]
    return _excel(write_tables(blocks), "Mesures d'impact - toutes les structures.xlsx")
