"""From a PDF: a Word file, an Excel file, a lighter PDF, a PDF with or without a password.

PDF to Word rebuilds the text as paragraphs (size, bold, italic, colour and font kept), tables as Word tables and pictures as
pictures; the layout is close, not identical, as with every converter: a PDF only knows where each word is drawn. A scanned PDF has
no text to rebuild (only pictures).
"""

import logging
import re
from io import BytesIO

import pdfplumber
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.shared import Pt, RGBColor
from fastapi import HTTPException
from openpyxl import Workbook
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.errors import PdfReadError

ATTRS = ["fontname", "size", "non_stroking_color"]
log = logging.getLogger("marthe.documents")


def unreadable() -> HTTPException:
    return HTTPException(
        422, "Ce PDF n’a pas pu être lu. Est-il abîmé ou protégé par un mot de passe ?"
    )


def open_pdf(data: bytes) -> pdfplumber.PDF:
    try:
        return pdfplumber.open(BytesIO(data))
    except Exception as error:  # pdfminer raises many kinds of errors on a broken file
        raise unreadable() from error


def font_name(name: str) -> str:
    """« ABCDEF+Calibri-BoldItalic » → « Calibri »; the names Word knows stay, the PDF's internal suffixes go."""
    base = name.split("+", 1)[-1]
    base = re.split(r"[-,]", base)[0]
    base = re.sub(r"(PSMT|PS|MT)$", "", base)
    base = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", base)
    return {
        "Times New Roman": "Times New Roman",
        "Times": "Times New Roman",
        "Helvetica": "Arial",
        "Courier": "Courier New",
    }.get(base, base) or "Arial"


def colour(value) -> RGBColor | None:
    if not isinstance(value, list | tuple) or not value:
        return None
    if len(value) == 1:
        grey = round(255 * float(value[0]))
        rgb = (grey, grey, grey)
    elif len(value) == 3:
        rgb = tuple(round(255 * float(part)) for part in value)
    elif len(value) == 4:
        c, m, y, k = (float(part) for part in value)
        rgb = tuple(round(255 * (1 - part) * (1 - k)) for part in (c, m, y))
    else:
        return None
    return (
        None if max(rgb) < 40 else RGBColor(*[min(255, max(0, part)) for part in rgb])
    )


def horizontal(obj: dict) -> bool:
    """Not a character, or a character drawn left to right (its matrix is not turned)."""
    if obj.get("object_type") != "char":
        return True
    a, b = obj["matrix"][:2]
    return a > 0 and abs(b) < abs(a) * 0.02


def inside(word: dict, boxes: list[tuple]) -> bool:
    middle_x, middle_y = (
        (word["x0"] + word["x1"]) / 2,
        (word["top"] + word["bottom"]) / 2,
    )
    return any(
        x0 <= middle_x <= x1 and top <= middle_y <= bottom
        for x0, top, x1, bottom in boxes
    )


def text_lines(words: list[dict]) -> list[list[dict]]:
    """Words → lines: the same height on the page, left to right."""
    lines: list[list[dict]] = []
    for word in sorted(words, key=lambda one: (one["top"], one["x0"])):
        if lines and abs(lines[-1][0]["top"] - word["top"]) <= max(
            2.0, 0.4 * word["size"]
        ):
            lines[-1].append(word)
        else:
            lines.append([word])
    return [sorted(line, key=lambda one: one["x0"]) for line in lines]


def paragraphs(lines: list[list[dict]]) -> list[list[list[dict]]]:
    """Lines → paragraphs: a paragraph goes on while the next line is close below, at the same size and the same left edge."""
    groups: list[list[list[dict]]] = []
    for line in lines:
        if groups:
            last = groups[-1][-1]
            size = max(word["size"] for word in line)
            last_size = max(word["size"] for word in last)
            gap = line[0]["top"] - last[0]["bottom"]
            same_edge = abs(line[0]["x0"] - groups[-1][-1][0]["x0"]) < size * 1.5 or (
                len(groups[-1]) == 1 and line[0]["x0"] < last[0]["x0"]
            )
            if gap < size * 0.9 and abs(size - last_size) < 1 and same_edge:
                groups[-1].append(line)
                continue
        groups.append([line])
    return groups


