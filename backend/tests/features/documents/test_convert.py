import stat

import pytest
from features.documents import convert_router

# A stand-in for LibreOffice: writes out/document.pdf like `soffice --convert-to pdf --outdir out`, or nothing for a "broken" file.
FAKE_OFFICE = """#!/bin/sh
for last; do :; done
out=""; target=""; previous=""
for argument; do
  [ "$previous" = "--outdir" ] && out="$argument"
  [ "$previous" = "--convert-to" ] && target="${argument%%:*}"
  previous="$argument"
done
grep -q abime "$last" && exit 1
mkdir -p "$out" && printf '%%PDF-1.4 converted to %s' "$target" > "$out/document.$target"
"""


@pytest.fixture
def team(client_as):
    client = client_as("equipe")
    client.app.include_router(convert_router)
    return client


@pytest.fixture
def office(tmp_path, monkeypatch):
    program = tmp_path / "soffice"
    program.write_text(FAKE_OFFICE)
    program.chmod(program.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv(
        "PATH", f"{tmp_path}:/usr/bin:/bin"
    )  # found first; the shell tools it uses stay reachable


def send(client, name: str, data: bytes = b"Bonjour"):
    return client.post("/api/documents/convertir", files={"file": (name, data)})


def test_an_office_file_becomes_a_pdf(team, office):
    response = send(team, "Convention.docx")
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")


def test_office_files_change_format_within_their_kind(team, office):
    response = team.post(
        "/api/documents/convertir",
        files={"file": ("Budget.xlsx", b"x")},
        data={"vers": "ods"},
    )
    assert response.content.endswith(b"converted to ods")
    assert "opendocument.spreadsheet" in response.headers["content-type"]
    # A spreadsheet cannot become a Word file.
    assert (
        team.post(
            "/api/documents/convertir",
            files={"file": ("Budget.xlsx", b"x")},
            data={"vers": "docx"},
        ).status_code
        == 422
    )


def test_unknown_formats_broken_files_and_outsiders_are_refused(
    team, office, client_as
):
    assert send(team, "photo.exe").status_code == 415
    assert send(team, "abime.odt", b"abime").status_code == 422
    outsider = client_as(None)
    outsider.app.include_router(convert_router)
    assert send(outsider, "Convention.docx").status_code in (401, 403)


def test_without_libreoffice_the_team_is_told(team, tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path))
    response = send(team, "Convention.docx")
    assert response.status_code == 503
    assert "ne se convertissent pas sur ce serveur" in response.json()["detail"]


def test_the_page_knows_whether_office_files_can_be_converted(
    team, tmp_path, monkeypatch
):
    monkeypatch.setenv("PATH", str(tmp_path / "nothing"))
    assert team.get("/api/documents/convertir").json() == {"office": False}


def test_with_libreoffice_the_page_offers_office_files(team, office):
    assert team.get("/api/documents/convertir").json() == {"office": True}
