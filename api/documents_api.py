"""Endpoints de gestion des documents (upload, listing, suppression)."""
from flask import Blueprint, jsonify, request

from services import document_service

documents_bp = Blueprint("documents", __name__, url_prefix="/api/documents")


@documents_bp.post("/upload")
def upload():
    groupe_id = request.form.get("groupe_id")
    if not groupe_id:
        return jsonify({"erreur": "Champ 'groupe_id' requis."}), 400

    # Supporte l'upload multiple : champ 'fichiers' (ou 'file' en repli).
    fichiers = request.files.getlist("fichiers") or request.files.getlist("file")
    if not fichiers:
        return jsonify({"erreur": "Aucun fichier fourni (champ 'fichiers')."}), 400

    resultats, erreurs = [], []
    for f in fichiers:
        try:
            resultats.append(document_service.save_and_ingest(groupe_id, f))
        except ValueError as e:
            erreurs.append({"fichier": f.filename, "erreur": str(e)})
    return jsonify({"documents": resultats, "erreurs": erreurs}), 201


@documents_bp.get("")
def lister():
    groupe_id = request.args.get("groupe_id")
    if not groupe_id:
        return jsonify({"erreur": "Paramètre 'groupe_id' requis."}), 400
    return jsonify(document_service.list_documents(groupe_id))


@documents_bp.get("/<document_id>")
def detail(document_id):
    doc = document_service.get_document(document_id)
    if not doc:
        return jsonify({"erreur": "Document introuvable."}), 404
    return jsonify(doc)


@documents_bp.delete("/<document_id>")
def supprimer(document_id):
    try:
        return jsonify(document_service.delete_document(document_id))
    except ValueError as e:
        return jsonify({"erreur": str(e)}), 404
