"""API publique : annuaire en accès libre et propositions sans compte."""

import re
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import cache, storage
from app.core.config import settings
from app.core.db import get_db
from app.core.text import annee_valide
from app.models import (
    Corrige,
    Departement,
    Enseignant,
    Epreuve,
    Faculte,
    Filiere,
    Matiere,
    Niveau,
    Signalement,
    Source,
    Statut,
    TypeEpreuve,
)
from app.services import (
    corrige_dict,
    corrige_officiel,
    enseignant_par_defaut,
    epreuve_dict,
    filtrer,
    incrementer,
    indexer,
    nb_corriges,
    trier,
)

router = APIRouter(prefix="/api/public", tags=["public"])


# ---------------------------------------------------------------- Référentiel


@router.get("/facultes")
async def facultes(db: AsyncSession = Depends(get_db)):
    async def build():
        nb = (
            select(func.count(Epreuve.id))
            .where(Epreuve.faculte_id == Faculte.id, Epreuve.statut == Statut.publie)
            .correlate(Faculte)
            .scalar_subquery()
        )
        rows = await db.execute(select(Faculte, nb).where(Faculte.actif).order_by(Faculte.nom))
        return [{"id": f.id, "nom": f.nom, "sigle": f.sigle, "ville": f.ville, "nb_epreuves": n} for f, n in rows]

    return await cache.cached("facultes", {}, build)


async def referentiel_faculte(db: AsyncSession, faculte_id: int) -> dict:
    deps = (
        await db.scalars(select(Departement).where(Departement.faculte_id == faculte_id).order_by(Departement.nom))
    ).all()
    dep_ids = [d.id for d in deps]
    filieres = (
        (await db.scalars(select(Filiere).where(Filiere.departement_id.in_(dep_ids)).order_by(Filiere.nom)))
        .unique()
        .all()
    )
    niveaux = (
        await db.scalars(select(Niveau).where(Niveau.faculte_id == faculte_id).order_by(Niveau.ordre, Niveau.code))
    ).all()
    matieres = (
        (
            await db.scalars(
                select(Matiere).where(Matiere.filiere_id.in_([f.id for f in filieres])).order_by(Matiere.code)
            )
        )
        .unique()
        .all()
    )
    enseignants = (
        (
            await db.scalars(
                select(Enseignant).where(Enseignant.faculte_id == faculte_id, Enseignant.actif).order_by(Enseignant.nom)
            )
        )
        .unique()
        .all()
    )
    return {
        "departements": [{"id": d.id, "nom": d.nom, "code": d.code} for d in deps],
        "filieres": [{"id": f.id, "nom": f.nom, "code": f.code, "departement_id": f.departement_id} for f in filieres],
        "niveaux": [{"id": n.id, "code": n.code, "libelle": n.libelle, "ordre": n.ordre} for n in niveaux],
        "matieres": [
            {
                "id": m.id,
                "code": m.code,
                "intitule": m.intitule,
                "semestre": m.semestre,
                "filiere_id": m.filiere_id,
                "niveau_id": m.niveau_id,
                "departement_id": m.filiere.departement_id,
            }
            for m in matieres
        ],
        "enseignants": [
            {"id": e.id, "nom": e.nom, "departement_ids": [d.id for d in e.departements]} for e in enseignants
        ],
    }


@router.get("/facultes/{faculte_id}/referentiel")
async def referentiel(faculte_id: int, db: AsyncSession = Depends(get_db)):
    if not await db.get(Faculte, faculte_id):
        raise HTTPException(404, "Faculté introuvable.")
    return await cache.cached("referentiel", {"f": faculte_id}, lambda: referentiel_faculte(db, faculte_id))


@router.get("/annees")
async def annees(faculte_id: int | None = None, db: AsyncSession = Depends(get_db)):
    async def build():
        stmt = select(distinct(Epreuve.annee)).where(Epreuve.statut == Statut.publie)
        if faculte_id:
            stmt = stmt.where(Epreuve.faculte_id == faculte_id)
        return sorted((await db.scalars(stmt)).all(), reverse=True)

    return await cache.cached("annees", {"f": faculte_id}, build)


@router.get("/enseignant-par-defaut")
async def enseignant_defaut(matiere_id: int, annee: str, db: AsyncSession = Depends(get_db)):
    return {"enseignant_id": await enseignant_par_defaut(db, matiere_id, annee)}


# ---------------------------------------------------------------- Annuaire


