import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import settings

_hasher = PasswordHasher()
# Sans 0/O, 1/I/L : les codes sont souvent recopiés à la main ou dictés.
_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
COOKIE_NAME = "annalia_session"


def generer_code(prefixe: str) -> str:
    """Code de connexion lié à l'établissement, ex. FS-7KQ4-M9TZ."""
    bloc = lambda: "".join(secrets.choice(_ALPHABET) for _ in range(4))  # noqa: E731
    return f"{prefixe.upper()}-{bloc()}-{bloc()}"


def normaliser_code(code: str) -> str:
    return code.strip().upper().replace(" ", "")


def hacher_code(code: str) -> str:
    return _hasher.hash(normaliser_code(code))


def verifier_code(code_hash: str, code: str) -> bool:
    try:
        return _hasher.verify(code_hash, normaliser_code(code))
    except (VerifyMismatchError, InvalidHashError):
        return False


def creer_jeton(utilisateur_id: int) -> str:
    now = datetime.now(UTC)
    payload = {"sub": str(utilisateur_id), "iat": now, "exp": now + timedelta(hours=settings.jwt_expire_hours)}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def lire_jeton(token: str) -> int | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
