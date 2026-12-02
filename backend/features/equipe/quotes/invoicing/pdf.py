"""The PDF: the same page as the Word templates, drawn here (positions, fonts and colours measured on them)."""

from fpdf import FPDF

from .models import (
    FOLDER,
    IBAN,
    INVOICE_TERMS,
    ISSUER,
    TITLES,
    VAT_NOTE,
    Document,
    cents,
    heading,
    long_date,
    money,
    number,
    totals,
)

# ---------- PDF: the same page as the Word templates (positions, fonts and colours measured on them) ----------

VIOLET = (104, 42, 127)  # 682a7f
GREY = (217, 217, 217)  # d9d9d9, head of the table
BORDER = (192, 192, 192)  # c0c0c0
INK = (31, 31, 31)  # 1f1f1f, the client
NOTE = (128, 128, 128)  # 808080, the invoice terms
FOOTER = (
    (
        "Chez Marthe / Association Loi 1901 enregistrée sous le N° W133041303 à la préfecture des Bouches-du-Rhône- "
        "N° Siret 100 396 464 00016"
    ),
    "Catégorie juridique : 9220 Association déclarée  -  contact.chezmarthe@gmail.com",
)
# Word's table columns (twips → mm): the invoice has a narrower « Quantité ».
COLUMNS = {"devis": (77.5, 31.2, 31.5, 31.2), "facture": (77.5, 26.7, 36.0, 31.2)}
LEFT, RIGHT = 20, 190
PAD = 1.9  # inner margin of a table cell


class Page(FPDF):
    def footer(self) -> None:
        self.set_font("Roboto", "", 7)
        self.set_text_color(51, 51, 51)
        for top, text in zip((278.0, 281.1), FOOTER, strict=True):
            self.set_xy(LEFT, top)
            self.cell(RIGHT - LEFT, 3.2, text, align="C")


