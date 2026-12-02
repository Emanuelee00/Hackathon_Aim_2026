"""The structures of the place. Six are known from the start; the team adds the others when it validates a new
association's access request (kept in the store, "structures"). An association account is linked to its structure
by the team (users.structure); accounts made before that are still found by their name.
Each added structure is its own document ("structures/<id>"), so two approvals at once cannot overwrite each other.
"""

import re
import unicodedata

from core import store

PREFIX = "structures/"
ID_LENGTH = 40  # users.structure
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
    found = (store.load_document(key) for key in store.list_keys(PREFIX))
    return [document[0] for document in found if document]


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
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-") or "structure"


def _free_id(name: str) -> str:
    """The name's slug, numbered if taken, never longer than users.structure allows."""
    taken = {s["id"] for s in all_structures()}
    base = _slug(name)
    for suffix in ("", *(f"-{n}" for n in range(2, 1000))):
        candidate = base[: ID_LENGTH - len(suffix)].rstrip("-") + suffix
        if candidate not in taken:
            return candidate
    raise ValueError(name)


def sheet_name(title: str) -> str:
    """A title Excel accepts for a sheet: no / \\ ? * [ ] :, at most 31 characters."""
    return re.sub(r"[\\/?*\[\]:]", "-", title).strip()[:31].strip() or "Structure"


def add(name: str) -> dict:
    """A new structure; an existing one of the same name is given back instead of a double."""
    name = " ".join(name.split())[:120]
    if not name:
        raise ValueError("A structure needs a name.")
    same = next(
        (s for s in all_structures() if s["name"].casefold() == name.casefold()), None
    )
    if same:
        return same
    structure = {"id": _free_id(name), "name": name, "accounts": []}
    store.save_document(PREFIX + structure["id"], [structure])
    return structure
