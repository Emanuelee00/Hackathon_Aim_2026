"""The signer's side, without an account: the personal link shows the document, records when it was opened, and takes the signature.

When the last person signs, the signed PDF (signatures in their places, certificate as the last page) is made once and sent to
every signer and to the team member who asked.
"""

import base64
import binascii
from io import BytesIO
from typing import Annotated

from core import store
from fastapi import APIRouter, HTTPException, Path, Request
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

from . import mail, records, stamp

router = APIRouter(prefix="/api/signature")
Token = Annotated[str, Path(min_length=20, max_length=100, pattern=r"^[A-Za-z0-9_-]+$")]
PNG_PREFIX = "data:image/png;base64,"


class Signing(BaseModel):
    signature: str = Field(max_length=800_000)
    consent: bool


def found(token: str) -> tuple[dict, int]:
    link = records.from_token(token)
    if not link:
        raise HTTPException(
            404,
            "Ce lien ne fonctionne plus : demandez-en un nouveau à l’équipe de Chez Marthe.",
        )
    return link


def view(record: dict, number: int) -> dict:
    states = [
        records.signer_state(record["id"], other)
        for other in range(len(record["signers"]))
    ]
    return {
        "title": record["title"],
        "message": record["message"],
        "by": record["by"]["name"],
        "status": record["status"],
        "pages": record["pages"],
        "name": record["signers"][number]["name"],
        "signed": bool(states[number].get("signed_at")),
        "consent": stamp.CONSENT,
        "fields": [field for field in record["fields"] if field["signer"] == number],
        "signers": [
            {"name": signer["name"], "signed": bool(state.get("signed_at"))}
            for signer, state in zip(record["signers"], states)
        ],
    }


def finish(record: dict) -> None:
    """Everyone has signed: the signed PDF, kept, then sent to the signers and to whoever asked."""
    states = [
        records.signer_state(record["id"], number)
        for number in range(len(record["signers"]))
    ]
    pdf = stamp.stamped(record, states)
    store.save_document(
        records.FINAL + record["id"],
        {"pdf": base64.b64encode(pdf).decode(), "sha256": records.digest(pdf)},
    )
    record |= {"status": "done", "completed_at": records.now()}
    store.save_document(records.REQUEST + record["id"], record)
    for address in dict.fromkeys(
        [signer["email"] for signer in record["signers"]] + [record["by"]["email"]]
    ):
        mail.signed_copy(record, pdf, address)


@router.get("/{token}")
def read(token: Token) -> dict:
    return view(*found(token))


@router.get("/{token}/document")
def document(token: Token, request: Request) -> Response:
    """The PDF to read (the signed one once everyone has signed); the first opening is written in the certificate."""
    record, number = found(token)
    if record["status"] == "cancelled":
        raise HTTPException(410, "Cette demande de signature a été annulée.")
    state = records.signer_state(record["id"], number)
    if not state.get("viewed_at"):
        records.save_signer_state(
            record["id"], number, state | {"viewed_at": records.now()}
        )
    final = store.load_document(records.FINAL + record["id"])
    return Response(
        base64.b64decode(final["pdf"] if final else record["pdf"]),
        media_type="application/pdf",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/{token}")
def sign(token: Token, body: Signing, request: Request) -> dict:
    record, number = found(token)
    if record["status"] != "waiting":
        raise HTTPException(409, "Ce document ne peut plus être signé.")
    state = records.signer_state(record["id"], number)
    if state.get("signed_at"):
        raise HTTPException(409, "Vous avez déjà signé ce document.")
    if not body.consent:
        raise HTTPException(422, "Cochez la case pour donner votre accord.")
    try:
        if not body.signature.startswith(PNG_PREFIX):
            raise ValueError("not a PNG data URL")
        png = base64.b64decode(body.signature.removeprefix(PNG_PREFIX), validate=True)
        Image.open(BytesIO(png)).verify()
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as error:
        raise HTTPException(
            422, "La signature n’a pas pu être lue : recommencez."
        ) from error
    client = request.client.host if request.client else ""
    records.save_signer_state(
        record["id"],
        number,
        state
        | {
            "signed_at": records.now(),
            "ip": client,
            "agent": request.headers.get("user-agent", "")[:300],
            "png": base64.b64encode(png).decode(),
        },
    )
    everyone = all(
        records.signer_state(record["id"], other).get("signed_at")
        for other in range(len(record["signers"]))
    )
    if everyone and not store.load_document(records.FINAL + record["id"]):
        finish(record)
    return view(record, number)
