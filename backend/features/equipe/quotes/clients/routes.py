"""/api/clients: one card per client, one store document each ("clients/<id>"), team only.
A quote or an invoice kept in the history finds its card by the client's name (accents and case aside), or makes it.
Names, addresses and e-mails live in the database, never in the repository."""

import re
import unicodedata
from typing import Annotated

from core import store
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from ..invoicing import Team
from ..invoicing.models import Text

router = APIRouter(prefix="/api/clients")
PREFIX = "clients/"
DETAILS = ("address", "postal_code", "city", "email")
Slug = Annotated[str, Field(pattern=r"^[a-z0-9-]{1,60}$")]


class Client(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    id: Slug
    name: Text = Field(min_length=1)
    address: Text = ""
    postal_code: Text = Field(default="", max_length=20)
    city: Text = Field(default="", max_length=80)
    email: Annotated[str, Field(max_length=254)] = ""
    phone: Annotated[str, Field(max_length=40)] = ""
    note: Annotated[str, Field(max_length=2000)] = ""


def plain(name: str) -> str:
    """« La Régie de quartier » and « LA REGIE DE QUARTIER » are one client."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return " ".join(ascii_name.casefold().split())


def all_clients() -> list[dict]:
    found = (store.load_document(key) for key in store.list_keys(PREFIX))
    return sorted((c for c in found if c), key=lambda c: plain(c["name"]))  # type: ignore[index,union-attr,arg-type]


def get(client_id: str) -> dict | None:
    return store.load_document(PREFIX + client_id) if client_id else None  # type: ignore[return-value]


def find(name: str) -> dict | None:
    return next((c for c in all_clients() if plain(c["name"]) == plain(name)), None)


def _new_id(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", plain(name)).strip("-")[:50] or "client"
    taken = {c["id"] for c in all_clients()}
    return next(
        candidate
        for candidate in (base, *(f"{base}-{n}" for n in range(2, 10_000)))
        if candidate not in taken
    )


def link(details: dict) -> dict:
    """The card of the client named in a quote or an invoice; made if new, its empty fields filled if known."""
    card = find(details["name"])
    if card is None:
        card = {
            "id": _new_id(details["name"]),
            "name": details["name"].strip(),
            "phone": "",
            "note": "",
        }
        card.update({key: "" for key in DETAILS})
    missing = {k: details[k] for k in DETAILS if details.get(k) and not card.get(k)}
    if missing or not get(card["id"]):
        card = {**card, **missing}
        store.save_document(PREFIX + card["id"], card)  # type: ignore[arg-type]
    return card


@router.get("")
def read(_: Team) -> list[dict]:
    return all_clients()


@router.put("/{client_id}")
def save(client_id: str, client: Client, _: Team) -> dict:
    if client.id != client_id:
        raise HTTPException(422, "La fiche ne correspond pas.")
    same = find(client.name)
    if same and same["id"] != client_id:
        raise HTTPException(409, f"Une fiche « {same['name']} » existe déjà.")
    card = client.model_dump()
    store.save_document(PREFIX + client_id, card)  # type: ignore[arg-type]
    return card


@router.delete("/{client_id}", status_code=204)
def remove(client_id: str, _: Team) -> None:
    """The card only: its quotes and invoices stay in the history (saved again, they make a new card)."""
    store.delete_document(PREFIX + client_id)
