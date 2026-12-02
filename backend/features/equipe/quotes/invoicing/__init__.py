"""Quotes and invoices: server-side totals (models), Word (docx) and PDF (pdf) rendering, numbering (numbers),
e-mail (mail), and the routes."""

from .mail import Sending, document_mail
from .models import FOLDER, FORMATS, ISSUER, Document, Team, heading, money, totals
from .numbers import NUMBER, last_numbers, record_number, this_year
from .pdf import GREY, VIOLET, make_pdf
from .routes import router

__all__ = [
    "FOLDER",
    "FORMATS",
    "GREY",
    "ISSUER",
    "NUMBER",
    "VIOLET",
    "Document",
    "Sending",
    "Team",
    "document_mail",
    "heading",
    "last_numbers",
    "make_pdf",
    "money",
    "record_number",
    "router",
    "this_year",
    "totals",
]
