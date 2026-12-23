"""« Factures et devis »: the team fills in a quote or an invoice on the site, then downloads it in Word (to adjust) or PDF.

The Word file is the association's own template (templates/trame-*.docx) with its <<fields>> replaced, so the layout stays the same.
The PDF is drawn here as the same page. Totals are always computed on the server. The documents themselves are kept with their event
(the « Comptabilité » window, in the events of the store); here are kept the price list (the rates to click) and the last number used
for each kind and year, shared by the whole team. A quote or an invoice can also be e-mailed to the client with its PDF attached.
"""

import datetime as dt
from urllib.parse import quote

from core import mailer, store
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from .docx import fill_docx
from .mail import Drafting, Sending, document_mail, draft, log
from .models import (
    FORMATS,
    TITLES,
    Document,
    PriceList,
    Team,
    Text,
)
from .numbers import next_number, record_number, this_year
from .pdf import make_pdf

router = APIRouter(prefix="/api/modeles")
PRICE_KEY = "price_list"


@router.post("/{kind}.{extension}")
def download(kind: str, extension: str, document: Document, user: Team) -> Response:
    """The quote or invoice filled in on the page, as a Word or PDF file to download."""
    if kind not in TITLES or extension not in FORMATS:
        raise HTTPException(404, "Modèle introuvable.")
    content = (fill_docx if extension == "docx" else make_pdf)(kind, document)
    record_number(kind, document.number)
    name = f"{TITLES[kind].capitalize()} {document.number}".replace("/", "-")
    return Response(
        content,
        media_type=FORMATS[extension],
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}.{extension}"
        },
    )


def check_kind(kind: str) -> None:
    if kind not in TITLES:
        raise HTTPException(404, "Modèle introuvable.")


class Used(BaseModel):
    number: Text = ""


@router.get("/numeros/{kind}")
def suggest_number(kind: str, user: Team) -> dict:
    """The next number of this year, without taking it."""
    check_kind(kind)
    return {"number": next_number(kind, this_year())}


@router.post("/numeros/{kind}")
def take_number(kind: str, used: Used, user: Team) -> dict:
    """With a number: records it as used. Without: takes the next one of this year (a new document of an event)."""
    check_kind(kind)
    number = used.number or next_number(kind, this_year())
    record_number(kind, number)
    return {"number": number, "next": next_number(kind, this_year())}


@router.post("/{kind}/message")
def message(kind: str, drafting: Drafting, user: Team) -> dict:
    """The e-mail as it would leave (subject, text, addresses), for the team to read and change before sending."""
    check_kind(kind)
    return draft(kind, drafting) | {"ready": mailer.configured()}


@router.post("/{kind}/envoyer")
def send(kind: str, sending: Sending, user: Team) -> dict:
    """E-mails the quote or the invoice to the client, as a PDF, with the team's text from the « Messages » page."""
    check_kind(kind)
    if not mailer.configured():
        raise HTTPException(
            503,
            "L’envoi des e-mails n’est pas encore branché : téléchargez le PDF et envoyez-le vous-même.",
        )
    try:
        mailer.deliver(document_mail(kind, sending))
    except Exception as problem:
        log.warning("%s %s not sent: %s", kind, sending.document.number, problem)
        raise HTTPException(
            502, "L’e-mail n’est pas parti. Réessayez dans un instant."
        ) from problem
    record_number(kind, sending.document.number)
    return {"sent": True, "to": sending.to, "at": dt.datetime.now(dt.UTC).isoformat()}


@router.get("/tarifs")
def read_prices(user: Team) -> dict:
    """The team's saved rates; null until they have changed the original ones (the page then shows its own)."""
    return {"groups": store.load_document(PRICE_KEY)}


@router.put("/tarifs")
def save_prices(prices: PriceList, user: Team) -> dict:
    groups = prices.model_dump()["groups"]
    store.save_document(PRICE_KEY, groups)
    return {"groups": groups}


@router.delete("/tarifs")
def reset_prices(user: Team) -> dict:
    store.save_document(PRICE_KEY, None)
    return {"groups": None}
