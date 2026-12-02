"""The Word file: the association's own template (templates/trame-*.docx) with its <<fields>> replaced, so the layout stays the same."""

import re
import zipfile
from io import BytesIO
from xml.sax.saxutils import escape

from .models import (
    FOLDER,
    Document,
    cents,
    heading,
    long_date,
    money,
    number,
    totals,
)

# ---------- Word: the association's template with its fields replaced ----------


def fill_docx(kind: str, document: Document) -> bytes:
    amounts = totals(document)
    source = zipfile.ZipFile(FOLDER / f"trame-{kind}.docx")
    xml = source.read("word/document.xml").decode("utf8")

    def value(text: str) -> str:
        return escape(text)

    # the line of the table that holds the first benefit is repeated once per line
    rows = re.findall(r"<w:tr>.*?</w:tr>", xml, flags=re.DOTALL)
    model = next(row for row in rows if "Prestation 1" in row)
    made = []
    for line, total in zip(document.lines, amounts["rows"], strict=True):
        row = model
        for token, text in (
            ("&lt;&lt;Prestation 1&gt;&gt;", line.designation),
            ("&lt;&lt;Qté 1&gt;&gt;", number(line.quantity)),
            ("&lt;&lt;Prix unit. 1&gt;&gt;", money(cents(line.unit_price))),
            ("&lt;&lt;Total 1&gt;&gt;", money(total)),
        ):
            row = row.replace(token, value(text))
        made.append(row)
    xml = xml.replace(model, "".join(made), 1)

    # « <<Nom>> » is split in two runs in the templates
    xml = re.sub(
        r"&lt;&lt;</w:t>.*?<w:t[^>]*>Nom&gt;&gt;",
        value(document.name),
        xml,
        flags=re.DOTALL,
    )
    final = money(amounts["due"] if kind == "facture" else amounts["total"])
    replacements = {
        "&lt;&lt;N° DE&gt;&gt;": document.number,
        "&lt;&lt;N° FA&gt;&gt;": document.number,
        "&lt;&lt;Date&gt;&gt;": long_date(document.date),
        "&lt;&lt;Adresse&gt;&gt;": document.address,
        "&lt;&lt;Code postal&gt;&gt;": document.postal_code,
        "&lt;&lt;Ville&gt;&gt;": document.city,
        "&lt;&lt;Nature prestation&gt;&gt;": heading(document),
        "&lt;&lt;Acompte versé&gt;&gt;": money(amounts["deposit"]),
        "&lt;&lt;Total HT à payer&gt;&gt;": final,
        "&lt;&lt;Total HT&gt;&gt;": money(amounts["total"]),
    }
    for token, text in replacements.items():
        xml = xml.replace(token, value(text))
    output = BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
        for item in source.infolist():
            data = (
                xml.encode("utf8")
                if item.filename == "word/document.xml"
                else source.read(item.filename)
            )
            target.writestr(item, data)
    return output.getvalue()
