import hashlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

from app.api import admin, auth, public, superadmin, vitrine
from app.bootstrap import initialiser
from app.core.config import settings

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await initialiser()
    yield


app = FastAPI(
    title="Annalia API", version="0.1.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json"
)


class CacheHttp(BaseHTTPMiddleware):
    """Cache HTTP des lectures publiques : ETag + réponse 304 si rien n'a changé.

    Les clients (navigateur, service worker) revalident sans retélécharger la réponse.
    Les routes d'administration ne sont jamais mises en cache.
    """

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if not path.startswith("/api/"):
            return response
        if (
            request.method != "GET"
            or not path.startswith("/api/public/")
            or path.startswith(("/api/public/fichiers", "/api/public/medias"))
            or response.status_code != 200
        ):
            if "cache-control" not in response.headers:
                response.headers["Cache-Control"] = "no-store"
            return response
        body = b"".join([chunk async for chunk in response.body_iterator])
        etag = '"' + hashlib.sha1(body).hexdigest()[:20] + '"'
        headers = {k: v for k, v in response.headers.items() if k.lower() != "content-length"}
        headers |= {"ETag": etag, "Cache-Control": "public, max-age=30, stale-while-revalidate=300"}
        if request.headers.get("if-none-match") == etag:
            return Response(status_code=304, headers={"ETag": etag, "Cache-Control": headers["Cache-Control"]})
        return Response(content=body, status_code=200, headers=headers, media_type=response.media_type)


app.add_middleware(CacheHttp)
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(public.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(superadmin.router)
app.include_router(vitrine.public)
app.include_router(vitrine.gestion_router)


@app.get("/api/health")
async def health():
    return {"ok": True, "env": settings.env}
