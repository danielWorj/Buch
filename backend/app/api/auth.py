from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import cache
from app.core.config import settings
from app.core.db import get_db
from app.core.deps import utilisateur_courant
from app.core.security import COOKIE_NAME, creer_jeton, verifier_code
from app.models import Faculte, Filiere, Niveau, Utilisateur

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    matricule: str = Field(min_length=2, max_length=40)
    code: str = Field(min_length=4, max_length=40)


async def moi(db: AsyncSession, u: Utilisateur) -> dict:
    f = await db.get(Faculte, u.faculte_id) if u.faculte_id else None
    fil = await db.get(Filiere, u.filiere_id) if u.filiere_id else None
    niv = await db.get(Niveau, u.niveau_id) if u.niveau_id else None
    return {
        "id": u.id,
        "nom": u.nom,
        "matricule": u.matricule,
        "role": u.role.value,
        "faculte": {"id": f.id, "nom": f.nom, "sigle": f.sigle} if f else None,
        "classe": {"filiere": {"id": fil.id, "nom": fil.nom}, "niveau": {"id": niv.id, "code": niv.code}}
        if fil and niv
        else None,
    }


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "?"
    if await cache.limite(f"rl:login:{ip}", settings.login_essais_max, 900):
        raise HTTPException(429, "Trop de tentatives. Réessayez dans 15 minutes.")
    candidats = (
        await db.scalars(
            select(Utilisateur).where(
                func.upper(Utilisateur.matricule) == body.matricule.strip().upper(), Utilisateur.actif
            )
        )
    ).all()
    user = next((u for u in candidats if verifier_code(u.code_hash, body.code)), None)
    if not user:
        raise HTTPException(401, "Matricule ou code de connexion incorrect.")
    if user.faculte_id and not (await db.get(Faculte, user.faculte_id)).actif:
        raise HTTPException(403, "Cette faculté est désactivée.")
    user.dernier_acces = datetime.now(UTC)
    await db.commit()
    response.set_cookie(
        COOKIE_NAME,
        creer_jeton(user.id),
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.jwt_expire_hours * 3600,
        path="/",
    )
    return await moi(db, user)


@router.post("/logout", status_code=204)
async def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")


@router.get("/me")
async def me(user: Utilisateur = Depends(utilisateur_courant), db: AsyncSession = Depends(get_db)):
    return await moi(db, user)
