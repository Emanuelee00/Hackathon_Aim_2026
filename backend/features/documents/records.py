"""Signature requests in the document store.

One document per request (signature/<id>: the PDF sent, the fields, the signers), one per signer (signature-signer/<id>/<n>: when the
document was opened and signed, from where, the signature image), and one per link (signature-token/<sha256>). Each signer writes only
their own document, so two people signing at the same moment cannot erase each other. Links are kept as SHA-256 only: a copy of the
database gives no usable link.
"""

import base64
import hashlib
import secrets
from datetime import UTC, datetime
from uuid import uuid4

from core import store

REQUEST = "signature/"
SIGNER = "signature-signer/"
TOKEN = "signature-token/"
FINAL = "signature-final/"


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def digest(data: bytes | str) -> str:
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()


def new_link(request_id: str, signer: int) -> str:
    """A fresh personal link for one signer; the previous one, if any, stops working."""
    for key in store.list_keys(TOKEN):
        if store.load_document(key) == {"id": request_id, "signer": signer}:
            store.delete_document(key)
    token = secrets.token_urlsafe(32)
    store.save_document(TOKEN + digest(token), {"id": request_id, "signer": signer})
    return token


def create(
    title: str,
    message: str,
    pdf: bytes,
    pages: int,
    signers: list[dict],
    fields: list[dict],
    by: dict,
) -> dict:
    record = {
        "id": uuid4().hex[:12],
        "title": title,
        "message": message,
        "created_at": now(),
        "by": by,
        "status": "waiting",
        "pdf": base64.b64encode(pdf).decode(),
        "sha256": digest(pdf),
        "pages": pages,
        "signers": signers,
        "fields": fields,
    }
    store.save_document(REQUEST + record["id"], record)
    return record


def signer_state(request_id: str, signer: int) -> dict:
    return store.load_document(f"{SIGNER}{request_id}/{signer}") or {}


def save_signer_state(request_id: str, signer: int, state: dict) -> None:
    store.save_document(f"{SIGNER}{request_id}/{signer}", state)


def from_token(token: str) -> tuple[dict, int] | None:
    """The request and the signer's number behind a personal link, or None."""
    link = (
        store.load_document(TOKEN + digest(token)) if 20 <= len(token) <= 100 else None
    )
    record = link and store.load_document(REQUEST + link["id"])
    return (record, link["signer"]) if record else None
