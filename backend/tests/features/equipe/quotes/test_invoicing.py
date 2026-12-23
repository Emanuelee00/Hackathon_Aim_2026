import base64
import io
import json
import re
import zipfile

from core import mailer
from features.equipe.quotes import invoicing as modeles

BODY = {
    "number": "2026-014",
    "date": "2026-11-10",
    "name": "Association Soleil & Co",
    "address": "12 rue des Lilas",
    "postal_code": "13001",
    "city": "Marseille",
    "nature": "Location de la Chapelle",
    "lines": [
        {"designation": "Chapelle, soirée", "quantity": 2, "unit_price": 150},
        {"designation": "Ménage", "quantity": 1, "unit_price": 40.5},
    ],
    "deposit": 100,
}


def teams(client_as):
    clients = client_as("equipe"), client_as("residents"), client_as(None)
    for client in clients:
        client.app.include_router(modeles.router)
    return clients


def test_totals_are_computed_by_the_server():
    totals = modeles.totals(modeles.Document(**BODY))
    assert totals["rows"] == [30000, 4050]
    assert (totals["total"], totals["deposit"], totals["due"]) == (34050, 10000, 24050)
    assert modeles.money(123456) == "1 234,56 €"


def test_quote_and_invoice_in_word_are_the_template_with_fields_replaced(client_as):
    team, _, _ = teams(client_as)
    for kind in ("devis", "facture"):
        answer = team.post(f"/api/modeles/{kind}.docx", json=BODY)
        assert answer.status_code == 200
        xml = (
            zipfile.ZipFile(io.BytesIO(answer.content))
            .read("word/document.xml")
            .decode()
        )
        assert "&lt;&lt;" not in xml  # no field left to fill
        for text in (
            "2026-014",
            "10/11/2026",
            "Soleil &amp; Co",
            "Chapelle, soirée",
            "Ménage",
            "13001 Marseille",
        ):
            assert text in xml
        assert "340,50" in xml
    assert "240,50" in xml  # invoice: total minus the deposit


def test_pdf_is_a_pdf(client_as):
    team, _, _ = teams(client_as)
    for kind in ("devis", "facture"):
        answer = team.post(f"/api/modeles/{kind}.pdf", json=BODY)
        assert answer.status_code == 200
        assert answer.content.startswith(b"%PDF")
        assert "attachment" in answer.headers["content-disposition"]


def test_only_the_team_can_create_and_the_input_is_checked(client_as):
    team, resident, anonymous = teams(client_as)
    assert resident.post("/api/modeles/devis.pdf", json=BODY).status_code == 403
    assert anonymous.post("/api/modeles/devis.pdf", json=BODY).status_code == 401
    assert team.post("/api/modeles/contrat.pdf", json=BODY).status_code == 404
    assert team.post("/api/modeles/devis.exe", json=BODY).status_code == 404
    assert (
        team.post("/api/modeles/devis.pdf", json={**BODY, "lines": []}).status_code
        == 422
    )
    negative = [{"designation": "x", "quantity": 1, "unit_price": -5}]
    assert (
        team.post(
            "/api/modeles/devis.pdf", json={**BODY, "lines": negative}
        ).status_code
        == 422
    )


PRICES = {
    "groups": [
        {
            "id": "chapelle",
            "name": "La Chapelle",
            "items": [{"id": "chapelle-1", "name": "Demi-journée", "price": 150}],
        },
        {
            "id": "autres",
            "name": "Autres",
            "items": [{"id": "menage", "name": "Ménage", "price": 40.5}],
        },
    ]
}


def test_price_list_is_saved_read_and_reset_by_the_team(client_as):
    team, resident, anonymous = teams(client_as)
    assert team.get("/api/modeles/tarifs").json() == {"groups": None}
    saved = team.put("/api/modeles/tarifs", json=PRICES)
    assert saved.status_code == 200
    assert (
        team.get("/api/modeles/tarifs").json()["groups"][1]["items"][0]["price"] == 40.5
    )
    assert team.delete("/api/modeles/tarifs").json() == {"groups": None}
    assert team.get("/api/modeles/tarifs").json() == {"groups": None}
    for client, code in ((resident, 403), (anonymous, 401)):
        assert client.get("/api/modeles/tarifs").status_code == code
        assert client.put("/api/modeles/tarifs", json=PRICES).status_code == code
        assert client.delete("/api/modeles/tarifs").status_code == code


