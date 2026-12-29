"""Cache Redis des réponses publiques.

Toutes les clés publiques incluent un numéro de version. Chaque modification d'un contenu publié
ou du référentiel incrémente cette version : les anciennes entrées ne sont plus jamais lues et
expirent seules. On n'affiche donc jamais de données périmées après une publication.
"""

import hashlib
import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi.encoders import jsonable_encoder
from redis.asyncio import Redis

from app.core.config import settings

log = logging.getLogger(__name__)
redis: Redis = Redis.from_url(settings.redis_url, decode_responses=True)
VERSION_KEY = "pub:version"


async def version() -> str:
    try:
        return await redis.get(VERSION_KEY) or "0"
    except Exception:  # Redis indisponible : on sert sans cache
        return "nocache"


async def invalider_public() -> None:
    try:
        await redis.incr(VERSION_KEY)
    except Exception:
        log.warning("Impossible d'invalider le cache public (Redis indisponible)")


async def cached(nom: str, params: dict[str, Any], builder: Callable[[], Awaitable[Any]]) -> Any:
    async def build():
        # Même encodage (dates ISO…) que la réponse servie depuis le cache : l'ETag reste stable.
        return jsonable_encoder(await builder())

    v = await version()
    if v == "nocache":
        return await build()
    digest = hashlib.sha1(json.dumps(params, sort_keys=True, default=str).encode()).hexdigest()
    key = f"pub:{v}:{nom}:{digest}"
    try:
        hit = await redis.get(key)
        if hit is not None:
            return json.loads(hit)
    except Exception:
        return await build()
    data = await build()
    try:
        await redis.set(key, json.dumps(data), ex=settings.cache_ttl_seconds)
    except Exception:
        pass
    return data


async def limite(cle: str, maximum: int, fenetre_s: int) -> bool:
    """Compteur à fenêtre fixe. Renvoie True si la limite est dépassée."""
    try:
        n = await redis.incr(cle)
        if n == 1:
            await redis.expire(cle, fenetre_s)
        return n > maximum
    except Exception:
        return False
