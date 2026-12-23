"""Conversions done on the server, for the team: office files with LibreOffice (to PDF or to another office format), and from a PDF
(Word, Excel, lighter, password: pdf_tools.py). What the browser can do alone (PDF to pictures or text, merging…) stays there.

LibreOffice runs headless, once per file, in a fresh temporary folder with its own profile (two conversions at the same time would
otherwise share one profile and the second would fail). Macros stay off: LibreOffice's default, and nothing here turns them on.
Without LibreOffice (a dev computer), the route says so instead of failing.
"""

import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from features.accounts.models import User
from features.accounts.sessions import team_member

from . import pdf_tools

router = APIRouter(prefix="/api/documents/convertir")
Team = Annotated[User, Depends(team_member)]
MAX_SIZE = 30 * 1024 * 1024
TIMEOUT = 90

# LibreOffice's export filter for each target (« csv » in UTF-8 with commas, « txt » in UTF-8).
FILTERS = {
    "pdf": "pdf",
    "docx": "docx:MS Word 2007 XML",
    "odt": "odt",
    "rtf": "rtf",
    "txt": "txt:Text (encoded):UTF8",
    "xlsx": "xlsx:Calc MS Excel 2007 XML",
    "ods": "ods",
    "csv": "csv:Text - txt - csv (StarCalc):44,34,76",
    "pptx": "pptx:Impress MS PowerPoint 2007 XML",
    "odp": "odp",
}
TEXT = {".doc", ".docx", ".odt", ".rtf", ".txt"}
SHEETS = {".xls", ".xlsx", ".ods", ".csv"}
SLIDES = {".ppt", ".pptx", ".odp"}
# What each kind of file can become; the PDF targets other than Word and Excel keep the PDF format.
TARGETS = {
    **dict.fromkeys(TEXT, frozenset({"pdf", "docx", "odt", "rtf", "txt"})),
    **dict.fromkeys(SHEETS, frozenset({"pdf", "xlsx", "ods", "csv"})),
    **dict.fromkeys(SLIDES, frozenset({"pdf", "pptx", "odp"})),
    ".pdf": frozenset({"docx", "xlsx", "leger", "protege", "ouvert"}),
}
TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "odt": "application/vnd.oasis.opendocument.text",
    "rtf": "application/rtf",
    "txt": "text/plain; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "ods": "application/vnd.oasis.opendocument.spreadsheet",
    "csv": "text/csv; charset=utf-8",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "odp": "application/vnd.oasis.opendocument.presentation",
}


def office() -> str | None:
    return shutil.which("soffice") or shutil.which("libreoffice")


def with_office(data: bytes, suffix: str, target: str) -> bytes:
    program = office()
    if not program:
        raise HTTPException(
            503,
            "Les fichiers Word, Excel et PowerPoint ne se convertissent pas sur ce serveur : enregistrez-le en PDF "
            "depuis Word, Excel ou PowerPoint (Fichier › Enregistrer sous › PDF), puis ouvrez le PDF ici.",
        )
    with tempfile.TemporaryDirectory(prefix="marthe-convert-") as folder:
        work = Path(folder)
        source = work / f"document{suffix}"
        source.write_bytes(data)
        command = [
            program,
            f"-env:UserInstallation={(work / 'profile').as_uri()}",
            "--headless",
            "--norestore",
            "--convert-to",
            FILTERS[target],
            "--outdir",
            str(work / "out"),
            str(source),
        ]
        try:
            subprocess.run(command, capture_output=True, timeout=TIMEOUT, check=False)
        except subprocess.TimeoutExpired as error:
            raise HTTPException(
                504,
                "La conversion a pris trop de temps. Essayez avec un fichier plus léger.",
            ) from error
        result = work / "out" / f"document.{target}"
        if not result.exists():
            raise HTTPException(
                422,
                "Ce fichier n’a pas pu être converti. Est-il abîmé ou protégé par un mot de passe ?",
            )
        return result.read_bytes()


def to_pdf(data: bytes, suffix: str) -> bytes:
    return with_office(data, suffix, "pdf")


def converted(
    data: bytes, suffix: str, target: str, password: str
) -> tuple[bytes, str]:
    if suffix != ".pdf":
        return with_office(data, suffix, target), TYPES[target]
    tools = {
        "docx": lambda: pdf_tools.pdf_to_word(data),
        "xlsx": lambda: pdf_tools.pdf_to_excel(data),
        "leger": lambda: pdf_tools.lighter(data),
        "protege": lambda: pdf_tools.protect(data, password),
        "ouvert": lambda: pdf_tools.unlock(data, password),
    }
    return tools[target](), TYPES.get(target, TYPES["pdf"])


@router.get("")
def available(user: Team) -> dict:
    """Whether Word, Excel and PowerPoint files can be converted here (LibreOffice is optional: not in the image today)."""
    return {"office": office() is not None}


@router.post("")
def convert(
    file: Annotated[UploadFile, File()],
    user: Team,
    vers: Annotated[str, Form(max_length=10)] = "pdf",
    mot_de_passe: Annotated[str, Form(max_length=200)] = "",
) -> Response:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in TARGETS:
        raise HTTPException(
            415,
            "Formats acceptés : PDF, Word, LibreOffice, Excel, PowerPoint, RTF, texte ou CSV.",
        )
    if vers not in TARGETS[suffix]:
        raise HTTPException(
            422, "Cette conversion n’est pas possible pour ce type de fichier."
        )
    data = file.file.read(MAX_SIZE + 1)
    if len(data) > MAX_SIZE:
        raise HTTPException(413, "Le fichier dépasse 30 Mo.")
    if suffix[1:] == vers:
        return Response(data, media_type=TYPES[vers])
    content, media_type = converted(data, suffix, vers, mot_de_passe)
    return Response(content, media_type=media_type)
