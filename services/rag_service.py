"""Cœur du RAG : retrieval filtré par groupe + génération de la réponse sourcée.

Étapes : embedding de la question -> recherche vectorielle confinée au groupe ->
construction du contexte -> appel LLM -> réponse + liste des sources.
"""
from services import embedding_service, llm_service, vectorstore_service

SYSTEM_PROMPT = (
    "Tu es un assistant pédagogique. Tu réponds UNIQUEMENT à partir du contexte "
    "fourni (extraits des documents de l'étudiant). Si l'information n'est pas "
    "présente dans le contexte, dis-le clairement plutôt que d'inventer. "
    "Cite tes sources sous la forme [nom_fichier, p.X]. Réponds en français, de "
    "façon claire et structurée."
)


def _build_context(query_result):
    """Construit le bloc de contexte et la liste des sources depuis le résultat Chroma."""
    documents = (query_result.get("documents") or [[]])[0]
    metadatas = (query_result.get("metadatas") or [[]])[0]
    blocs, sources = [], []
    for i, (contenu, meta) in enumerate(zip(documents, metadatas), start=1):
        nom = meta.get("nom_fichier", "document")
        page = meta.get("page", "?")
        blocs.append(f"[Source {i} — {nom}, p.{page}]\n{contenu}")
        sources.append(
            {"nom_fichier": nom, "page": page, "document_id": meta.get("document_id")}
        )
    return "\n\n".join(blocs), sources


def answer_question(question, groupe_id, history=None):
    """Retourne {'reponse': str, 'sources': list}."""
    q_emb = embedding_service.embed_text(question)
    results = vectorstore_service.query(q_emb, groupe_id=groupe_id)
    context, sources = _build_context(results)

    if not context:
        return {
            "reponse": "Aucun document pertinent n'a été trouvé dans ce groupe pour répondre à la question.",
            "sources": [],
        }

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for h in history or []:
        messages.append({"role": h["role"], "content": h["contenu"]})
    messages.append(
        {"role": "user", "content": f"Contexte :\n{context}\n\nQuestion : {question}"}
    )

    reponse = llm_service.chat_completion(messages)
    return {"reponse": reponse, "sources": sources}