def test_price_list_is_checked(client_as):
    team, _, _ = teams(client_as)
    bad_price = {
        "groups": [
            {"id": "a", "name": "A", "items": [{"id": "x", "name": "Y", "price": -1}]}
        ]
    }
    assert team.put("/api/modeles/tarifs", json=bad_price).status_code == 422
    bad_id = {"groups": [{"id": "a b", "name": "A", "items": []}]}
    assert team.put("/api/modeles/tarifs", json=bad_id).status_code == 422
    empty_name = {"groups": [{"id": "a", "name": "", "items": []}]}
    assert team.put("/api/modeles/tarifs", json=empty_name).status_code == 422


def test_numbers_are_shared_by_the_team_and_follow_the_last_one_used(client_as):
    team, resident, _ = teams(client_as)
    year = modeles.this_year()
    assert team.get("/api/modeles/numeros/devis").json() == {"number": f"DE-{year}-001"}
    taken = team.post("/api/modeles/numeros/devis", json={}).json()
    assert taken == {"number": f"DE-{year}-001", "next": f"DE-{year}-002"}
    # A number typed by hand (here a higher one) moves the counter; invoices count apart.
    team.post("/api/modeles/numeros/devis", json={"number": f"{year}-010"})
    assert team.get("/api/modeles/numeros/devis").json()["number"] == f"DE-{year}-011"
    assert team.get("/api/modeles/numeros/facture").json()["number"] == f"FA-{year}-001"
    # A downloaded document counts as used too.
    team.post("/api/modeles/facture.pdf", json={**BODY, "number": f"{year}-004"})
    assert team.get("/api/modeles/numeros/facture").json()["number"] == f"FA-{year}-005"
    assert resident.get("/api/modeles/numeros/devis").status_code == 403
    assert team.get("/api/modeles/numeros/contrat").status_code == 404


def test_pdf_is_one_page_like_the_template_and_long_lists_go_on(client_as):
    for kind in ("devis", "facture"):
        pdf = modeles.make_pdf(kind, modeles.Document(**BODY))
        assert len(re.findall(rb"/Type\s*/Page\b", pdf)) == 1
        many = {**BODY, "lines": [BODY["lines"][0]] * 30}
        assert (
            len(
                re.findall(
                    rb"/Type\s*/Page\b",
                    modeles.make_pdf(kind, modeles.Document(**many)),
                )
            )
            >= 2
        )


SENDING = {
    "to": "awa@soleil.org",
    "document": BODY,
    "event": "Séminaire de rentrée",
    "event_date": "2026-12-12",
}


def test_a_quote_is_sent_to_the_client_with_its_pdf(client_as, monkeypatch):
    team, resident, _ = teams(client_as)
    sent = []
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "deliver", lambda mail: sent.append(mail) or True)
    answer = team.post("/api/modeles/devis/envoyer", json=SENDING)
    assert answer.status_code == 200 and answer.json()["to"] == "awa@soleil.org"
    mail = sent[0]
    assert mail["To"] == "awa@soleil.org"
    assert mail["Subject"] == "Chez Marthe : votre devis n° 2026-014"
    text = mail.get_body(("plain",)).get_content()
    assert "Bonjour Association Soleil & Co" in text
    assert (
        "340,50\xa0€" in text
        and "samedi 12 décembre 2026" in text
        and "Séminaire de rentrée" in text
    )
    (attachment,) = mail.iter_attachments()
    assert attachment.get_filename() == "Devis 2026-014.pdf"
    assert attachment.get_content().startswith(b"%PDF")
    # The invoice says what is left to pay, after the deposit.
    team.post("/api/modeles/facture/envoyer", json=SENDING)
    assert "240,50\xa0€" in sent[1].get_body(("plain",)).get_content()
    assert sent[1]["Subject"] == "Chez Marthe : facture n° 2026-014"
    assert resident.post("/api/modeles/devis/envoyer", json=SENDING).status_code == 403
    bad = team.post(
        "/api/modeles/devis/envoyer", json={**SENDING, "to": "pas-une-adresse"}
    )
    assert bad.status_code == 422