def write_paragraph(
    document,
    group: list[list[dict]],
    left: float,
    text_width: float,
    previous_bottom: float | None,
) -> None:
    paragraph = document.add_paragraph()
    first = group[0]
    words = [word for line in group for word in line]
    x0 = min(word["x0"] for word in first)
    x1 = max(word["x1"] for line in group for word in line)
    size = max(word["size"] for word in words)
    middle = (x0 + x1) / 2
    form = paragraph.paragraph_format
    form.space_after = Pt(0)
    form.space_before = (
        Pt(max(0.0, min(36.0, first[0]["top"] - previous_bottom - size * 0.3)))
        if previous_bottom is not None
        else Pt(0)
    )
    if abs(middle - (left + text_width / 2)) < 6 and x0 - left > text_width * 0.15:
        form.alignment = WD_ALIGN_PARAGRAPH.CENTER
    elif x0 - left > 4:
        form.left_indent = Pt(x0 - left)
    for index, line in enumerate(group):
        for position, word in enumerate(line):
            text = word["text"]
            last_word = position == len(line) - 1
            if last_word and index < len(group) - 1:
                text = text[:-1] if text.endswith("-") and len(text) > 2 else text + " "
            elif not last_word:
                text += " "
            run = paragraph.add_run(text)
            name = word["fontname"]
            run.font.size = Pt(round(word["size"] * 2) / 2)
            run.font.name = font_name(name)
            run.font.bold = (
                bool(re.search(r"bold|black|heavy|semibold|demi", name, re.IGNORECASE))
                or None
            )
            run.font.italic = (
                bool(re.search(r"italic|oblique", name, re.IGNORECASE)) or None
            )
            if tint := colour(word.get("non_stroking_color")):
                run.font.color.rgb = tint


def write_table(document, table) -> None:
    rows = [row for row in table.extract() if any(cell for cell in row)]
    if not rows:
        return
    columns = max(len(row) for row in rows)
    out = document.add_table(rows=len(rows), cols=columns)
    out.style = "Table Grid"
    for row, cells in zip(out.rows, rows):
        for cell, value in zip(row.cells, cells):
            cell.text = (value or "").replace("\n", " ")


def pdf_to_word(data: bytes) -> bytes:
    document = Document()
    for style in document.styles:  # Word's default « Normal » adds space after each paragraph: the PDF's own spacing is kept instead
        if style.name == "Normal":
            style.paragraph_format.space_after = Pt(0)
    with open_pdf(data) as pdf:
        if not pdf.pages:
            raise unreadable()
        for number, page in enumerate(pdf.pages):
            # Vertical or slanted text (margin notes) would come out letter by letter: only horizontal text is rebuilt.
            words = page.filter(horizontal).extract_words(
                extra_attrs=ATTRS, keep_blank_chars=False, use_text_flow=False
            )
            left = min((word["x0"] for word in words), default=56.0)
            right = max((word["x1"] for word in words), default=page.width - 56)
            if number == 0:
                section = document.sections[0]
                section.page_width, section.page_height = (
                    Pt(page.width),
                    Pt(page.height),
                )
                section.left_margin = Pt(max(18.0, min(left, 90.0)))
                section.right_margin = Pt(max(18.0, min(page.width - right, 90.0)))
                top = min((word["top"] for word in words), default=56.0)
                section.top_margin = Pt(max(18.0, min(top, 72.0)))
                section.bottom_margin = Pt(36)
            else:
                document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
            margin = document.sections[0].left_margin.pt
            text_width = page.width - margin - document.sections[0].right_margin.pt
            tables = page.find_tables()
            boxes = [table.bbox for table in tables]
            blocks = [
                (group[0][0]["top"], "text", group)
                for group in paragraphs(
                    text_lines([word for word in words if not inside(word, boxes)])
                )
            ]
            blocks += [(table.bbox[1], "table", table) for table in tables]
            for image in page.images:
                box = (
                    max(0, image["x0"]),
                    max(0, image["top"]),
                    min(page.width, image["x1"]),
                    min(page.height, image["bottom"]),
                )
                if box[2] - box[0] > 20 and box[3] - box[1] > 20:
                    blocks.append((box[1], "image", box))
            previous_bottom = None
            for _, kind, block in sorted(blocks, key=lambda item: item[0]):
                if kind == "text":
                    write_paragraph(
                        document, block, margin, text_width, previous_bottom
                    )
                    previous_bottom = block[-1][0]["bottom"]
                elif kind == "table":
                    write_table(document, block)
                    previous_bottom = block.bbox[3]
                else:
                    picture = BytesIO()
                    page.crop(block).to_image(resolution=150).original.save(
                        picture, "PNG"
                    )
                    picture.seek(0)
                    document.add_picture(
                        picture, width=Pt(min(block[2] - block[0], text_width))
                    )
                    previous_bottom = block[3]
    out = BytesIO()
    document.save(out)
    return out.getvalue()


