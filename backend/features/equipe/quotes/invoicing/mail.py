"""A quote or an invoice e-mailed to the client with its PDF, with the team's text from the « Messages » page."""

import datetime as dt
import logging
from email.message import EmailMessage
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from features.equipe import messages
from features.public.confirmations import french_date

from .models import (
    TITLES,
    Document,
    Text,
    money,
    totals,
)
from .pdf import make_pdf

# ---------- Sending a quote or an invoice to the client, with its PDF ----------

log = logging.getLogger("marthe.modeles")
TEMPLATE_OF = {"devis": "quote", "facture": "invoice"}
Email = Annotated[str, Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class Sending(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    to: Email
    document: Document
    event: Text = ""  # the event's name and date, for the e-mail's text
    event_date: dt.date | None = None


def document_mail(kind: str, sending: Sending) -> EmailMessage:
    document = sending.document
    amounts = totals(document)
    values = {
        "nom": document.name,
        "numero": document.number,
        "montant": money(amounts["due"] if kind == "facture" else amounts["total"]),
        "evenement": sending.event or document.nature or TITLES[kind].lower(),
        "date_evenement": french_date(
            (sending.event_date or document.date).isoformat()
        ),
        "contact": messages.contact_address(),
    }
    subject, body = messages.current(TEMPLATE_OF[kind])
    mail = EmailMessage()
    mail["Subject"] = messages.render(subject, values)
    mail["From"] = messages.funding_from()
    mail["To"] = sending.to
    mail["Reply-To"] = messages.contact_address()
    mail.set_content(messages.render(body, values))
    name = f"{TITLES[kind].capitalize()} {document.number}".replace("/", "-")
    mail.add_attachment(
        make_pdf(kind, document),
        maintype="application",
        subtype="pdf",
        filename=f"{name}.pdf",
    )
    return mail
