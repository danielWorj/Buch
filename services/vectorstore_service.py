"""Accès à la base vectorielle ChromaDB (persistante).

Toutes les opérations exploitent le filtrage natif par métadonnées de Chroma,
ce qui assure le confinement au `groupe_id` sélectionné lors du retrieval
(aucune fuite inter-groupes : une question dans un groupe ne pioche que dans
les documents de ce groupe).
"""
import threading

import config

_client = None
_collection = None
_lock = threading.Lock()


def _get_collection():
    global _client, _collection
    if _collection is None:
        with _lock:
            if _collection is None:
                import chromadb

                _client = chromadb.PersistentClient(path=str(config.CHROMA_DIR))
                _collection = _client.get_or_create_collection(
                    name=config.CHROMA_COLLECTION,
                    metadata={"hnsw:space": "cosine"},  # similarité cosinus
                )
    return _collection


def _build_where(groupe_id=None, document_id=None):
    """Construit le filtre de métadonnées (combiné via $and si nécessaire)."""
    conditions = []
    if groupe_id:
        conditions.append({"groupe_id": groupe_id})
    if document_id:
        conditions.append({"document_id": document_id})
    if not conditions:
        return None
    return conditions[0] if len(conditions) == 1 else {"$and": conditions}


def add_chunks(ids, embeddings, documents, metadatas):
    """Insère un lot de chunks (texte stocké dans `documents`)."""
    col = _get_collection()
    with _lock:
        col.add(ids=ids, embeddings=embeddings, documents=documents, metadatas=metadatas)


def query(query_embedding, groupe_id=None, document_id=None, n_results=None):
    """Recherche par similarité, filtrée par groupe/document."""
    col = _get_collection()
    return col.query(
        query_embeddings=[query_embedding],
        where=_build_where(groupe_id, document_id),
        n_results=n_results or config.TOP_K,
    )


def get_document_chunks(document_id, limit=None):
    """Récupère tous les chunks d'un document (pour le résumé)."""
    col = _get_collection()
    return col.get(where=_build_where(document_id=document_id), limit=limit)


def get_groupe_chunks(groupe_id, limit=200):
    """Récupère un échantillon de chunks d'un groupe (pour les quiz)."""
    col = _get_collection()
    return col.get(where=_build_where(groupe_id=groupe_id), limit=limit)


def delete_by_document(document_id):
    col = _get_collection()
    with _lock:
        col.delete(where={"document_id": document_id})


def delete_by_groupe(groupe_id):
    col = _get_collection()
    with _lock:
        col.delete(where={"groupe_id": groupe_id})
