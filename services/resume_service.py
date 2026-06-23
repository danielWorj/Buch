"""Génération de résumés structurés d'un document + export PDF optionnel."""
import os
import uuid

import config
from services import llm_service, vectorstore_service
from services.db import get_db

SYSTEM_PROMPT = (
    "Tu es un assistant pédagogique. À partir des extraits d'un document de cours, "
    "produis un résumé structuré et fidèle, en français. Inclus les points clés, "
    "les définitions importantes et les concepts centraux. N'invente rien."
)


def _fetch_document_text(document_id, char_budget=60000):
    """Concatène les chunks du document, triés par page, dans une limite de caractères."""
    res = vectorstore_service.get_document_chunks(document_id)
    documents = res.get("documents") or []
    metadatas = res.get("metadatas") or []
    paires = sorted(zip(metadatas, documents), key=lambda x: x[0].get("page", 0))

    textes, total = [], 0
    for _meta, contenu in paires:
        if total + len(contenu) > char_budget:
            break
        textes.append(contenu)
        total += len(contenu)
    return "\n\n".join(textes)


def generer_resume(document_id):
    with get_db() as conn:
        doc = conn.execute(
            "SELECT nom_fichier FROM documents WHERE id=?", (document_id,)
        ).fetchone()
    if not doc:
        raise ValueError("Document introuvable.")

    contenu = _fetch_document_text(document_id)
    if not contenu.strip():
        raise ValueError("Aucun contenu indexé pour ce document (ingestion terminée ?).")

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                f"Document : {doc['nom_fichier']}\n\nExtraits :\n{contenu}\n\n"
                "Rédige le résumé structuré."
            ),
        },
    ]
    resume = llm_service.chat_completion(messages, max_tokens=1500)
    return {"document": doc["nom_fichier"], "resume": resume}


def _latin1(text):
    """Sécurise le texte pour les polices latin-1 de FPDF."""
    return text.encode("latin-1", "replace").decode("latin-1")


def exporter_pdf(nom_document, resume_text):
    """Génère un PDF du résumé et retourne son chemin sur disque."""
    from fpdf import FPDF

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 14)
    pdf.multi_cell(0, 8, _latin1(f"Résumé — {nom_document}"))
    pdf.ln(2)
    pdf.set_font("Helvetica", size=11)
    for ligne in resume_text.split("\n"):
        pdf.multi_cell(0, 6, _latin1(ligne) if ligne.strip() else " ")
    out_path = os.path.join(config.UPLOAD_DIR, f"resume_{uuid.uuid4().hex}.pdf")
    pdf.output(out_path)
    return out_path
