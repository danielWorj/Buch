"""Application d'administration du super admin : facultés et vue globale.

Pour agir dans une faculté (référentiel, contenus, comptes), le super admin utilise les routes /api/admin
avec l'en-tête X-Faculte.
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import cache
from app.core.db import get_db
from app.core.deps import superadmin
from app.models import Corrige, Epreuve, Faculte, Role, Signalement, Statut, StatutSignalement, Utilisateur

router = APIRouter(prefix="/api/superadmin", tags=["superadmin"], dependencies=[Depends(superadmin)])


class FaculteIn(BaseModel):
    nom: str = Field(min_length=2, max_length=200)
    sigle: str = Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9]+$")
    ville: str | None = Field(None, max_length=100)
    actif: bool = True


def _compte(role: Role):
    return (
        select(func.count(Utilisateur.id))
        .where(Utilisateur.faculte_id == Faculte.id, Utilisateur.role == role)
        .correlate(Faculte)
        .scalar_subquery()
    )


@router.get("/facultes")
async def facultes(db: AsyncSession = Depends(get_db)):
    nb_ep = (
        select(func.count(Epreuve.id))
        .where(Epreuve.faculte_id == Faculte.id, Epreuve.statut == Statut.publie)
        .correlate(Faculte)
        .scalar_subquery()
    )
    nb_att = (
        select(func.count(Epreuve.id))
        .where(Epreuve.faculte_id == Faculte.id, Epreuve.statut == Statut.en_attente)
        .correlate(Faculte)
        .scalar_subquery()
    )
    rows = await db.execute(
        select(Faculte, nb_ep, nb_att, _compte(Role.admin), _compte(Role.delegue)).order_by(Faculte.nom)
    )
    return [
        {
            "id": f.id,
            "nom": f.nom,
            "sigle": f.sigle,
            "ville": f.ville,
            "actif": f.actif,
            "epreuves": e,
            "en_attente": a,
            "admins": na,
            "delegues": nd,
        }
        for f, e, a, na, nd in rows
    ]


@router.post("/facultes", status_code=201)
async def creer(body: FaculteIn, db: AsyncSession = Depends(get_db)):
    f = Faculte(nom=body.nom.strip(), sigle=body.sigle.upper(), ville=body.ville, actif=body.actif)
    db.add(f)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "Ce sigle est déjà utilisé.") from exc
    await cache.invalider_public()
    return {"id": f.id}


@router.patch("/facultes/{id_}")
async def modifier(id_: int, body: FaculteIn, db: AsyncSession = Depends(get_db)):
    f = await db.get(Faculte, id_)
    if not f:
        raise HTTPException(404, "Faculté introuvable.")
    f.nom, f.sigle, f.ville, f.actif = body.nom.strip(), body.sigle.upper(), body.ville, body.actif
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "Ce sigle est déjà utilisé.") from exc
    await cache.invalider_public()
    return {"id": f.id}


@router.delete("/facultes/{id_}", status_code=204)
async def supprimer(id_: int, db: AsyncSession = Depends(get_db)):
    f = await db.get(Faculte, id_)
    if not f:
        raise HTTPException(404, "Faculté introuvable.")
    if await db.scalar(select(func.count(Epreuve.id)).where(Epreuve.faculte_id == id_)):
        raise HTTPException(409, "Cette faculté contient des épreuves : désactivez-la plutôt.")
    await db.delete(f)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "Videz d'abord le référentiel de cette faculté.") from exc
    await cache.invalider_public()


@router.get("/stats")
async def stats(db: AsyncSession = Depends(get_db)):
    q = lambda stmt: db.scalar(stmt)  # noqa: E731
    return {
        "facultes": await q(select(func.count(Faculte.id))),
        "epreuves": await q(select(func.count(Epreuve.id)).where(Epreuve.statut == Statut.publie)),
        "corriges": await q(select(func.count(Corrige.id)).where(Corrige.statut == Statut.publie)),
        "en_attente": await q(select(func.count(Epreuve.id)).where(Epreuve.statut == Statut.en_attente))
        + await q(select(func.count(Corrige.id)).where(Corrige.statut == Statut.en_attente)),
        "signalements": await q(
            select(func.count(Signalement.id)).where(Signalement.statut == StatutSignalement.ouvert)
        ),
        "admins": await q(select(func.count(Utilisateur.id)).where(Utilisateur.role == Role.admin)),
        "delegues": await q(select(func.count(Utilisateur.id)).where(Utilisateur.role == Role.delegue)),
        "telechargements": await q(select(func.coalesce(func.sum(Epreuve.telechargements), 0))),
    }
