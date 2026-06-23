"""Génération de quiz (QCM + questions ouvertes) à partir d'un groupe.

Échantillonne des chunks du groupe, puis demande au LLM une sortie JSON stricte
contenant des questions sourcées, avec un niveau de difficulté paramétrable.
"""
import random

from services import llm_service, vectorstore_service
from services.db import get_db

SYSTEM_PROMPT = (
    "Tu es un générateur de quiz pédagogiques. À partir d'extraits de cours, génère "
    "des questions de qualité, strictement fondées sur le contenu fourni. Tu réponds "
    "UNIQUEMENT en JSON valide selon le schéma demandé, en français."
)

_SCHEMA = (
    '{\n'
    '  "qcm": [\n'
    '    {"question": "...", "options": ["A", "B", "C", "D"], '
    '"reponse_correcte": "B", "explication": "...", "source": "nom_fichier, p.X"}\n'
    '  ],\n'
    '  "questions_ouvertes": [\n'
    '    {"question": "...", "reponse_attendue": "...", "source": "nom_fichier, p.X"}\n'
    '  ]\n'
    '}'
)


def _echantillon_contenu(groupe_id, max_chunks=20, char_budget=40000):
    res = vectorstore_service.get_groupe_chunks(groupe_id, limit=200)
    documents = res.get("documents") or []
    metadatas = res.get("metadatas") or []
    paires = list(zip(metadatas, documents))
    random.shuffle(paires)

    textes, total = [], 0
    for meta, contenu in paires[:max_chunks]:
        if total + len(contenu) > char_budget:
            break
        nom = meta.get("nom_fichier", "document")
        page = meta.get("page", "?")
        textes.append(f"[{nom}, p.{page}]\n{contenu}")
        total += len(contenu)
    return "\n\n".join(textes)


def generer_quiz(groupe_id, difficulte="moyen", nb_qcm=5, nb_ouvertes=2):
    if difficulte not in ("facile", "moyen", "difficile"):
        difficulte = "moyen"

    with get_db() as conn:
        if not conn.execute(
            "SELECT id FROM groupes WHERE id=?", (groupe_id,)
        ).fetchone():
            raise ValueError("Groupe introuvable.")

    contenu = _echantillon_contenu(groupe_id)
    if not contenu.strip():
        raise ValueError("Aucun contenu indexé dans ce groupe.")

    user_msg = (
        f"Niveau de difficulté : {difficulte}.\n"
        f"Génère {nb_qcm} QCM (4 options, une seule bonne réponse) et "
        f"{nb_ouvertes} questions ouvertes.\n"
        f"Sortie STRICTEMENT au format JSON suivant :\n{_SCHEMA}\n\n"
        f"Contenu source :\n{contenu}"
    )
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_msg},
    ]
    quiz = llm_service.chat_completion_json(messages, max_tokens=2500)
    quiz["difficulte"] = difficulte
    return quiz
