"""The signed PDF: each signature drawn in its fields, then a last page that records who signed, when and from where."""

import base64
from datetime import datetime
from io import BytesIO
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from pypdf import PdfReader, PdfWriter, Transformation

from features.equipe.quotes.invoicing.models import FOLDER

FONTS = FOLDER / "fonts"
CONSENT = "J’ai lu le document et j’accepte de le signer électroniquement."
NOTE = (
    "Signature électronique simple au sens du règlement eIDAS (UE n° 910/2014). Chaque signataire a reçu un lien personnel "
    "à son adresse e-mail et a donné son accord ci-dessus. L’empreinte SHA-256 permet de vérifier que le document envoyé "
    "n’a pas été modifié : elle est calculée sur le PDF avant les signatures."
)


def paris(moment: str) -> str:
    """« 23/12/2026 à 14:05 (heure de Paris) » from an ISO date in UTC (in UTC if the time zones are missing)."""
    when = datetime.fromisoformat(moment)
    try:
        return when.astimezone(ZoneInfo("Europe/Paris")).strftime(
            "%d/%m/%Y à %H:%M (heure de Paris)"
        )
    except ZoneInfoNotFoundError:
        return when.strftime("%d/%m/%Y à %H:%M (UTC)")


def new_pdf(width: float, height: float) -> FPDF:
    pdf = FPDF(unit="pt", format=(width, height))
    pdf.set_auto_page_break(False)
    pdf.set_margins(0, 0)
    pdf.add_font("Roboto", "", str(FONTS / "Roboto-Regular.ttf"))
    pdf.add_font("Roboto", "B", str(FONTS / "Roboto-Bold.ttf"))
    pdf.add_page()
    return pdf


def certificate(record: dict, states: list[dict]) -> bytes:
    """The last page: the document, its fingerprint, then each signer with the moments and the address of the signature."""
    pdf = new_pdf(595.28, 841.89)
    pdf.set_margins(56, 56, 56)
    pdf.set_xy(56, 56)

    def line(text: str, size: float = 10, style: str = "", gap: float = 4) -> None:
        pdf.set_font("Roboto", style, size)
        pdf.multi_cell(0, size * 1.35, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(gap)

    line("Certificat de signature électronique", 18, "B", 10)
    line(f"Document : « {record['title']} »", 11, "B")
    line(
        f"Envoyé le {paris(record['created_at'])} par {record['by']['name']} ({record['by']['email']}), association Chez Marthe."
    )
    line(f"Identifiant : {record['id']}   ·   Pages : {record['pages']}")
    line(f"Empreinte SHA-256 du document envoyé : {record['sha256']}", 8.5, gap=14)
    for signer, state in zip(record["signers"], states):
        line(f"{signer['name']} — {signer['email']}", 11, "B", 2)
        if state.get("viewed_at"):
            line(f"Document ouvert le {paris(state['viewed_at'])}", gap=1)
        line(
            f"Signé le {paris(state['signed_at'])}, depuis l’adresse IP {state.get('ip') or 'inconnue'}",
            gap=1,
        )
        line(f"Navigateur : {(state.get('agent') or 'inconnu')[:160]}", 8.5, gap=1)
        line(f"Accord donné : « {CONSENT} »", 8.5, gap=12)
    line(NOTE, 8.5)
    return bytes(pdf.output())


def stamped(record: dict, states: list[dict]) -> bytes:
    writer = PdfWriter(clone_from=PdfReader(BytesIO(base64.b64decode(record["pdf"]))))
    for number, page in enumerate(writer.pages):
        fields = [field for field in record["fields"] if field["page"] == number]
        if not fields:
            continue
        box = page.mediabox
        overlay = new_pdf(float(box.width), float(box.height))
        for field in fields:
            signer, state = record["signers"][field["signer"]], states[field["signer"]]
            image = BytesIO(base64.b64decode(state["png"]))
            overlay.image(
                image,
                x=field["x"],
                y=field["y"],
                w=field["w"],
                h=field["h"],
                keep_aspect_ratio=True,
            )
            overlay.set_font("Roboto", "", 6)
            overlay.text(
                field["x"],
                field["y"] + field["h"] + 7,
                f"Signé électroniquement par {signer['name']} le {paris(state['signed_at'])[:10]}",
            )
        page.merge_transformed_page(
            PdfReader(BytesIO(bytes(overlay.output()))).pages[0],
            Transformation().translate(float(box.left), float(box.bottom)),
        )
    writer.append(PdfReader(BytesIO(certificate(record, states))))
    out = BytesIO()
    writer.write(out)
    return out.getvalue()
