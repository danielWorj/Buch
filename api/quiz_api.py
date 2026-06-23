"""Endpoint de génération de quiz (QCM + questions ouvertes) depuis un groupe."""
from flask import Blueprint, jsonify, request

from services import quiz_service

quiz_bp = Blueprint("quiz", __name__, url_prefix="/api/quiz")


@quiz_bp.post("")
def quiz():
    data = request.get_json(silent=True) or {}
    groupe_id = data.get("groupe_id")
    if not groupe_id:
        return jsonify({"erreur": "Champ 'groupe_id' requis."}), 400

    difficulte = (data.get("difficulte") or "moyen").lower()
    nb_qcm = int(data.get("nb_qcm", 5))
    nb_ouvertes = int(data.get("nb_ouvertes", 2))

    try:
        resultat = quiz_service.generer_quiz(
            groupe_id, difficulte=difficulte, nb_qcm=nb_qcm, nb_ouvertes=nb_ouvertes
        )
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 404

    return jsonify(resultat)
