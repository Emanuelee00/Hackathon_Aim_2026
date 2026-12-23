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


class Drafting(BaseModel):
    """What the e-mail's text is made from: the document, and the event it is for (if any)."""

    model_config = ConfigDict(str_strip_whitespace=True)
    document: Document
    event: Text = ""  # the event's name and date, for the e-mail's text
    event_date: dt.date | None = None


class Sending(Drafting):
    to: Email
    # Written by the team in the sending window; empty: the text of the « Messages » page.
    subject: Annotated[str, Field(max_length=300)] = ""
    message: Annotated[str, Field(max_length=10000)] = ""
    # Where the client's answer goes. The e-mail itself always leaves from the site's address (MAIL_FROM): the mail service only
    # sends from the association's own domain, and another sender would look forged and land in spam.
    reply_to: Email | None = None


def draft(kind: str, drafting: Drafting) -> dict:
    """The subject and text the client would get, from the « Messages » page, and the addresses it leaves from and answers go to."""
    document = drafting.document
    amounts = totals(document)
    values = {
        "nom": document.name,
        "numero": document.number,
        "montant": money(amounts["due"] if kind == "facture" else amounts["total"]),
        "evenement": drafting.event or document.nature or TITLES[kind].lower(),
        "date_evenement": french_date(
            (drafting.event_date or document.date).isoformat()
        ),
        "contact": messages.contact_address(),
    }
    subject, body = messages.current(TEMPLATE_OF[kind])
    return {
        "subject": messages.render(subject, values),
        "message": messages.render(body, values),
        "from": messages.funding_from(),
        "reply_to": messages.contact_address(),
    }


def document_mail(kind: str, sending: Sending) -> EmailMessage:
    document = sending.document
    text = draft(kind, sending)
    mail = EmailMessage()
    mail["Subject"] = sending.subject or text["subject"]
    mail["From"] = text["from"]
    mail["To"] = sending.to
    mail["Reply-To"] = sending.reply_to or text["reply_to"]
    mail.set_content(sending.message or text["message"])
    name = f"{TITLES[kind].capitalize()} {document.number}".replace("/", "-")
    mail.add_attachment(
        make_pdf(kind, document),
        maintype="application",
        subtype="pdf",
        filename=f"{name}.pdf",
    )
    return mail
