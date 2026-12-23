"""The e-mails of a signature request: the personal link to each signer, then the signed PDF to everyone."""

import logging
import os
from email.message import EmailMessage

from core import mailer
from fastapi import Request

from features.equipe import messages

log = logging.getLogger("marthe.documents")


def site_address(request: Request) -> str:
    """The public site (where the signing page is): the canonical domain in production, else this host without its space."""
    if domain := os.getenv("CANONICAL_DOMAIN"):
        return f"https://{domain}"
    host = request.url.hostname or "localhost"
    first, _, rest = host.partition(".")
    if first in {"equipe", "residents", "benevoles", "partenaires"} and rest:
        host = rest
    port = f":{request.url.port}" if request.url.port else ""
    return f"{request.url.scheme}://{host}{port}"


def send(mail: EmailMessage) -> bool:
    """True when the e-mail left; False (and a line in the log) when no mail service is set or it failed."""
    mail["From"] = messages.funding_from()
    mail["Reply-To"] = messages.contact_address()
    try:
        return mailer.deliver(mail)
    except Exception:  # the request stays valid: the team can give the link by hand
        log.exception("Signature e-mail not sent to %s", mail["To"])
        return False


def invitation(record: dict, signer: dict, link: str) -> bool:
    mail = EmailMessage()
    mail["To"] = signer["email"]
    mail["Subject"] = f"À signer : {record['title']}"
    note = f"\n\nSon message :\n{record['message']}" if record["message"] else ""
    mail.set_content(
        f"Bonjour {signer['name']},\n\n"
        f"{record['by']['name']}, de l’association Chez Marthe, vous invite à lire et à signer le document « {record['title']} ».{note}\n\n"
        f"Pour le lire et le signer :\n{link}\n\n"
        "Ce lien est personnel : merci de ne pas le transférer. Une fois que tout le monde a signé, chacun reçoit le document signé.\n\n"
        f"L’équipe de Chez Marthe\n{messages.contact_address()}"
    )
    return send(mail)


def signed_copy(record: dict, pdf: bytes, to: str) -> bool:
    mail = EmailMessage()
    mail["To"] = to
    mail["Subject"] = f"Document signé : {record['title']}"
    names = ", ".join(signer["name"] for signer in record["signers"])
    mail.set_content(
        f"Bonjour,\n\nLe document « {record['title']} » a été signé par {names}.\n"
        "Vous le trouverez en pièce jointe, avec à la dernière page le certificat de signature.\n\n"
        f"L’équipe de Chez Marthe\n{messages.contact_address()}"
    )
    name = (
        "".join(
            char if char.isalnum() or char in " -_" else "-" for char in record["title"]
        )[:80].strip()
        or "document"
    )
    mail.add_attachment(
        pdf, maintype="application", subtype="pdf", filename=f"{name} (signé).pdf"
    )
    return send(mail)
