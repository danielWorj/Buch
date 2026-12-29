"""Les tests tournent sur une base PostgreSQL dédiée (annalia_test), recréée à chaque session."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

import asyncpg
import pytest

BASE_URL = os.environ.get("DATABASE_URL", "postgresql+asyncpg://annalia:annalia@localhost:5432/annalia")
TEST_URL = BASE_URL.rsplit("/", 1)[0] + "/annalia_test"
os.environ["DATABASE_URL"] = TEST_URL
os.environ.setdefault("UPLOAD_DIR", str(Path(__file__).parent / ".uploads"))
os.environ["SEED_DEMO"] = "false"
os.environ["SUPERADMIN_MATRICULE"] = "ROOT"
os.environ["SUPERADMIN_CODE"] = "SA-TEST-ROOT"
os.environ["PROPOSITIONS_PAR_JOUR"] = "1000"
os.environ["LOGIN_ESSAIS_MAX"] = "1000"


async def _recreer_base() -> None:
    u = urlparse(BASE_URL.replace("+asyncpg", ""))
    conn = await asyncpg.connect(
        user=u.username, password=u.password, host=u.hostname, port=u.port or 5432, database=u.path.lstrip("/")
    )
    await conn.execute("DROP DATABASE IF EXISTS annalia_test WITH (FORCE)")
    await conn.execute("CREATE DATABASE annalia_test")
    await conn.close()


def pytest_sessionstart(session):
    asyncio.run(_recreer_base())
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        check=True,
        cwd=Path(__file__).parent.parent,
        env=os.environ.copy(),
    )


@pytest.fixture(scope="session")
async def app():
    from app.bootstrap import initialiser
    from app.core import cache
    from app.main import app as fastapi_app

    await cache.redis.flushdb()
    await initialiser()
    return fastapi_app


@pytest.fixture
async def client(app):
    import httpx

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
async def make_client(app):
    """Plusieurs clients indépendants (un par compte connecté)."""
    import httpx

    clients = []

    def factory():
        c = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
        clients.append(c)
        return c

    yield factory
    for c in clients:
        await c.aclose()