def pdf_to_excel(data: bytes) -> bytes:
    """Each page's tables, one under the other in a sheet per page; without tables, each line of text, cut into cells at big gaps."""
    book = Workbook()
    book.remove(book.active)
    with open_pdf(data) as pdf:
        found = [
            (number, page.extract_tables()) for number, page in enumerate(pdf.pages, 1)
        ]
        has_tables = any(tables for _, tables in found)
        for (number, tables), page in zip(found, pdf.pages):
            sheet = book.create_sheet(f"Page {number}")
            if has_tables:
                for table in tables:
                    for row in table:
                        sheet.append(
                            [
                                number_or_text((cell or "").replace("\n", " "))
                                for cell in row
                            ]
                        )
                    sheet.append([])
                continue
            for line in text_lines(page.extract_words(extra_attrs=["size"])):
                cells, last = [], None
                for word in line:
                    if (
                        last is not None
                        and word["x0"] - last["x1"] < word["size"] * 1.5
                    ):
                        cells[-1] += " " + word["text"]
                    else:
                        cells.append(word["text"])
                    last = word
                sheet.append([number_or_text(cell) for cell in cells])
    if not book.sheetnames:
        raise unreadable()
    out = BytesIO()
    book.save(out)
    return out.getvalue()


def number_or_text(cell: str):
    """« 1 250,50 » or « 1250.5 » become numbers Excel can add up; the rest stays text."""
    plain = (
        cell.replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace("€", "")
    )
    if re.fullmatch(r"-?\d+(,\d+)?", plain):
        return float(plain.replace(",", "."))
    if re.fullmatch(r"-?\d+(\.\d+)?", plain):
        return float(plain)
    return cell


def read(data: bytes, password: str = "") -> PdfReader:
    try:
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(password):
            raise HTTPException(
                422,
                "Le mot de passe ne correspond pas."
                if password
                else "Ce PDF est protégé : indiquez son mot de passe.",
            )
        return reader
    except (PdfReadError, ValueError) as error:
        raise unreadable() from error


def written(writer: PdfWriter) -> bytes:
    out = BytesIO()
    writer.write(out)
    return out.getvalue()


def lighter(data: bytes) -> bytes:
    """Pictures at most 1600 px and re-saved as JPEG (quality 70), page contents compressed, repeated objects kept once.
    If it does not get smaller (a PDF of text only), the original comes back."""
    writer = PdfWriter(clone_from=read(data))
    for page in writer.pages:
        for picture in page.images:
            try:
                image = picture.image
                if image.mode not in ("RGB", "L"):
                    continue
                if max(image.size) > 1600:
                    image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                picture.replace(image, quality=70)
            except OSError, ValueError, KeyError, NotImplementedError, PdfReadError:
                log.info("A picture kept as it was (unusual format)", exc_info=True)
        page.compress_content_streams()
    writer.compress_identical_objects(remove_identicals=True, remove_orphans=True)
    smaller = written(writer)
    return smaller if len(smaller) < len(data) else data


def protect(data: bytes, password: str) -> bytes:
    if len(password) < 4:
        raise HTTPException(422, "Choisissez un mot de passe d’au moins 4 caractères.")
    writer = PdfWriter(clone_from=read(data))
    writer.encrypt(user_password=password, owner_password=None, algorithm="AES-256")
    return written(writer)


def unlock(data: bytes, password: str) -> bytes:
    reader = read(data, password)
    if not PdfReader(BytesIO(data)).is_encrypted:
        raise HTTPException(422, "Ce PDF n’a pas de mot de passe.")
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    return written(writer)
