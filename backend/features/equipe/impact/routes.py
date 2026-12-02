"""HTTP endpoints of the impact tables: each association reads and changes its own sheet of the workbook, the team
every structure's, and both move them to and from Excel. Each table of each structure is its own document, so two
people saving different tables never overwrite each other.
"""

import json
from pathlib import Path
from typing import Annotated
from urllib.parse import quote
from zipfile import BadZipFile

from core import store
from fastapi import APIRouter, Body, Depends, HTTPException, UploadFile
from fastapi.responses import Response
from openpyxl.utils.exceptions import InvalidFileException
from pydantic import BaseModel, Field, ValidationError

from features.accounts.models import User
from features.accounts.sessions import current_user, team_member
from features.equipe.bilans import XLSX, all_structures, by_id, own_structure, visible
from features.structures import sheet_name

from .workbook import CHOICES, MONTH, read_book, write_book

router = APIRouter(prefix="/api/impact")
Account = Annotated[User, Depends(current_user)]
# The tables of each structure as written in its sheet of « Mesures d'impact_Tableau à renseigner.xlsx »
# (read with workbook.read_sheet), values included; "_modele" is for a structure the team adds (the Petites
# Cantines' sheet, its questions made general).
SEED: dict[str, list[dict]] = json.loads(
    (Path(__file__).parent / "seed.json").read_text(encoding="utf-8")
)
# The sheet of each structure in the workbook, and other names a sheet may carry.
SHEETS = {
    "chez-marthe": ("CHEZ MARTHE",),
    "has": ("HAS", "Habitat Alternatif Social"),
    "just": ("JUST",),
    "sista4good": ("Les Sistas", "Sista4good"),
    "cantines": ("Les Petites Cantines", "Petites Cantines"),
    "benenova": ("Benenova Marseille", "Benenova", "Bénénova"),
}
Text = Annotated[str, Field(max_length=3000)]
TOTALS = "impact/totals"


class Column(BaseModel):
    key: str = Field(pattern=r"^c\d{1,3}$")
    label: Text
    kind: str = Field(pattern=r"^(text|choice|date)$")
    width: int = Field(ge=20, le=2000)


class Table(BaseModel):
    id: str = Field(pattern=r"^t\d{1,2}$")
    title: Text
    columns: list[Column] = Field(min_length=1, max_length=40)
    rows: list[dict[str, Text]] = Field(max_length=2000)
    # An indicator list: its figures are kept by month (row["2026-11"]).
    monthly: bool = False


class Source(BaseModel):
    """Where a place total takes a structure's figure: an indicator line (its figure for the month), or, without
    a line, the people of a one-line-per-person table present during the month."""

    table: str = Field(pattern=r"^t\d{1,2}$")
    row: str | None = Field(default=None, max_length=64)


