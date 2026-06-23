"""Pipeline d'ingestion d'un document.

Orchestration : parsing -> chunking -> embeddings -> stockage vectoriel, avec
mise à jour du statut en base (`en_attente` -> `en_cours` -> `termine`/`erreur`).
L'ingestion s'exécute dans un thread de fond pour ne pas bloquer la requête
d'upload (cible : 200 pages en < 2 min).
"""
import threading
import uuid

from services import chunking_service, embedding_service, parsing_service, vectorstore_service
from services.db import get_db


def _set_status(document_id, statut, nb_chunks=None, erreur=None):
    with get_db() as conn:
        if nb_chunks is not None:
            conn.execute(
                "UPDATE documents SET statut_ingestion=?, nb_chunks=?, erreur_message=? WHERE id=?",
                (statut, nb_chunks, erreur, document_id),
            )
        else:
            conn.execute(
                "UPDATE documents SET statut_ingestion=?, erreur_message=? WHERE id=?",
                (statut, erreur, document_id),
            )


def _ingest(document_id, path, fmt, groupe_id, nom_fichier):
    try:
        _set_status(document_id, "en_cours")

        pages = parsing_service.parse_document(path, fmt)          # 1. Parsing
        page_chunks = chunking_service.chunk_pages(pages)          # 2. Chunking
        if not page_chunks:
            _set_status(document_id, "termine", nb_chunks=0)
            return

        textes = [contenu for _, contenu in page_chunks]
        embeddings = embedding_service.embed_texts(textes)         # 3. Embeddings

        ids, metadatas = [], []                                    # 4. Métadonnées
        for page_num, _contenu in page_chunks:
            chunk_id = str(uuid.uuid4())
            ids.append(chunk_id)
            metadatas.append(
                {
                    "chunk_id": chunk_id,
                    "document_id": document_id,
                    "groupe_id": groupe_id,
                    "nom_fichier": nom_fichier,
                    "page": page_num,
                }
            )

        vectorstore_service.add_chunks(ids, embeddings, textes, metadatas)  # 5. Stockage
        _set_status(document_id, "termine", nb_chunks=len(ids))
    except Exception as exc:  # capture large : on trace l'erreur côté document
        _set_status(document_id, "erreur", erreur=str(exc))


def ingest_document_async(document_id, path, fmt, groupe_id, nom_fichier):
    """Lance l'ingestion dans un thread démon."""
    thread = threading.Thread(
        target=_ingest,
        args=(document_id, path, fmt, groupe_id, nom_fichier),
        daemon=True,
    )
    thread.start()
