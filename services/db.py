"""Couche d'accès à la base relationnelle SQLite.

Fournit la connexion, un gestionnaire de contexte transactionnel et
l'initialisation du schéma (groupes, documents, historique).

Application mono-utilisateur : aucune notion de compte ; les données sont
seulement organisées par groupes thématiques.
"""
import sqlite3
from contextlib import contextmanager

import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS groupes (
    id          TEXT PRIMARY KEY,
    nom         TEXT NOT NULL,
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
    id               TEXT PRIMARY KEY,
    nom_fichier      TEXT NOT NULL,
    chemin           TEXT NOT NULL,
    format           TEXT NOT NULL,
    statut_ingestion TEXT NOT NULL DEFAULT 'en_attente',  -- en_attente|en_cours|termine|erreur
    nb_chunks        INTEGER DEFAULT 0,
    erreur_message   TEXT,
    groupe_id        TEXT NOT NULL,
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (groupe_id) REFERENCES groupes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS historique (
    id         TEXT PRIMARY KEY,
    groupe_id  TEXT,
    role       TEXT NOT NULL,   -- 'user' | 'assistant'
    contenu    TEXT NOT NULL,
    sources    TEXT,            -- JSON des sources (optionnel)
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (groupe_id) REFERENCES groupes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_groupe ON documents(groupe_id);
CREATE INDEX IF NOT EXISTS idx_hist_groupe      ON historique(groupe_id);
"""


def get_connection():
    """Ouvre une connexion SQLite (sûre entre threads pour ce MVP)."""
    conn = sqlite3.connect(config.SQLITE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def get_db():
    """Gestionnaire de contexte : commit automatique, rollback en cas d'erreur."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    """Crée les tables et index si elles n'existent pas encore."""
    with get_db() as conn:
        conn.executescript(SCHEMA)
