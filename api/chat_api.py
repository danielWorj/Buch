"""Endpoint du chatbot RAG : reçoit une question, répond et persiste l'échange."""
from flask import Blueprint, jsonify, request

from services import historique_service, rag_service

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")


@chat_bp.post("")
def chat():
    data = request.get_json(silent=True) or {}
    question = (data.get("message") or "").strip()
    groupe_id = data.get("groupe_id")
    if not question or not groupe_id:
        return jsonify({"erreur": "Champs 'message' et 'groupe_id' requis."}), 400

    historique = historique_service.derniers_messages(groupe_id)
    resultat = rag_service.answer_question(question, groupe_id, history=historique)

    # Persistance de l'échange (question + réponse sourcée).
    historique_service.ajouter_message(groupe_id, "user", question)
    historique_service.ajouter_message(
        groupe_id, "assistant", resultat["reponse"], resultat["sources"]
    )
    return jsonify(resultat)
