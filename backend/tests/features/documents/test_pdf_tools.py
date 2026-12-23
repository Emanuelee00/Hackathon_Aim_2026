from io import BytesIO

import pytest
from docx import Document
from features.documents import convert_router
from fpdf import FPDF
from openpyxl import load_workbook
from PIL import Image
from pypdf import PdfReader


def a_convention(with_photo: bool = False) -> bytes:
    """A small PDF like the team's: a bold title, a paragraph on two lines, a table, maybe a big photo."""
    pdf = FPDF(unit="pt", format="A4")
    pdf.add_page()
    pdf.set_font("helvetica", "B", 20)
    pdf.set_text_color(104, 42, 127)
    pdf.text(56, 80, "Convention de mise a disposition")
    pdf.set_font("helvetica", "", 11)
    pdf.set_text_color(0, 0, 0)
    pdf.text(56, 120, "Entre l'association Chez Marthe et Benenova, pour la salle")
    pdf.text(56, 134, "du rez-de-chaussee, du 1er avril au 30 juin 2027.")
    pdf.set_xy(56, 170)
    with pdf.table(width=400, col_widths=(250, 150)) as table:
        for row in (("Prestation", "Prix"), ("Salle", "450"), ("Menage", "60")):
            table.row(row)
    if with_photo:
        photo = BytesIO()
        Image.effect_noise((2400, 1600), 80).convert("RGB").save(photo, "PNG")
        photo.seek(0)
        pdf.image(photo, x=56, y=320, w=480)
    return bytes(pdf.output())


@pytest.fixture
def team(client_as):
    client = client_as("equipe")
    client.app.include_router(convert_router)
    return client


def convert(
    client, data: bytes, target: str, password: str = "", name: str = "convention.pdf"
):
    return client.post(
        "/api/documents/convertir",
        files={"file": (name, data)},
        data={"vers": target, "mot_de_passe": password},
    )


def test_pdf_to_word_keeps_paragraphs_styles_and_tables(team):
    response = convert(team, a_convention(), "docx")
    assert response.status_code == 200
    document = Document(BytesIO(response.content))
    texts = [paragraph.text for paragraph in document.paragraphs if paragraph.text]
    assert texts[0] == "Convention de mise a disposition"
    # The two lines of the paragraph come back as one paragraph.
    assert (
        "Entre l'association Chez Marthe et Benenova, pour la salle du rez-de-chaussee, du 1er avril au 30 juin 2027."
        in texts
    )
    title = document.paragraphs[0].runs[0]
    assert (
        title.font.bold
        and title.font.size.pt == 20
        and str(title.font.color.rgb) == "682A7F"
    )
    assert [[cell.text for cell in row.cells] for row in document.tables[0].rows] == [
        ["Prestation", "Prix"],
        ["Salle", "450"],
        ["Menage", "60"],
    ]


def test_pdf_to_excel_takes_the_tables_with_numbers(team):
    book = load_workbook(BytesIO(convert(team, a_convention(), "xlsx").content))
    rows = [list(row) for row in book["Page 1"].iter_rows(values_only=True) if any(row)]
    assert rows[:3] == [["Prestation", "Prix"], ["Salle", 450], ["Menage", 60]]


def test_a_lighter_pdf_has_the_same_pages(team):
    original = a_convention(with_photo=True)
    light = convert(team, original, "leger").content
    assert len(light) < len(original) / 2
    assert len(PdfReader(BytesIO(light)).pages) == 1


def test_a_password_protects_then_opens_the_pdf(team):
    locked = convert(team, a_convention(), "protege", "marthe").content
    assert PdfReader(BytesIO(locked)).is_encrypted
    assert convert(team, locked, "ouvert", "mauvais").status_code == 422
    opened = convert(team, locked, "ouvert", "marthe").content
    assert not PdfReader(BytesIO(opened)).is_encrypted
    assert "Convention" in PdfReader(BytesIO(opened)).pages[0].extract_text()
    assert convert(team, a_convention(), "protege", "ab").status_code == 422


def test_a_broken_pdf_is_refused_clearly(team):
    response = convert(team, b"%PDF-1.4 rien du tout", "docx")
    assert response.status_code == 422
    assert "pas pu être lu" in response.json()["detail"]
