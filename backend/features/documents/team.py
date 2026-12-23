"""The team's side of signatures: send a PDF to be signed, follow each request, get the signed PDF, send the links again, cancel."""

import base64
import binascii
from io import BytesIO
from typing import Annotated

from core import store
from fastapi import APIRouter, Depends, HTTPException, Path, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from features.accounts.models import User
from features.accounts.sessions import team_member

from . import mail, records

router = APIRouter(prefix="/api/documents/signatures")
Team = Annotated[User, Depends(team_member)]
RequestId = Annotated[str, Path(pattern=r"^[0-9a-f]{12}$")]
Email = Annotated[str, Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
MAX_PDF = 10 * 1024 * 1024


class Signer(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=120)
    email: Email


class Place(BaseModel):
    """Where one signer signs: page number (from 0) and a box in points from the top left corner of that page."""

    signer: int = Field(ge=0, le=9)
    page: int = Field(ge=0, le=999)
    x: float = Field(ge=0, le=5000)
    y: float = Field(ge=0, le=5000)
    w: float = Field(gt=4, le=2000)
    h: float = Field(gt=4, le=2000)


class NewRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    message: str = Field(default="", max_length=2000)
    # The team account is shared: the profile chosen in the browser, shown as the sender (else the account's name).
    sender: str = Field(default="", max_length=120)
    pdf: str = Field(max_length=MAX_PDF * 4 // 3 + 8)
    signers: list[Signer] = Field(min_length=1, max_length=10)
    fields: list[Place] = Field(min_length=1, max_length=80)


def checked(body: NewRequest) -> tuple[bytes, int]:
    """The PDF and its number of pages; every field on an existing page and every signer with at least one field."""
    try:
        pdf = base64.b64decode(body.pdf, validate=True)
        pages = len(PdfReader(BytesIO(pdf)).pages)
    except (binascii.Error, ValueError, PdfReadError) as error:
        raise HTTPException(422, "Le PDF n’a pas pu être lu.") from error
    if any(
        field.page >= pages or field.signer >= len(body.signers)
        for field in body.fields
    ):
        raise HTTPException(
            422,
            "Une signature est placée sur une page ou pour une personne qui n’existe pas.",
        )
    if {field.signer for field in body.fields} != set(range(len(body.signers))):
        raise HTTPException(
            422, "Chaque personne doit avoir au moins un endroit où signer."
        )
    return pdf, pages


def summary(record: dict) -> dict:
    states = [
        records.signer_state(record["id"], number)
        for number in range(len(record["signers"]))
    ]
    keep = ("id", "title", "created_at", "by", "status", "completed_at")
    return {key: record.get(key) for key in keep} | {
        "signers": [
            signer
            | {"viewed_at": state.get("viewed_at"), "signed_at": state.get("signed_at")}
            for signer, state in zip(record["signers"], states)
        ],
    }


def invite(record: dict, request: Request, who: list[int]) -> list[dict]:
    """New personal links for these signers, by e-mail; the links that could not be sent come back for the team to pass on."""
    site, unsent = mail.site_address(request), []
    for number in who:
        link = f"{site}/signer/{records.new_link(record['id'], number)}"
        if not mail.invitation(record, record["signers"][number], link):
            unsent.append({"name": record["signers"][number]["name"], "link": link})
    return unsent


def found(request_id: str) -> dict:
    record = store.load_document(records.REQUEST + request_id)
    if not record:
        raise HTTPException(404, "Demande de signature introuvable.")
    return record


@router.get("")
def list_requests(user: Team) -> list[dict]:
    return sorted(
        (summary(store.load_document(key)) for key in store.list_keys(records.REQUEST)),
        key=lambda item: item["created_at"],
        reverse=True,
    )


@router.post("")
def send_request(body: NewRequest, request: Request, user: Team) -> dict:
    pdf, pages = checked(body)
    record = records.create(
        body.title,
        body.message,
        pdf,
        pages,
        [signer.model_dump() for signer in body.signers],
        [field.model_dump() for field in body.fields],
        {"name": body.sender or user.name, "email": user.email},
    )
    return summary(record) | {
        "unsent": invite(record, request, list(range(len(body.signers))))
    }


@router.get("/{request_id}/document")
def document(request_id: RequestId, user: Team) -> Response:
    record = found(request_id)
    final = store.load_document(records.FINAL + request_id)
    pdf = base64.b64decode(final["pdf"] if final else record["pdf"])
    name = f"document-{request_id}-{'signe' if final else 'a-signer'}.pdf"
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.post("/{request_id}/relance")
def remind(request_id: RequestId, request: Request, user: Team) -> dict:
    """New links (the old ones stop working) for those who have not signed yet."""
    record = found(request_id)
    if record["status"] != "waiting":
        raise HTTPException(409, "Cette demande n’attend plus de signature.")
    waiting = [
        number
        for number in range(len(record["signers"]))
        if not records.signer_state(request_id, number).get("signed_at")
    ]
    return summary(record) | {"unsent": invite(record, request, waiting)}


@router.post("/{request_id}/annuler")
def cancel(request_id: RequestId, user: Team) -> dict:
    record = found(request_id)
    if record["status"] != "waiting":
        raise HTTPException(409, "Cette demande n’attend plus de signature.")
    record["status"] = "cancelled"
    store.save_document(records.REQUEST + request_id, record)
    for key in store.list_keys(records.TOKEN):
        if store.load_document(key).get("id") == request_id:
            store.delete_document(key)
    return summary(record)
