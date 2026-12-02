"""/api/historique: the quotes and the invoices issued (and credit notes), one store document each ("quotes/<number>",
"invoices/<number>"), team only. Each is linked to its client's card (clients/). Client names and e-mails live in the
database, never in the repository."""

import datetime as dt
import os
from pathlib import Path
from typing import Annotated
from urllib.parse import quote
from zipfile import BadZipFile

from core import store
from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import Response
from openpyxl.utils.exceptions import InvalidFileException
from pydantic import Field, ValidationError

from .. import clients
from ..invoicing import NUMBER, Document, Team, record_number
from ..invoicing.models import Line
from .excel import read_documents, write_documents

router = APIRouter(prefix="/api/historique")
FOLDERS = {"devis": "quotes/", "facture": "invoices/"}
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
FLAGS = {"sent": False, "paid": False, "deposit_paid": None}
# The team's workbook, imported by itself the first time the history is read while empty. It holds client names and
# e-mails: never in Git. On the server: deploy/secrets/Facturation.xlsx (docker-compose.yml); on a computer: the path
# given to `make dev` / `make run` (the file at the root of the project).
SEEDED = "historique-import-initial"


class Entry(Document):
    """A quote (« DE-… »), an invoice (« FA-… ») or a credit note (« AV-… ») as issued, and where it stands.
    A flag left out keeps its value (an invoice downloaded again stays paid)."""

    number: str = Field(pattern=NUMBER.pattern)
    # A document written without its benefits (in the workbook, a quote left at 0 €) is kept as it is.
    lines: list[Line] = Field(default_factory=list, max_length=30)
    email: Annotated[str, Field(max_length=254)] = ""
    client: Annotated[str, Field(max_length=60)] = ""
    sent: bool | None = None
    paid: bool | None = None
    deposit_paid: bool | None = None


def _folder(kind: str) -> str:
    if kind not in FOLDERS:
        raise HTTPException(404, "Historique introuvable.")
    return FOLDERS[kind]


def _numbering(kind: str, number: str) -> str:
    return "avoir" if number.startswith("AV") else kind


def entries(kind: str) -> list[dict]:
    found = (store.load_document(key) for key in store.list_keys(_folder(kind)))
    return sorted(
        (e for e in found if e),  # type: ignore[misc]
        key=lambda e: (e["date"], e["number"]),  # type: ignore[index]
    )


def keep(kind: str, entry: Entry) -> dict:
    """Saves the entry on its client's card; its number counts as used, so the next one suggested follows it."""
    key = _folder(kind) + entry.number
    before = store.load_document(key) or {}
    saved = entry.model_dump(mode="json")
    for flag, default in FLAGS.items():
        if saved[flag] is None:
            saved[flag] = before.get(flag, default)  # type: ignore[union-attr]
    if not clients.get(saved["client"]):
        saved["client"] = clients.link(saved)["id"]
    store.save_document(key, saved)  # type: ignore[arg-type]
    record_number(_numbering(kind, entry.number), entry.number)
    return saved


def seed_once() -> None:
    """Imports the team's workbook once, if it is there and the history is still empty."""
    path = Path(os.getenv("FACTURATION_FILE", ""))
    if store.load_document(SEEDED) is not None or not path.is_file():
        return
    if not any(store.list_keys(folder) for folder in FOLDERS.values()):
        found = read_documents(path.read_bytes())
        for kind, rows in found.items():
            _import(kind, rows)
    store.save_document(SEEDED, [path.name])


@router.get("/excel")
def export(_: Team) -> Response:
    """A new copy of the workbook, as the team's « Facturation »: it can be imported again."""
    today = dt.datetime.now(dt.UTC).date().isoformat()
    name = quote(f"Facturation - Chez Marthe - {today}.xlsx")
    content = write_documents({kind: entries(kind) for kind in FOLDERS})
    return Response(
        content,
        media_type=XLSX,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"},
    )


@router.get("/{kind}")
def read(kind: str, _: Team) -> list[dict]:
    seed_once()
    return entries(kind)


@router.put("/{kind}/{number}")
def save(kind: str, number: str, entry: Entry, _: Team) -> dict:
    if entry.number != number:
        raise HTTPException(422, "Le numéro ne correspond pas.")
    return keep(kind, entry)


@router.delete("/{kind}/{number}", status_code=204)
def remove(kind: str, number: str, _: Team) -> None:
    """Takes an entry out of the history (a line imported by mistake); the document itself is not cancelled."""
    store.delete_document(_folder(kind) + number)


def _import(kind: str, found: list[dict]) -> dict:
    known = {e["number"] for e in entries(kind)}
    added, refused = 0, []
    for row in found:
        if row["number"] in known:
            continue
        try:
            keep(kind, Entry.model_validate(row))
            added += 1
        except ValidationError:
            refused.append(row["number"])
    return {
        "added": added,
        "known": len(found) - added - len(refused),
        "refused": refused,
    }


@router.post("/import")
async def import_file(file: UploadFile, _: Team) -> dict:
    """The invoices and quotes of the team's workbook; those already in the history are left as they are."""
    try:
        found = read_documents(await file.read())
    except (BadZipFile, InvalidFileException, OSError, KeyError) as exc:
        raise HTTPException(
            422, "Ce fichier n’est pas un Excel (.xlsx) lisible."
        ) from exc
    if not any(found.values()):
        raise HTTPException(
            422,
            "Aucune facture (« N° FA ») ni aucun devis (« N° DE ») dans ce fichier.",
        )
    return {kind: _import(kind, rows) for kind, rows in found.items()}
