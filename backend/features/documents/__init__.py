"""Documents: PDFs the team sends to be signed by people outside (the editing itself stays in the browser)."""

from .public import router as public_router
from .team import router

__all__ = ["public_router", "router"]
