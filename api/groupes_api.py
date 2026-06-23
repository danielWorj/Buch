"""Endpoints de gestion des groupes thématiques."""
from flask import Blueprint, jsonify, request

from services import groupe_service

groupes_bp = Blueprint("groupes", __name__, url_prefix="/api/groupes")


@groupes_bp.post("")
def creer():
    data = request.get_json(silent=True) or {}
    try:
        groupe = groupe_service.create_groupe(data.get("nom"), data.get("description"))
        return jsonify(groupe), 201
    except ValueError as e:
        return jsonify({"erreur": str(e)}), 400


@groupes_bp.get("")
def lister():
    return jsonify(groupe_service.list_groupes())


@groupes_bp.patch("/<groupe_id>")
def renommer(groupe_id):
    data = request.get_json(silent=True) or {}
    try:
        return jsonify(
            groupe_service.rename_groupe(groupe_id, data.get("nom"), data.get("description"))
        )
    except ValueError as e:
        return jsonify({"erreur": str(e)}), 404


@groupes_bp.delete("/<groupe_id>")
def supprimer(groupe_id):
    try:
        return jsonify(groupe_service.delete_groupe(groupe_id))
    except ValueError as e:
        return jsonify({"erreur": str(e)}), 404
