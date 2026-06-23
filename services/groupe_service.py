"""CRUD des groupes thématiques.

La suppression d'un groupe efface en cascade ses documents (SQLite), supprime
les fichiers physiques associés et purge les chunks correspondants dans Chroma.
"""
import logging
import os
import uuid

from services import vectorstore_service
from services.db import get_db

logger = logging.getLogger(__name__)


def create_groupe(nom, description=None):
    if not nom or not nom.strip():
        raise ValueError("Le nom du groupe est requis.")
    groupe_id = str(uuid.uuid4())
    with get_db() as conn:
        conn.execute(
            "INSERT INTO groupes (id, nom, description) VALUES (?, ?, ?)",
            (groupe_id, nom.strip(), description),
        )
    return {"id": groupe_id, "nom": nom.strip(), "description": description}


def list_groupes():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT g.id, g.nom, g.description, g.created_at, "
            "       (SELECT COUNT(*) FROM documents d WHERE d.groupe_id = g.id) AS nb_documents "
            "FROM groupes g ORDER BY g.created_at DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def rename_groupe(groupe_id, nom=None, description=None):
    with get_db() as conn:
        if not conn.execute(
            "SELECT id FROM groupes WHERE id=?", (groupe_id,)
        ).fetchone():
            raise ValueError("Groupe introuvable.")
        conn.execute(
            "UPDATE groupes SET nom = COALESCE(?, nom), description = COALESCE(?, description) "
            "WHERE id = ?",
            (nom.strip() if nom else None, description, groupe_id),
        )
        row = conn.execute(
            "SELECT id, nom, description FROM groupes WHERE id = ?", (groupe_id,)
        ).fetchone()
    return dict(row)


def delete_groupe(groupe_id):
    with get_db() as conn:
        if not conn.execute(
            "SELECT id FROM groupes WHERE id=?", (groupe_id,)
        ).fetchone():
            raise ValueError("Groupe introuvable.")
        documents = conn.execute(
            "SELECT chemin FROM documents WHERE groupe_id=?", (groupe_id,)
        ).fetchall()
        conn.execute("DELETE FROM groupes WHERE id=?", (groupe_id,))  # CASCADE -> documents

    for doc in documents:  # suppression des fichiers physiques
        try:
            if doc["chemin"] and os.path.exists(doc["chemin"]):
                os.remove(doc["chemin"])
        except OSError:
            pass

    # Purge des chunks dans Chroma (best-effort : la suppression SQLite fait foi ;
    # d'éventuels vecteurs orphelins restent filtrés par groupe_id).
    try:
        vectorstore_service.delete_by_groupe(groupe_id)
    except Exception:
        logger.warning("Echec purge Chroma pour le groupe %s", groupe_id, exc_info=True)
    return {"supprime": groupe_id}
