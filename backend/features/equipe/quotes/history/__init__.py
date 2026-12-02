"""The history of the invoices issued (and credit notes): imported from the team's « Facturation » workbook, or added
when an invoice is downloaded; payments to collect, and an Excel file for the accountant."""

from .routes import router

__all__ = ["router"]
