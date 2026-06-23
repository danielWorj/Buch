"""Point d'entrée unique de l'application RAG.

Lance toute l'API Flask : initialisation de la base SQLite, enregistrement des
blueprints (groupes, documents, chat, résumé, quiz, historique) et configuration
globale (CORS, taille max d'upload, gestion d'erreurs).

Application mono-utilisateur : pas d'authentification ni de comptes séparés.

Démarrage :  python main.py
"""
from flask import Flask, jsonify
from flask_cors import CORS

import config
from services.db import init_db

from api.groupes_api import groupes_bp
from api.documents_api import documents_bp
from api.chat_api import chat_bp
from api.resume_api import resume_bp
from api.quiz_api import quiz_bp
from api.historique_api import historique_bp


def create_app():
    """Construit et configure l'application Flask (application factory)."""
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_CONTENT_LENGTH

    # CORS ouvert pour permettre au frontend (React/Streamlit) de consommer l'API.
    CORS(app)

    # Création des tables SQLite si elles n'existent pas encore (idempotent).
    init_db()

    # Enregistrement de tous les blueprints de l'API.
    app.register_blueprint(groupes_bp)
    app.register_blueprint(documents_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(resume_bp)
    app.register_blueprint(quiz_bp)
    app.register_blueprint(historique_bp)

    @app.get("/api/health")
    def health():
        """Sonde de disponibilité (monitoring / vérification rapide)."""
        return jsonify({"statut": "ok"})

    @app.errorhandler(413)
    def fichier_trop_volumineux(_):
        limite_mo = config.MAX_CONTENT_LENGTH // (1024 * 1024)
        return jsonify({"erreur": f"Fichier trop volumineux (max {limite_mo} Mo)."}), 413

    @app.errorhandler(500)
    def erreur_interne(_):
        return jsonify({"erreur": "Erreur interne du serveur."}), 500

    return app


# Instance au niveau module (utilisable par un serveur WSGI : gunicorn main:app).
app = create_app()


if __name__ == "__main__":
    # Serveur de développement. En production, utiliser gunicorn/uwsgi.
    app.run(host="0.0.0.0", port=5000, debug=True)
