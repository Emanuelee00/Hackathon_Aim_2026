"""The structures of the place. Six are known from the start; the team adds the others when it validates a new
association's access request (kept in the store, "structures"). An association account is linked to its structure
by the team (users.structure); accounts made before that are still found by their name.
"""

import re
import unicodedata

from core import store

KEY = "structures"
FIXED: list[dict] = [
    {"id": "chez-marthe", "name": "Chez Marthe", "accounts": ()},
    {
        "id": "has",
        "name": "Habitat Alternatif Social (HAS)",
        "accounts": ("has", "habitat alternatif social"),
    },
    {"id": "just", "name": "JUST", "accounts": ("just",)},
    {
        "id": "sista4good",
        "name": "Sista4good (les Sistas)",
        "accounts": ("sista4good", "sister4good", "les sistas"),
    },
    {
        "id": "cantines",
        "name": "Les Petites Cantines",
        "accounts": ("les petites cantines", "petites cantines"),
    },
    {"id": "benenova", "name": "Bénénova", "accounts": ("benenova", "bénénova")},
]


def _added() -> list[dict]:
    return store.load_document(KEY) or []  # type: ignore[return-value]


def all_structures() -> list[dict]:
    return [*FIXED, *_added()]


def get(structure_id: str | None) -> dict | None:
    return next((s for s in all_structures() if s["id"] == structure_id), None)


def find(structure_id: str | None, account_name: str) -> str | None:
    """The structure of an association account: the one the team chose, or for older accounts the one named so."""
    if get(structure_id):
        return structure_id
    name = account_name.strip().casefold()
    return next((s["id"] for s in FIXED if name in s["accounts"]), None)


def _slug(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")[:40] or "structure"


def add(name: str) -> dict:
    """A new structure; an existing one of the same name is given back instead of a double."""
    name = " ".join(name.split())[:120]
    same = next(
        (s for s in all_structures() if s["name"].casefold() == name.casefold()), None
    )
    if same:
        return same
    taken = {s["id"] for s in all_structures()}
    base = _slug(name)
    structure_id = next(
        candidate
        for candidate in (base, *(f"{base}-{n}" for n in range(2, 1000)))
        if candidate not in taken
    )
    structure = {"id": structure_id, "name": name, "accounts": []}
    store.save_document(KEY, [*_added(), structure])
    return structure
