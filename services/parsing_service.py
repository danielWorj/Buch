"""Extraction de texte des documents uploadés.

Chaque parser retourne une liste de tuples `(numero_page, texte)` afin de
préserver la référence de page/diapositive utilisée ensuite pour le sourcing.
Les bibliothèques lourdes sont importées paresseusement.
"""


def _parse_pdf(path):
    import fitz  # PyMuPDF

    pages = []
    with fitz.open(path) as doc:
        for i, page in enumerate(doc, start=1):
            text = page.get_text("text").strip()
            if text:
                pages.append((i, text))
    return pages


def _parse_docx(path):
    from docx import Document as DocxDocument

    doc = DocxDocument(path)
    paragraphs = [p.text for p in doc.paragraphs if p.text and p.text.strip()]
    full = "\n\n".join(paragraphs)
    # DOCX ne fournit pas de pagination fiable : tout est rattaché à la "page 1".
    return [(1, full)] if full.strip() else []


def _parse_txt(path):
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        full = f.read()
    return [(1, full)] if full.strip() else []


def _parse_pptx(path):
    from pptx import Presentation

    prs = Presentation(path)
    pages = []
    for i, slide in enumerate(prs.slides, start=1):  # i = numéro de diapositive
        parts = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    line = "".join(run.text for run in para.runs)
                    if line.strip():
                        parts.append(line)
        text = "\n".join(parts).strip()
        if text:
            pages.append((i, text))
    return pages


_PARSERS = {
    "pdf": _parse_pdf,
    "docx": _parse_docx,
    "txt": _parse_txt,
    "pptx": _parse_pptx,
}


def parse_document(path, fmt):
    """Dispatch vers le parser adapté au format. Retourne [(page, texte)]."""
    fmt = fmt.lower()
    if fmt not in _PARSERS:
        raise ValueError(f"Format non supporté : {fmt}")
    return _PARSERS[fmt](path)
