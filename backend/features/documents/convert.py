"""Office files to PDF with LibreOffice, for the team: the PDF then opens in the browser editor like any other.

LibreOffice runs headless, once per file, in a fresh temporary folder with its own profile (two conversions at the same time would
otherwise share one profile and the second would fail). Macros stay off: LibreOffice's default, and nothing here turns them on.
Without LibreOffice (a dev computer), the route says so instead of failing.
"""

import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response

from features.accounts.models import User
from features.accounts.sessions import team_member

router = APIRouter(prefix="/api/documents/convertir")
Team = Annotated[User, Depends(team_member)]
FORMATS = {
    ".doc",
    ".docx",
    ".odt",
    ".rtf",
    ".txt",
    ".xls",
    ".xlsx",
    ".ods",
    ".csv",
    ".ppt",
    ".pptx",
    ".odp",
}
MAX_SIZE = 20 * 1024 * 1024
TIMEOUT = 90


def office() -> str | None:
    return shutil.which("soffice") or shutil.which("libreoffice")


def to_pdf(data: bytes, suffix: str) -> bytes:
    program = office()
    if not program:
        raise HTTPException(
            503, "La conversion en PDF n’est pas installée sur ce serveur."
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
            "pdf",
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
        result = work / "out" / "document.pdf"
        if not result.exists():
            raise HTTPException(
                422,
                "Ce fichier n’a pas pu être converti en PDF. Est-il abîmé ou protégé par un mot de passe ?",
            )
        return result.read_bytes()


@router.post("")
def convert(file: Annotated[UploadFile, File()], user: Team) -> Response:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in FORMATS:
        raise HTTPException(
            415,
            "Formats acceptés : Word, LibreOffice, Excel, PowerPoint, RTF, texte ou CSV.",
        )
    data = file.file.read(MAX_SIZE + 1)
    if len(data) > MAX_SIZE:
        raise HTTPException(413, "Le fichier dépasse 20 Mo.")
    return Response(to_pdf(data, suffix), media_type="application/pdf")
