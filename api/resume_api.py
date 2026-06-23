"""Endpoint de génération de résumé : retourne du JSON ou un fichier PDF."""
import os

from flask import Blueprint, jsonify, request, send_file

from services import resume_service

resume_bp = Blueprint("resume", __name__, url_prefix="/api/resume")


@resume_bp.post("")
def resume():
    data = request.get_json(silent=True) or {}
    document_id = data.get("document_id")
    export_format = (data.get("format") or "json").lower()
    if not document_id:
        return jsonify({"erreur": "Champ 'document_id' requis."}), 400

    try:
        resultat = resume_service.generer_resume(document_id)
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 404

    # Export PDF optionnel : on renvoie le fichier en pièce jointe.
    if export_format == "pdf":
        chemin_pdf = resume_service.exporter_pdf(resultat["document"], resultat["resume"])
        nom_telechargement = f"resume_{os.path.splitext(resultat['document'])[0]}.pdf"
        return send_file(
            chemin_pdf,
            mimetype="application/pdf",
            as_attachment=True,
            download_name=nom_telechargement,
        )

    return jsonify(resultat)
