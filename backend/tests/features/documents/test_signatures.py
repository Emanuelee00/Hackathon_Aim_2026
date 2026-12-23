import base64
from io import BytesIO

import pytest
from core import mailer
from features.documents import public_router, router
from fpdf import FPDF
from PIL import Image
from pypdf import PdfReader


def a_pdf(pages: int = 2) -> str:
    pdf = FPDF(unit="pt", format=(595, 842))
    pdf.set_font("helvetica", size=14)
    for number in range(pages):
        pdf.add_page()
        pdf.text(60, 80, f"Convention page {number + 1}")
    return base64.b64encode(bytes(pdf.output())).decode()


def a_signature() -> str:
    out = BytesIO()
    Image.new("RGBA", (120, 40), (20, 20, 40, 255)).save(out, "PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


REQUEST = {
    "title": "Convention de mise à disposition",
    "message": "Merci de signer avant vendredi.",
    "pdf": a_pdf(),
    "signers": [
        {"name": "Marie Dupont", "email": "marie@exemple.fr"},
        {"name": "Benenova", "email": "asso@exemple.fr"},
    ],
    "fields": [
        {"signer": 0, "page": 1, "x": 60, "y": 600, "w": 150, "h": 50},
        {"signer": 1, "page": 1, "x": 320, "y": 600, "w": 150, "h": 50},
    ],
}


@pytest.fixture
def clients(client_as):
    team, outsider = client_as("equipe"), client_as(None)
    for client in (team, outsider):
        client.app.include_router(router)
        client.app.include_router(public_router)
    return team, outsider


@pytest.fixture
def sent(monkeypatch):
    """E-mails that would leave; without a mail service the links come back to the team instead."""
    mails = []
    monkeypatch.setattr(mailer, "deliver", lambda mail: mails.append(mail) or True)
    return mails


def token_of(link: str) -> str:
    return link.rsplit("/signer/", 1)[1]


def test_only_the_team_sends_and_sees_requests(clients):
    team, outsider = clients
    assert outsider.get("/api/documents/signatures").status_code in (401, 403)
    assert outsider.post("/api/documents/signatures", json=REQUEST).status_code in (
        401,
        403,
    )
    created = team.post(
        "/api/documents/signatures", json=REQUEST | {"sender": "Véronique"}
    ).json()
    assert (
        created["by"]["name"] == "Véronique"
    )  # the profile chosen on the shared team account
    assert created["status"] == "waiting"
    # No mail service in the tests: each personal link comes back for the team to pass on.
    assert [item["name"] for item in created["unsent"]] == ["Marie Dupont", "Benenova"]
    assert [item["title"] for item in team.get("/api/documents/signatures").json()] == [
        REQUEST["title"]
    ]


def test_a_request_needs_a_place_for_everyone_on_existing_pages(clients):
    team, _ = clients
    off_the_pdf = REQUEST | {
        "fields": [{**REQUEST["fields"][0], "page": 5}, REQUEST["fields"][1]]
    }
    assert team.post("/api/documents/signatures", json=off_the_pdf).status_code == 422
    nobody_for_benenova = REQUEST | {"fields": REQUEST["fields"][:1]}
    assert (
        team.post("/api/documents/signatures", json=nobody_for_benenova).status_code
        == 422
    )
    assert (
        team.post(
            "/api/documents/signatures",
            json=REQUEST | {"pdf": base64.b64encode(b"pas un pdf").decode()},
        ).status_code
        == 422
    )


def test_each_signer_signs_once_with_consent_then_everyone_gets_the_signed_pdf(
    clients, sent
):
    team, outsider = clients
    created = team.post("/api/documents/signatures", json=REQUEST).json()
    assert created["unsent"] == []
    invitations = [mail for mail in sent if mail["Subject"].startswith("À signer")]
    assert [mail["To"] for mail in invitations] == [
        "marie@exemple.fr",
        "asso@exemple.fr",
    ]
    links = [
        mail.get_body(("plain",)).get_content().split("/signer/")[1].split()[0]
        for mail in invitations
    ]

    shown = outsider.get(f"/api/signature/{links[0]}").json()
    assert (
        shown["name"] == "Marie Dupont"
        and shown["fields"] == [REQUEST["fields"][0]]
        and not shown["signed"]
    )
    assert outsider.get(f"/api/signature/{links[0]}/document").content.startswith(
        b"%PDF"
    )
    assert (
        outsider.post(
            f"/api/signature/{links[0]}",
            json={"signature": a_signature(), "consent": False},
        ).status_code
        == 422
    )
    assert (
        outsider.post(
            f"/api/signature/{links[0]}",
            json={"signature": "data:image/png;base64,AAAA", "consent": True},
        ).status_code
        == 422
    )
    assert outsider.post(
        f"/api/signature/{links[0]}", json={"signature": a_signature(), "consent": True}
    ).json()["signed"]
    assert (
        outsider.post(
            f"/api/signature/{links[0]}",
            json={"signature": a_signature(), "consent": True},
        ).status_code
        == 409
    )
    assert team.get("/api/documents/signatures").json()[0]["status"] == "waiting"

    outsider.post(
        f"/api/signature/{links[1]}", json={"signature": a_signature(), "consent": True}
    )
    summary = team.get("/api/documents/signatures").json()[0]
    assert summary["status"] == "done"
    assert all(signer["signed_at"] for signer in summary["signers"])
    assert summary["signers"][0]["viewed_at"] and not summary["signers"][1]["viewed_at"]

    signed = PdfReader(
        BytesIO(team.get(f"/api/documents/signatures/{created['id']}/document").content)
    )
    assert len(signed.pages) == 3  # the two pages, then the certificate
    certificate = signed.pages[-1].extract_text()
    assert (
        "Certificat de signature" in certificate
        and "Marie Dupont" in certificate
        and "Benenova" in certificate
    )
    copies = [mail for mail in sent if mail["Subject"].startswith("Document signé")]
    assert sorted(mail["To"] for mail in copies) == [
        "asso@exemple.fr",
        "coord@marthe.fr",
        "marie@exemple.fr",
    ]
    assert all(
        next(mail.iter_attachments()).get_content().startswith(b"%PDF")
        for mail in copies
    )


def test_a_new_link_replaces_the_old_one_and_cancelling_closes_them(clients):
    team, outsider = clients
    created = team.post("/api/documents/signatures", json=REQUEST).json()
    old = token_of(created["unsent"][0]["link"])
    again = team.post(f"/api/documents/signatures/{created['id']}/relance").json()
    new = token_of(again["unsent"][0]["link"])
    assert outsider.get(f"/api/signature/{old}").status_code == 404
    assert outsider.get(f"/api/signature/{new}").status_code == 200
    assert (
        team.post(f"/api/documents/signatures/{created['id']}/annuler").json()["status"]
        == "cancelled"
    )
    assert outsider.get(f"/api/signature/{new}").status_code == 404
    assert outsider.get("/api/signature/" + "x" * 43).status_code == 404
