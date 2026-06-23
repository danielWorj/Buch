"""Génération des embeddings via Sentence Transformers (all-MiniLM-L6-v2).

Le modèle (≈ 80 Mo) est coûteux à charger : on le charge une seule fois via un
singleton paresseux protégé par un verrou.
"""
import threading

import config

_model = None
_lock = threading.Lock()


def _get_model():
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                from sentence_transformers import SentenceTransformer

                _model = SentenceTransformer(config.EMBEDDING_MODEL)
    return _model


def embed_texts(texts):
    """Encode une liste de textes -> liste de vecteurs (list[list[float]])."""
    model = _get_model()
    vectors = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    return vectors.tolist()


def embed_text(text):
    """Encode un seul texte -> un vecteur (list[float])."""
    return embed_texts([text])[0]
