"""Appels au LLM via l'API Groq (modèle llama-3.3-70b-versatile).

Expose un appel de complétion standard et une variante "mode JSON" qui force
une sortie JSON valide (utilisée pour la génération de quiz).
"""
import json
import threading

import config

_client = None
_lock = threading.Lock()


def _get_client():
    global _client
    if _client is None:
        with _lock:
            if _client is None:
                from groq import Groq

                if not config.GROQ_API_KEY:
                    raise RuntimeError("GROQ_API_KEY non configurée (voir le fichier .env).")
                _client = Groq(api_key=config.GROQ_API_KEY)
    return _client


def chat_completion(messages, temperature=None, max_tokens=None, json_mode=False):
    """Appelle l'API Groq et retourne le texte de la réponse."""
    client = _get_client()
    kwargs = {
        "model": config.LLM_MODEL,
        "messages": messages,
        "temperature": config.LLM_TEMPERATURE if temperature is None else temperature,
        "max_tokens": config.LLM_MAX_TOKENS if max_tokens is None else max_tokens,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    resp = client.chat.completions.create(**kwargs)
    return resp.choices[0].message.content


def chat_completion_json(messages, temperature=None, max_tokens=None):
    """Force une sortie JSON et la parse de façon défensive."""
    raw = chat_completion(messages, temperature=temperature, max_tokens=max_tokens, json_mode=True)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        start, end = raw.find("{"), raw.rfind("}")
        if start != -1 and end != -1:
            return json.loads(raw[start : end + 1])
        raise