class Total(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: Annotated[str, Field(max_length=120)]
    sources: dict[str, Source] = Field(max_length=200)


def _key(structure_id: str, table_id: str) -> str:
    return f"impact/{structure_id}/{table_id}"


def _start(structure_id: str) -> list[dict]:
    if structure_id in SEED:
        return SEED[structure_id]
    name = by_id(structure_id)["name"]  # type: ignore[index]
    return [{**table, "title": name.upper()} for table in SEED["_modele"]]


def tables(structure_id: str) -> list[dict]:
    """The structure's tables, as last saved, or as in the workbook."""
    found = []
    for table in _start(structure_id):
        saved = store.load_document(_key(structure_id, table["id"]))
        found.append({"monthly": table.get("monthly", False), **(saved or table)})  # type: ignore[dict-item]
    return found


def clean(table: Table) -> dict:
    keys = {c.key for c in table.columns} | {"id", "kind", "color"}

    def kept(key: str) -> bool:
        return key in keys or (table.monthly and bool(MONTH.fullmatch(key)))

    rows = [{k: v for k, v in row.items() if kept(k) and v} for row in table.rows]
    return {**table.model_dump(), "rows": rows}


def _allowed(user: User, structure_id: str) -> dict:
    structure = by_id(structure_id)
    if not structure or structure not in visible(user):
        raise HTTPException(403, "Ces tableaux ne sont pas ceux de votre structure.")
    return structure


def _sheet_title(structure_id: str) -> str:
    return SHEETS.get(structure_id, (by_id(structure_id)["name"],))[0]  # type: ignore[index]


def _excel(content: bytes, name: str) -> Response:
    disposition = f"attachment; filename*=UTF-8''{quote(name)}"
    return Response(
        content, media_type=XLSX, headers={"Content-Disposition": disposition}
    )


@router.get("")
def read(user: Account) -> dict:
    """The tables of every structure this account may see, and the « Choix » menu."""
    shown = visible(user)
    return {
        "choices": CHOICES,
        "structures": [{"id": s["id"], "name": s["name"]} for s in shown],
        "tables": {s["id"]: tables(s["id"]) for s in shown},
        "mine": own_structure(user) if user.role == "partenaires" else None,
        "totals": (store.load_document(TOTALS) or []) if user.role == "equipe" else [],
    }


@router.put("/totals")
def save_totals(
    totals: Annotated[list[Total], Body(max_length=100)],
    _: Annotated[User, Depends(team_member)],
) -> dict:
    """The place totals the team chose: each a name and, per structure, the line it counts."""
    store.save_document(TOTALS, [t.model_dump() for t in totals])
    return {"totals": len(totals)}


@router.put("/{structure_id}/{table_id}")
def save(structure_id: str, table_id: str, user: Account, table: Table) -> dict:
    _allowed(user, structure_id)
    if table.id != table_id or table_id not in {t["id"] for t in _start(structure_id)}:
        raise HTTPException(404, "Tableau inconnu.")
    cleaned = clean(table)
    store.save_document(_key(structure_id, table_id), cleaned)  # type: ignore[arg-type]
    return {"rows": len(cleaned["rows"])}


@router.post("/{structure_id}/import")
async def import_file(structure_id: str, file: UploadFile, user: Account) -> dict:
    """Reads the structure's sheet in the file; the page then asks before replacing its tables."""
    _allowed(user, structure_id)
    try:
        book = read_book(await file.read())
    except (BadZipFile, InvalidFileException, OSError, KeyError) as exc:
        raise HTTPException(
            422, "Ce fichier n’est pas un Excel (.xlsx) lisible."
        ) from exc
    names = {
        sheet_name(n).casefold()
        for n in (*SHEETS.get(structure_id, ()), _sheet_title(structure_id))
    }
    found = next(
        (t for title, t in book.items() if sheet_name(title).casefold() in names), None
    )
    if found is None and len(book) == 1:
        found = next(iter(book.values()))
    if not found:
        raise HTTPException(
            422, f"Aucun onglet « {_sheet_title(structure_id)} » dans ce fichier."
        )
    known = [t["id"] for t in _start(structure_id)]
    try:
        # What the page could not save afterwards is refused now.
        shown = [clean(Table.model_validate(t)) for t in found if t["id"] in known]
    except ValidationError as exc:
        raise HTTPException(
            422,
            "Ce tableau dépasse ce que la page accepte "
            "(40 colonnes, 2000 lignes, 3000 caractères par case).",
        ) from exc
    return {"tables": shown}


@router.post("/{structure_id}/excel")
def export(
    structure_id: str,
    user: Account,
    shown: Annotated[list[Table], Body(embed=True, alias="tables")],
) -> Response:
    """The tables as the page shows them, so a change not saved yet is not missed."""
    structure = _allowed(user, structure_id)
    sheet = (_sheet_title(structure_id), [clean(t) for t in shown])
    return _excel(write_book([sheet]), f"Mesures d'impact - {structure['name']}.xlsx")


@router.get("/excel")
def export_all(_: Annotated[User, Depends(team_member)]) -> Response:
    """The whole workbook: every structure's sheet, as the team's file."""
    sheets = [(_sheet_title(s["id"]), tables(s["id"])) for s in all_structures()]
    return _excel(write_book(sheets), "Mesures d'impact - toutes les structures.xlsx")
