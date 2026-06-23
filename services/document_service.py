"""Gestion des documents.

Sauvegarde le fichier sur disque, crée l'enregistrement en base, déclenche
l'ingestion asynchrone, liste/supprime les documents. Les documents sont
rattachés à un groupe thématique.
"""
import logging
import os
import uuid

from werkzeug.utils import secure_filename

import config
from services import ingestion_service, vectorstore_service
from services.db import get_db

logger = logging.getLogger(__name__)


def _allowed(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in config.ALLOWED_EXTENSIONS


def _groupe_existe(conn, groupe_id):
    return (
        conn.execute("SELECT id FROM groupes WHERE id=?", (groupe_id,)).fetchone()
        is not None
    )


def save_and_ingest(groupe_id, file_storage):
    """Sauvegarde un fichier, l'enregistre et lance son ingestion en arrière-plan."""
    filename = secure_filename(file_storage.filename or "")
    if not filename or not _allowed(filename):
        raise ValueError("Fichier manquant ou format non autorisé (pdf, docx, txt, pptx).")
    fmt = filename.rsplit(".", 1)[1].lower()

    with get_db() as conn:
        if not _groupe_existe(conn, groupe_id):
            raise ValueError("Groupe introuvable.")

    document_id = str(uuid.uuid4())
    path = os.path.join(config.UPLOAD_DIR, f"{document_id}.{fmt}")
    file_storage.save(path)

    with get_db() as conn:
        conn.execute(
            "INSERT INTO documents (id, nom_fichier, chemin, format, statut_ingestion, "
            "groupe_id) VALUES (?, ?, ?, ?, 'en_attente', ?)",
            (document_id, filename, path, fmt, groupe_id),
        )

    ingestion_service.ingest_document_async(document_id, path, fmt, groupe_id, filename)
    return {"id": document_id, "nom_fichier": filename, "statut_ingestion": "en_attente"}


def list_documents(groupe_id):
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, nom_fichier, format, statut_ingestion, nb_chunks, erreur_message, created_at "
            "FROM documents WHERE groupe_id=? ORDER BY created_at DESC",
            (groupe_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def get_document(document_id):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM documents WHERE id=?", (document_id,)
        ).fetchone()
    return dict(row) if row else None


def delete_document(document_id):
    doc = get_document(document_id)
    if not doc:
        raise ValueError("Document introuvable.")

    # La suppression en base fait foi ; le nettoyage du fichier et des vecteurs
    # est best-effort pour ne pas laisser d'incohérence si l'un d'eux échoue.
    with get_db() as conn:
        conn.execute("DELETE FROM documents WHERE id=?", (document_id,))

    try:
        if doc["chemin"] and os.path.exists(doc["chemin"]):
            os.remove(doc["chemin"])
    except OSError:
        logger.warning("Echec suppression fichier %s", doc["chemin"], exc_info=True)

    try:
        vectorstore_service.delete_by_document(document_id)
    except Exception:
        logger.warning("Echec purge Chroma pour le document %s", document_id, exc_info=True)

    return {"supprime": document_id}