@router.get("/epreuves")
async def lister(
    faculte_id: int | None = None,
    departement_id: int | None = None,
    filiere_id: int | None = None,
    niveau: str | None = Query(None, description="Code du niveau, ex. L2"),
    matiere_id: int | None = None,
    enseignant_id: int | None = None,
    annee: str | None = None,
    type: TypeEpreuve | None = None,
    avec_corrige: bool = False,
    q: str | None = Query(None, max_length=100),
    tri: str = Query("recent", pattern="^(recent|vues)$"),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    params = dict(
        faculte_id=faculte_id,
        departement_id=departement_id,
        filiere_id=filiere_id,
        niveau_code=niveau,
        matiere_id=matiere_id,
        enseignant_id=enseignant_id,
        annee=annee,
        type=type.value if type else None,
        avec_corrige=avec_corrige,
        q=q,
    )

    async def build():
        base = filtrer(select(Epreuve.id), statut=Statut.publie, **params)
        total = await db.scalar(select(func.count()).select_from(base.subquery()))
        stmt = filtrer(select(Epreuve, nb_corriges, corrige_officiel), statut=Statut.publie, **params)
        rows = (await db.execute(trier(stmt, tri, q).limit(limit).offset(offset))).unique().all()
        return {"total": total, "items": [epreuve_dict(e, n, o) for e, n, o in rows]}

    return await cache.cached("epreuves", params | {"tri": tri, "limit": limit, "offset": offset}, build)


@router.get("/stats")
async def stats(faculte_id: int | None = None, db: AsyncSession = Depends(get_db)):
    async def build():
        e = select(func.count(Epreuve.id)).where(Epreuve.statut == Statut.publie)
        c = (
            select(func.count(Corrige.id))
            .join(Epreuve)
            .where(Corrige.statut == Statut.publie, Epreuve.statut == Statut.publie)
        )
        if faculte_id:
            e, c = e.where(Epreuve.faculte_id == faculte_id), c.where(Epreuve.faculte_id == faculte_id)
        return {"epreuves": await db.scalar(e), "corriges": await db.scalar(c)}

    return await cache.cached("stats", {"f": faculte_id}, build)


@router.get("/epreuves/{epreuve_id}")
async def detail(epreuve_id: int, db: AsyncSession = Depends(get_db)):
    async def build():
        e = await db.get(Epreuve, epreuve_id)
        if not e or e.statut != Statut.publie:
            return None
        similaires = (
            (
                await db.execute(
                    select(Epreuve, nb_corriges, corrige_officiel)
                    .where(Epreuve.matiere_id == e.matiere_id, Epreuve.id != e.id, Epreuve.statut == Statut.publie)
                    .order_by(Epreuve.annee.desc(), Epreuve.type)
                    .limit(6)
                )
            )
            .unique()
            .all()
        )
        corriges = sorted((c for c in e.corriges if c.statut == Statut.publie), key=lambda c: (not c.officiel, c.id))
        return epreuve_dict(e) | {
            "corriges": [corrige_dict(c) for c in corriges],
            "similaires": [epreuve_dict(s, n, o) for s, n, o in similaires],
        }

    data = await cache.cached("epreuve", {"id": epreuve_id}, build)
    if data is None:
        raise HTTPException(404, "Épreuve introuvable ou retirée.")
    return data


@router.post("/epreuves/{epreuve_id}/vue", status_code=204)
async def vue(epreuve_id: int, db: AsyncSession = Depends(get_db)):
    await incrementer(db, Epreuve, epreuve_id, "vues")


@router.get("/fichiers/{fichier_id}")
async def fichier(fichier_id: str, telecharger: bool = False, db: AsyncSession = Depends(get_db)):
    """Sert un fichier uniquement s'il est rattaché à un contenu publié."""
    e = await db.scalar(select(Epreuve).where(Epreuve.fichier_id == fichier_id, Epreuve.statut == Statut.publie))
    c = (
        None
        if e
        else await db.scalar(
            select(Corrige)
            .join(Epreuve)
            .where(Corrige.fichier_id == fichier_id, Corrige.statut == Statut.publie, Epreuve.statut == Statut.publie)
        )
    )
    cible = e or c
    if not cible:
        raise HTTPException(404, "Fichier introuvable.")
    if telecharger:
        await incrementer(db, type(cible), cible.id, "telechargements")
    f = cible.fichier
    ep = e or await db.get(Epreuve, c.epreuve_id)
    nom = f"{ep.matiere.code}_{ep.type.value}_{ep.annee}{'' if e else '_corrige'}.pdf"
    return FileResponse(
        storage.chemin(f),
        media_type=f.mime,
        filename=nom,
        content_disposition_type="attachment" if telecharger else "inline",
        headers={"Cache-Control": "public, max-age=86400"},
    )


# ---------------------------------------------------------------- Propositions (sans compte)


def _verifier_matricule(matricule: str) -> str:
    m = matricule.strip().upper()
    if not re.fullmatch(settings.matricule_regex, m):
        raise HTTPException(422, "Matricule invalide. Format attendu : 21S4512.")
    return m


async def _limiter(request: Request, matricule: str) -> None:
    jour = date.today().isoformat()
    ip = request.client.host if request.client else "?"
    if await cache.limite(f"rl:prop:m:{matricule}:{jour}", settings.propositions_par_jour, 86400) or await cache.limite(
        f"rl:prop:ip:{ip}:{jour}", settings.propositions_par_jour * 5, 86400
    ):
        raise HTTPException(429, f"Limite atteinte : {settings.propositions_par_jour} envois par jour.")


@router.post("/propositions/epreuve", status_code=201)
async def proposer_epreuve(
    request: Request,
    matricule: str = Form(...),
    nom: str | None = Form(None, max_length=150),
    filiere_id: int = Form(...),
    niveau_id: int = Form(...),
    matiere_id: int = Form(...),
    annee: str = Form(...),
    type: TypeEpreuve = Form(...),
    enseignant_id: int | None = Form(None),
    anonyme: bool = Form(False),
    fichiers: list[UploadFile] = File(...),
    db: AsyncSession = Depends(get_db),
):
    matricule = _verifier_matricule(matricule)
    if not annee_valide(annee):
        raise HTTPException(422, "Année académique invalide (ex. 2024-2025).")
    m = await db.get(Matiere, matiere_id)
    if not m or m.filiere_id != filiere_id or m.niveau_id != niveau_id:
        raise HTTPException(422, "Cette matière ne correspond pas à la filière et au niveau choisis.")
    ens = await db.get(Enseignant, enseignant_id) if enseignant_id else None
    if enseignant_id and (not ens or ens.faculte_id != m.niveau.faculte_id):
        raise HTTPException(422, "Enseignant inconnu.")
    await _limiter(request, matricule)

    f = await storage.enregistrer(db, fichiers)
    e = Epreuve(
        faculte_id=m.niveau.faculte_id,
        departement_id=m.filiere.departement_id,
        filiere_id=m.filiere_id,
        niveau_id=m.niveau_id,
        matiere_id=m.id,
        annee=annee,
        type=type,
        enseignant_id=enseignant_id or await enseignant_par_defaut(db, m.id, annee),
        fichier_id=f.id,
        statut=Statut.en_attente,
        source=Source.etudiant,
        contributeur_nom=(nom or "").strip() or None,
        contributeur_matricule=matricule,
        anonyme=anonyme,
    )
    await indexer(db, e)
    db.add(e)
    await db.commit()
    return {"id": e.id, "statut": e.statut.value}


@router.post("/propositions/corrige", status_code=201)
async def proposer_corrige(
    request: Request,
    epreuve_id: int = Form(...),
    nom: str = Form(..., min_length=3, max_length=150),
    matricule: str = Form(...),
    anonyme: bool = Form(False),
    fichiers: list[UploadFile] = File(...),
    db: AsyncSession = Depends(get_db),
):
    matricule = _verifier_matricule(matricule)
    e = await db.get(Epreuve, epreuve_id)
    if not e or e.statut != Statut.publie:
        raise HTTPException(404, "Épreuve introuvable.")
    await _limiter(request, matricule)
    f = await storage.enregistrer(db, fichiers)
    c = Corrige(
        epreuve_id=e.id,
        fichier_id=f.id,
        officiel=False,
        statut=Statut.en_attente,
        source=Source.etudiant,
        contributeur_nom=nom.strip(),
        contributeur_matricule=matricule,
        anonyme=anonyme,
    )
    db.add(c)
    await db.commit()
    return {"id": c.id, "statut": c.statut.value}


class SignalementIn(BaseModel):
    epreuve_id: int
    corrige_id: int | None = None
    motif: str = Field(min_length=3, max_length=100)
    details: str | None = Field(None, max_length=1000)


@router.post("/signalements", status_code=201)
async def signaler(body: SignalementIn, request: Request, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "?"
    if await cache.limite(f"rl:sig:{ip}:{date.today().isoformat()}", 30, 86400):
        raise HTTPException(429, "Trop de signalements aujourd'hui.")
    e = await db.get(Epreuve, body.epreuve_id)
    if not e or e.statut != Statut.publie:
        raise HTTPException(404, "Épreuve introuvable.")
    if body.corrige_id and body.corrige_id not in {c.id for c in e.corriges}:
        raise HTTPException(422, "Ce corrigé n'appartient pas à l'épreuve.")
    db.add(
        Signalement(
            faculte_id=e.faculte_id, epreuve_id=e.id, corrige_id=body.corrige_id, motif=body.motif, details=body.details
        )
    )
    await db.commit()
    return {"ok": True}
