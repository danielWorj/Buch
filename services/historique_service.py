"""Historique persistant des conversations (table `historique`).

Sert à la fois à fournir le contexte conversationnel récent au LLM et à exposer
l'historique complet via l'API. L'historique est organisé par groupe thématique.
"""
import json
import uuid

from services.db import get_db


def ajouter_message(groupe_id, role, contenu, sources=None):
    msg_id = str(uuid.uuid4())
    with get_db() as conn:
        conn.execute(
            "INSERT INTO historique (id, groupe_id, role, contenu, sources) "
            "VALUES (?, ?, ?, ?, ?)",
            (msg_id, groupe_id, role, contenu, json.dumps(sources) if sources else None),
        )
    return msg_id


def derniers_messages(groupe_id, limit=6):
    """Derniers messages (ordre chronologique) pour alimenter le contexte LLM."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT role, contenu FROM historique WHERE groupe_id=? "
            "ORDER BY created_at DESC LIMIT ?",
            (groupe_id, limit),
        ).fetchall()
    return list(reversed([dict(r) for r in rows]))


def historique_complet(groupe_id=None, limit=100):
    with get_db() as conn:
        if groupe_id:
            rows = conn.execute(
                "SELECT id, groupe_id, role, contenu, sources, created_at FROM historique "
                "WHERE groupe_id=? ORDER BY created_at ASC LIMIT ?",
                (groupe_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, groupe_id, role, contenu, sources, created_at FROM historique "
                "ORDER BY created_at ASC LIMIT ?",
                (limit,),
            ).fetchall()

    result = []
    for r in rows:
        d = dict(r)
        if d.get("sources"):
            try:
                d["sources"] = json.loads(d["sources"])
            except (json.JSONDecodeError, TypeError):
                d["sources"] = None
        result.append(d)
    return result
