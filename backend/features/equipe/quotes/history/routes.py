"""/api/factures: the invoices issued, one document each in the store ("invoices/<number>"), team only.
The data holds client names and e-mails: it lives in the database, never in the repository."""

from typing import Annotated
from urllib.parse import quote
from zipfile import BadZipFile

from core import store
from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import Response
from openpyxl.utils.exceptions import InvalidFileException
from pydantic import Field, ValidationError

from ..invoicing import NUMBER, Document, Team, record_number
from .excel import read_invoices, write_invoices

router = APIRouter(prefix="/api/factures")
PREFIX = "invoices/"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
FLAGS = {"sent": False, "paid": False, "deposit_paid": None}


class Entry(Document):
    """An invoice (« FA-… ») or a credit note (« AV-… ») as issued, and where its payment stands.
    A flag left out keeps its value (an invoice downloaded again stays paid)."""

    number: str = Field(pattern=NUMBER.pattern)
    email: Annotated[str, Field(max_length=254)] = ""
    sent: bool | None = None
    paid: bool | None = None
    deposit_paid: bool | None = None


def _key(number: str) -> str:
    return PREFIX + number


def entries() -> list[dict]:
    found = (store.load_document(key) for key in store.list_keys(PREFIX))
    return sorted(
        (e for e in found if e),  # type: ignore[misc]
        key=lambda e: (e["date"], e["number"]),  # type: ignore[index]
    )


def _kind(number: str) -> str:
    return "avoir" if number.startswith("AV") else "facture"


def keep(entry: Entry) -> dict:
    """Saves the entry; its number counts as used, so the next one suggested comes after it."""
    before = store.load_document(_key(entry.number)) or {}
    saved = entry.model_dump(mode="json")
    for flag, default in FLAGS.items():
        if saved[flag] is None:
            saved[flag] = before.get(flag, default)  # type: ignore[union-attr]
    store.save_document(_key(entry.number), saved)  # type: ignore[arg-type]
    record_number(_kind(entry.number), entry.number)
    return saved


@router.get("")
def read(_: Team) -> list[dict]:
    return entries()


@router.put("/{number}")
def save(number: str, entry: Entry, _: Team) -> dict:
    if entry.number != number:
        raise HTTPException(422, "Le numéro ne correspond pas.")
    return keep(entry)


@router.delete("/{number}", status_code=204)
def remove(number: str, _: Team) -> None:
    """Takes an entry out of the history (a line imported by mistake); the invoice itself is not cancelled."""
    store.delete_document(_key(number))


@router.post("/import")
async def import_file(file: UploadFile, _: Team) -> dict:
    """The invoices of the team's workbook; those already in the history are left as they are."""
    try:
        found = read_invoices(await file.read())
    except (BadZipFile, InvalidFileException, OSError, KeyError) as exc:
        raise HTTPException(
            422, "Ce fichier n’est pas un Excel (.xlsx) lisible."
        ) from exc
    if not found:
        raise HTTPException(
            422, "Aucune facture trouvée (colonne « N° FA ») dans ce fichier."
        )
    known = {e["number"] for e in entries()}
    added, refused = [], []
    for row in found:
        if row["number"] in known:
            continue
        try:
            added.append(keep(Entry.model_validate(row)))
        except ValidationError:
            refused.append(row["number"])
    return {
        "added": len(added),
        "known": len(found) - len(added) - len(refused),
        "refused": refused,
    }


@router.get("/excel")
def export(_: Team) -> Response:
    name = quote("Historique des factures - Chez Marthe.xlsx")
    return Response(
        write_invoices(entries()),
        media_type=XLSX,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"},
    )
