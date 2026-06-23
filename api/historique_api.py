"""Endpoint de récupération de l'historique de session (conversations)."""
from flask import Blueprint, jsonify, request

from services import historique_service

historique_bp = Blueprint("historique", __name__, url_prefix="/api/historique")


@historique_bp.get("")
def historique():
    # Filtre optionnel par groupe ; sinon, tout l'historique.
    groupe_id = request.args.get("groupe_id")
    messages = historique_service.historique_complet(groupe_id)
    return jsonify({"historique": messages})