def make_pdf(kind: str, document: Document) -> bytes:
    amounts = totals(document)
    pdf = Page(format="A4")
    pdf.set_margins(LEFT, 15, 210 - RIGHT)
    pdf.set_auto_page_break(True, 19)
    fonts = FOLDER / "fonts"
    pdf.add_font("Roboto", "", str(fonts / "Roboto-Regular.ttf"))
    pdf.add_font("Roboto", "B", str(fonts / "Roboto-Bold.ttf"))
    pdf.add_font("Roboto", "I", str(fonts / "Roboto-Italic.ttf"))
    pdf.add_font("Arial", "", str(fonts / "LiberationSans-Regular.ttf"))
    pdf.add_font("Arial", "B", str(fonts / "LiberationSans-Bold.ttf"))
    pdf.set_line_width(0.18)
    pdf.add_page()

    def write(
        x: float, baseline: float, text: str, style: str = "", size: float = 12
    ) -> float:
        pdf.set_font("Roboto", style, size)
        pdf.text(x, baseline, text)
        return x + pdf.get_string_width(text)

    def right(
        edge: float, baseline: float, text: str, style: str = "", size: float = 12
    ) -> None:
        pdf.set_font("Roboto", style, size)
        pdf.text(edge - pdf.get_string_width(text), baseline, text)

    # Head: logo, title and date, the association, the client.
    pdf.image(str(FOLDER / "logo.jpg"), x=LEFT, y=20.3, w=38.9)
    title_x = 117.1 if kind == "devis" else 99.5
    pdf.set_text_color(*VIOLET)
    write(title_x, 40.4, f"{TITLES[kind]} n° {document.number}", "B", 20)
    after = write(title_x, 45.4, "Date :", "B")
    write(after, 45.4, f" {long_date(document.date)}")
    top = 55.4 if kind == "devis" else 60.6
    for index, text in enumerate(ISSUER[:4]):
        write(LEFT, top + index * 5.1, text, "B")
    after = write(LEFT, top + 4 * 5.1, "SIRET : ", "B")
    write(after, top + 4 * 5.1, ISSUER[4].removeprefix("SIRET : "), "B", 9.5)
    pdf.set_text_color(*INK)
    client = [
        document.name,
        document.address,
        f"{document.postal_code} {document.city}".strip(),
    ]
    for index, text in enumerate(part for part in client if part):
        write(119.2, 100.7 + index * 5.8, text)

    # The table of benefits.
    widths = COLUMNS[kind]
    pdf.set_draw_color(*BORDER)
    pdf.set_text_color(0, 0, 0)
    pdf.set_xy(LEFT, 124.1)
    pdf.set_fill_color(*GREY)
    for (label, size), width, align in zip(
        (("Désignation", 11), ("Quantité", 11), ("Prix unit HT", 10), ("Total", 10)),
        widths,
        "LCCC",
        strict=True,
    ):
        pdf.set_font("Roboto", "", size)
        pdf.cell(
            width,
            8,
            f" {label}" if align == "L" else label,
            border=1,
            fill=True,
            align=align,
        )
    pdf.ln(8)
    if heading(document):
        pdf.set_font("Arial", "", 11)
        pdf.set_x(LEFT)
        pdf.multi_cell(
            sum(widths),
            8,
            f" {heading(document)}",
            border=1,
            new_x="LMARGIN",
            new_y="NEXT",
        )
    pdf.set_font("Arial", "", 11)
    for line, total in zip(document.lines, amounts["rows"], strict=True):
        texts = (number(line.quantity), money(cents(line.unit_price)), money(total))
        lines = pdf.multi_cell(
            widths[0] - 2 * PAD, 5.5, line.designation, dry_run=True, output="LINES"
        )
        height = max(10.0, len(lines) * 5.5 + 4)
        if pdf.will_page_break(height):
            pdf.add_page()
        start = pdf.get_y()
        pdf.rect(LEFT, start, widths[0], height)
        pdf.set_xy(LEFT + PAD, start + (height - len(lines) * 5.5) / 2)
        pdf.multi_cell(widths[0] - 2 * PAD, 5.5, line.designation)
        x = LEFT + widths[0]
        for text, width, align in zip(texts, widths[1:], "CCR", strict=True):
            pdf.set_xy(x, start)
            pdf.cell(
                width,
                height,
                f"{text} " if align == "R" else text,
                border=1,
                align=align,
            )
            x += width
        pdf.set_xy(LEFT, start + height)

    # Totals, VAT note.
    rows = [("Total Hors Taxe", money(amounts["total"]))]
    if kind == "facture":
        rows += [
            ("Acompte versé", money(amounts["deposit"])),
            ("Total HT à payer", money(amounts["due"])),
        ]
    rows.append(
        (
            "Total TTC en euros",
            money(amounts["due"] if kind == "facture" else amounts["total"]),
        )
    )
    # What follows the table must stay on one page, above the footer (it starts at 278 mm).
    below_vat = 53 if kind == "devis" else 58
    if pdf.get_y() + 5.5 + len(rows) * 10 + 9 + below_vat > 277:
        pdf.add_page()
    label_x = 111.8 if kind == "devis" else 90.0
    y = pdf.get_y() + 5.5
    for label, text in rows:
        write(label_x, y + 6.6, label, "B")
        right(188.4, y + 6.6, text, "B")
        y += 10
    vat = y + 9
    right(188.6, vat, VAT_NOTE, "I")

    # Payment, and the acceptance box (quote) or the payment terms (invoice).
    pdf.set_text_color(*VIOLET)
    pay = vat + 20.2
    write(
        LEFT,
        pay,
        "Modalité de paiement : par virement bancaire"
        if kind == "devis"
        else "Paiement par virement",
        "B",
    )
    for index, text in enumerate(IBAN, start=1):
        write(LEFT, pay + index * 5.1, text)
    if kind == "devis":
        pdf.set_draw_color(0, 0, 0)
        pdf.set_line_width(0.2)
        pdf.rect(112.6, vat + 17, 76.1, 36)
        pdf.set_text_color(0, 0, 0)
        pdf.set_font("Arial", "B", 10.5)
        pdf.set_xy(112.6, vat + 18.5)
        pdf.cell(76.1, 5, "Acceptation de devis (date et signature)", align="C")
    else:
        pdf.set_text_color(*NOTE)
        pdf.set_font("Roboto", "I", 10)
        pdf.set_xy(LEFT, pay + 2 * 5.1 + 13.4 - 3.2)
        pdf.c_margin = 0
        pdf.multi_cell(RIGHT - LEFT, 4.2, INVOICE_TERMS, align="J")
    return bytes(pdf.output())