def test_without_a_mail_service_nothing_is_sent_and_the_team_is_told(
    client_as,
    monkeypatch,
):
    team, _, _ = teams(client_as)
    monkeypatch.setattr(mailer, "configured", lambda: False)
    answer = team.post("/api/modeles/devis/envoyer", json=SENDING)
    assert answer.status_code == 503
    assert "pas encore branché" in answer.json()["detail"]

    def broken(mail):
        raise OSError("smtp down")

    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "deliver", broken)
    assert team.post("/api/modeles/devis/envoyer", json=SENDING).status_code == 502


def test_resend_gets_the_pdf_as_an_attachment(monkeypatch):
    calls = []

    class Answer:
        def close(self):
            pass

    monkeypatch.setenv("RESEND_API_KEY", "test")
    monkeypatch.setattr(
        mailer.urllib.request,
        "urlopen",
        lambda request, timeout: calls.append(request) or Answer(),
    )
    sending = modeles.Sending(**SENDING)
    assert mailer.deliver(modeles.document_mail("devis", sending))
    payload = json.loads(calls[0].data)
    assert payload["to"] == ["awa@soleil.org"]
    assert "340,50\xa0€" in payload["text"]
    assert payload["attachments"][0]["filename"] == "Devis 2026-014.pdf"
    assert base64.b64decode(payload["attachments"][0]["content"]).startswith(b"%PDF")


def test_a_discount_line_is_taken_off_but_never_below_zero():
    discount = {"designation": "Remise", "quantity": 1, "unit_price": -100}
    document = modeles.Document.model_validate(
        {**BODY, "lines": [*BODY["lines"], discount]}
    )
    assert modeles.totals(document)["total"] == 34050 - 10000
    too_much = {**discount, "unit_price": -1000}
    try:
        modeles.Document.model_validate({**BODY, "lines": [*BODY["lines"], too_much]})
    except ValueError as problem:
        assert "remise" in str(problem)
    else:
        raise AssertionError("a discount above the total was accepted")
    assert modeles.make_pdf("facture", document)[:4] == b"%PDF"


def test_an_invoice_names_the_quote_it_follows():
    document = modeles.Document.model_validate({**BODY, "quote": "DE-2026-011"})
    assert modeles.heading(document) == "Location de la Chapelle · Devis n° DE-2026-011"


def test_the_team_reads_the_email_then_writes_its_own_text_and_answer_address(
    client_as, monkeypatch
):
    team, resident, _ = teams(client_as)
    drafting = {key: value for key, value in SENDING.items() if key != "to"}
    shown = team.post("/api/modeles/devis/message", json=drafting).json()
    assert shown["subject"] == "Chez Marthe : votre devis n° 2026-014"
    assert "Bonjour Association Soleil & Co" in shown["message"]
    assert "@" in shown["from"] and "@" in shown["reply_to"]
    assert resident.post("/api/modeles/devis/message", json=drafting).status_code == 403

    sent = []
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "deliver", lambda mail: sent.append(mail) or True)
    own = {
        **SENDING,
        "subject": "Votre devis pour le séminaire",
        "message": "Bonjour Awa,\nVoici le devis dont nous avons parlé.\nVéronique",
        "reply_to": "veronique@chezmarthe.org",
    }
    assert team.post("/api/modeles/devis/envoyer", json=own).status_code == 200
    mail = sent[0]
    assert mail["Subject"] == "Votre devis pour le séminaire"
    assert mail["Reply-To"] == "veronique@chezmarthe.org"
    assert mail["From"] == shown["from"]  # always the site's address
    assert (
        "Voici le devis dont nous avons parlé."
        in mail.get_body(("plain",)).get_content()
    )
    (attachment,) = mail.iter_attachments()
    assert attachment.get_filename() == "Devis 2026-014.pdf"
    bad = team.post("/api/modeles/devis/envoyer", json={**own, "reply_to": "nimporte"})
    assert bad.status_code == 422
