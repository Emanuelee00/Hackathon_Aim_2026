import os
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Thread

from core.ai import AI_ENABLED, warm_up
from core.ai import router as ai_router
from core.db import migrate
from core.demo import DEMO_MODE
from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from features.accounts.routes import router as accounts_router
from features.agenda import router as agenda_router
from features.agents.routes import router as agents_router
from features.documents import convert_router
from features.documents import public_router as signature_router
from features.documents import router as documents_router
from features.equipe.bilans import router as bilans_router
from features.equipe.funding.reminders import start_daily as start_reminders
from features.equipe.funding.routes import router as funding_router
from features.equipe.impact import router as impact_router
from features.equipe.messages import router as messages_router
from features.equipe.opportunities import router as matching_router
from features.equipe.profiles import router as profils_router
from features.equipe.prospection import router as prospection_router
from features.equipe.quotes.clients import router as clients_router
from features.equipe.quotes.editor import router as editor_router
from features.equipe.quotes.history import router as history_router
from features.equipe.quotes.invoicing import router as invoicing_router
from features.equipe.site import router as espaces_router
from features.equipe.site import site_router
from features.public.forms import router as forms_router
from features.public.qr import router as qr_router
from features.residents.employment.routes import router as employment_router
from features.sharing.routes import router as sharing_router
from starlette.exceptions import HTTPException


@asynccontextmanager
async def lifespan(app: FastAPI):
    migrate()
    start_reminders()
    if AI_ENABLED and not DEMO_MODE:
        Thread(target=warm_up, daemon=True).start()
    yield


app = FastAPI(title="Marthe", version="0.1.0", lifespan=lifespan)
app.include_router(ai_router)
app.include_router(agenda_router)
app.include_router(matching_router)
app.include_router(employment_router)
app.include_router(sharing_router)
app.include_router(forms_router)
app.include_router(qr_router)
app.include_router(accounts_router)
app.include_router(agents_router)
app.include_router(funding_router)
app.include_router(prospection_router)
app.include_router(messages_router)
app.include_router(history_router)
app.include_router(clients_router)
app.include_router(invoicing_router)
app.include_router(editor_router)
app.include_router(espaces_router)
app.include_router(documents_router)
app.include_router(convert_router)
app.include_router(signature_router)
app.include_router(site_router)
app.include_router(bilans_router)
app.include_router(impact_router)
app.include_router(profils_router)


# In production every visitor ends up on CANONICAL_DOMAIN: www.<domain> and the
# old domains in OLD_DOMAINS (same subdomain kept) are redirected there.
CANONICAL_DOMAIN = os.getenv("CANONICAL_DOMAIN") or ""
OLD_DOMAINS = [d for d in (os.getenv("OLD_DOMAINS") or "").split(",") if d]


def canonical_host(host: str) -> str | None:
    """Host to redirect to, or None when the request is already canonical."""
    if not CANONICAL_DOMAIN:
        return None
    if host == f"www.{CANONICAL_DOMAIN}":
        return CANONICAL_DOMAIN
    for old in OLD_DOMAINS:
        if host in (old, f"www.{old}"):
            return CANONICAL_DOMAIN
        if host.endswith(f".{old}"):
            return host.removesuffix(old) + CANONICAL_DOMAIN
    return None


@app.middleware("http")
async def redirect_to_canonical(request: Request, call_next):
    host = request.url.hostname or ""
    # The bilan used to be the subdomain bilan.<domain>; it is now the page
    # /bilan of the site. Old links and QR codes keep working, ?event= included.
    if host.startswith("bilan."):
        site = host.removeprefix("bilan.")
        canonical = canonical_host(site)
        url = request.url.replace(hostname=canonical or site, path="/bilan")
        if canonical:
            url = url.replace(scheme="https", port=None)
        return RedirectResponse(str(url), status_code=301)
    target = canonical_host(host)
    if target:
        url = request.url.replace(scheme="https", hostname=target, port=None)
        # 308 keeps the method and body of POST requests.
        status = 301 if request.method in ("GET", "HEAD") else 308
        return RedirectResponse(str(url), status_code=status)
    return await call_next(request)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


SITE_PAGES = {
    "contact",
    "mentions-legales",
    "politique-de-confidentialite",
    "connexion",
    "equipe",
    "on-parle-de-nous",
    "bilan",
    "chapelle",
}
# Addresses of the previous site (Odoo) that have a page here.
OLD_PAGES = {"contactus": "/contact", "privacy": "/politique-de-confidentialite"}


# The React build (npm run build), at the repo root next to backend/.
FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"


class Frontend(StaticFiles):
    """Never answers 304 for HTML pages.

    After a rebuild index.html can keep its size and date, so its ETag would not
    change: browsers (or a caching proxy) would reuse an old page that
    points to deleted bundles and show a blank screen.
    """

    def file_response(self, *args, **kwargs) -> Response:
        response = super().file_response(*args, **kwargs)
        if response.headers.get("content-type", "").startswith("text/html"):
            response.headers["cache-control"] = "no-store"
            # Without validators no proxy can answer 304 with a stale page.
            del response.headers["etag"]
            del response.headers["last-modified"]
        return response

    async def get_response(self, path: str, scope) -> Response:
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404 or path.startswith("api"):
                raise
            # React shows these pages from the address (see main.jsx).
            # /signer/<link>: the page where someone outside signs a document.
            if path in SITE_PAGES or path.startswith("signer/"):
                return await super().get_response("index.html", scope)
            # Other old links (e.g. pages of the previous site) land on the
            # matching page, or on the home page instead of a 404.
            return RedirectResponse(OLD_PAGES.get(path, "/"), status_code=301)

    def is_not_modified(self, response_headers, request_headers) -> bool:
        if response_headers.get("content-type", "").startswith("text/html"):
            return False
        return super().is_not_modified(response_headers, request_headers)


# Use the same build directory locally and in the deployed Python bundle.
app.mount(
    "/",
    Frontend(
        directory=FRONTEND_DIST,
        html=True,
        check_dir=False,
    ),
    name="frontend",
)
