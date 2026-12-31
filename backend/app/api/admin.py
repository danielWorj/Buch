"""Espaces d'administration : admin de faculté, délégué, et super admin agissant dans une faculté.

Toutes les requêtes passent par `Scope` : on ne lit et n'écrit que dans la faculté du compte.
Un délégué est en plus limité à sa classe (filière + niveau).
"""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.public import referentiel_faculte
from app.core import cache, storage
from app.core.db import get_db
from app.core.deps import Scope, scope, scope_admin
from app.core.security import generer_code, hacher_code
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
    Role,
    Signalement,
    Source,
    Statut,
    StatutSignalement,
    TypeEpreuve,
    Utilisateur,
)
from app.services import (
    corrige_dict,
    doublons,
    enseignant_par_defaut,
    epreuve_dict,
    filtrer,
    indexer,
    publier,
    rafraichir_recherche,
    trier,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])


# ---------------------------------------------------------------- Contrôles de périmètre


async def _commit(db: AsyncSession, msg: str = "Cet élément existe déjà ou est encore utilisé.") -> None:
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, msg) from exc
    await cache.invalider_public()


async def departement_de(db, s: Scope, id_: int) -> Departement:
    d = await db.get(Departement, id_)
    if not d or d.faculte_id != s.faculte_id:
        raise HTTPException(404, "Département introuvable.")
    return d


async def filiere_de(db, s: Scope, id_: int) -> Filiere:
    f = await db.get(Filiere, id_)
    if not f or f.departement.faculte_id != s.faculte_id:
        raise HTTPException(404, "Filière introuvable.")
    return f


async def niveau_de(db, s: Scope, id_: int) -> Niveau:
    n = await db.get(Niveau, id_)
    if not n or n.faculte_id != s.faculte_id:
        raise HTTPException(404, "Niveau introuvable.")
    return n


async def matiere_de(db, s: Scope, id_: int) -> Matiere:
    m = await db.get(Matiere, id_)
    if not m or m.niveau.faculte_id != s.faculte_id:
        raise HTTPException(404, "Matière introuvable.")
    if s.delegue and (m.filiere_id, m.niveau_id) != (s.user.filiere_id, s.user.niveau_id):
        raise HTTPException(403, "Cette matière n'est pas celle de votre classe.")
    return m


async def enseignant_de(db, s: Scope, id_: int | None) -> Enseignant | None:
    if id_ is None:
        return None
    e = await db.get(Enseignant, id_)
    if not e or e.faculte_id != s.faculte_id:
        raise HTTPException(404, "Enseignant introuvable.")
    return e


async def epreuve_de(db, s: Scope, id_: int) -> Epreuve:
    e = await db.get(Epreuve, id_)
    if not e or e.faculte_id != s.faculte_id:
        raise HTTPException(404, "Épreuve introuvable.")
    if s.delegue and (e.filiere_id, e.niveau_id) != (s.user.filiere_id, s.user.niveau_id):
        raise HTTPException(403, "Cette épreuve n'est pas celle de votre classe.")
    return e


async def corrige_de(db, s: Scope, id_: int) -> Corrige:
    c = await db.get(Corrige, id_)
    if not c:
        raise HTTPException(404, "Corrigé introuvable.")
    await epreuve_de(db, s, c.epreuve_id)
    return c


def _classe(stmt, s: Scope):
    stmt = stmt.where(Epreuve.faculte_id == s.faculte_id)
    if s.delegue:
        stmt = stmt.where(Epreuve.filiere_id == s.user.filiere_id, Epreuve.niveau_id == s.user.niveau_id)
    return stmt


def _source(s: Scope) -> Source:
    return Source.delegue if s.delegue else Source.admin


# ---------------------------------------------------------------- Tableau de bord


@router.get("/stats")
async def stats(s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    ep = _classe(select(Epreuve.id), s)
    pub = ep.where(Epreuve.statut == Statut.publie)
    corr_pub = select(func.count(Corrige.id)).where(Corrige.statut == Statut.publie, Corrige.epreuve_id.in_(pub))
    att_e = await db.scalar(select(func.count()).select_from(ep.where(Epreuve.statut == Statut.en_attente).subquery()))
    att_c = await db.scalar(
        select(func.count(Corrige.id)).where(Corrige.statut == Statut.en_attente, Corrige.epreuve_id.in_(pub))
    )
    sig = await db.scalar(
        select(func.count(Signalement.id)).where(
            Signalement.statut == StatutSignalement.ouvert, Signalement.epreuve_id.in_(ep)
        )
    )
    dl = await db.scalar(_classe(select(func.coalesce(func.sum(Epreuve.telechargements), 0)), s))
    data = {
        "epreuves": await db.scalar(select(func.count()).select_from(pub.subquery())),
        "corriges": await db.scalar(corr_pub),
        "propositions": att_e + att_c,
        "signalements": sig,
        "telechargements": dl,
        "delegues": await db.scalar(
            select(func.count(Utilisateur.id)).where(
                Utilisateur.faculte_id == s.faculte_id, Utilisateur.role == Role.delegue, Utilisateur.actif
            )
        ),
    }
    if not s.delegue:
        rows = await db.execute(
            select(Departement.nom, func.count(Epreuve.id))
            .outerjoin(Epreuve, (Epreuve.departement_id == Departement.id) & (Epreuve.statut == Statut.publie))
            .where(Departement.faculte_id == s.faculte_id)
            .group_by(Departement.id)
            .order_by(Departement.nom)
        )
        data["par_departement"] = [{"nom": n, "epreuves": c} for n, c in rows]
    else:
        data["couverture"] = await couverture(db, s.user.filiere_id, s.user.niveau_id)
    return data


async def couverture(db: AsyncSession, filiere_id: int, niveau_id: int) -> dict:
    """Pour la classe du délégué : quels sujets CC/SN existent sur les 3 dernières années."""
    annee_debut = datetime.now(UTC).year - (1 if datetime.now(UTC).month < 9 else 0)
    annees = [f"{a}-{a + 1}" for a in range(annee_debut - 3, annee_debut)]
    matieres = (
        (
            await db.scalars(
                select(Matiere)
                .where(Matiere.filiere_id == filiere_id, Matiere.niveau_id == niveau_id)
                .order_by(Matiere.code)
            )
        )
        .unique()
        .all()
    )
    rows = await db.execute(
        select(Epreuve.matiere_id, Epreuve.annee, Epreuve.type)
        .where(
            Epreuve.matiere_id.in_([m.id for m in matieres]), Epreuve.annee.in_(annees), Epreuve.statut == Statut.publie
        )
        .distinct()
    )
    presents = {(m, a, t.value) for m, a, t in rows}
    return {
        "annees": annees,
        "matieres": [
            {
                "id": m.id,
                "code": m.code,
                "intitule": m.intitule,
                "annees": {a: [t for t in ("CC", "SN") if (m.id, a, t) in presents] for a in annees},
            }
            for m in matieres
        ],
    }


# ---------------------------------------------------------------- Référentiel


@router.get("/referentiel")
async def referentiel(s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    data = await referentiel_faculte(db, s.faculte_id)
    inactifs = (
        (await db.scalars(select(Enseignant).where(Enseignant.faculte_id == s.faculte_id, Enseignant.actif.is_(False))))
        .unique()
        .all()
    )
    for e in data["enseignants"]:
        e["actif"] = True
    data["enseignants"] += [
        {"id": e.id, "nom": e.nom, "actif": False, "departement_ids": [d.id for d in e.departements]} for e in inactifs
    ]
    f = await db.get(Faculte, s.faculte_id)
    data["faculte"] = {"id": f.id, "nom": f.nom, "sigle": f.sigle}
    return data


class DepartementIn(BaseModel):
    nom: str = Field(min_length=2, max_length=150)
    code: str | None = Field(None, max_length=20)


@router.post("/departements", status_code=201)
async def creer_departement(body: DepartementIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    d = Departement(faculte_id=s.faculte_id, nom=body.nom.strip(), code=body.code)
    db.add(d)
    await _commit(db, "Ce département existe déjà.")
    return {"id": d.id}


@router.patch("/departements/{id_}")
async def modifier_departement(
    id_: int, body: DepartementIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    d = await departement_de(db, s, id_)
    d.nom, d.code = body.nom.strip(), body.code
    await rafraichir_recherche(db, Epreuve.departement_id == d.id)
    await _commit(db, "Ce département existe déjà.")
    return {"id": d.id}


@router.delete("/departements/{id_}", status_code=204)
async def supprimer_departement(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await db.delete(await departement_de(db, s, id_))
    await _commit(db, "Ce département contient encore des filières : supprimez-les d'abord.")


class FiliereIn(BaseModel):
    departement_id: int
    nom: str = Field(min_length=2, max_length=150)
    code: str | None = Field(None, max_length=20)


@router.post("/filieres", status_code=201)
async def creer_filiere(body: FiliereIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await departement_de(db, s, body.departement_id)
    f = Filiere(departement_id=body.departement_id, nom=body.nom.strip(), code=body.code)
    db.add(f)
    await _commit(db, "Cette filière existe déjà dans ce département.")
    return {"id": f.id}


@router.patch("/filieres/{id_}")
async def modifier_filiere(
    id_: int, body: FiliereIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    f = await filiere_de(db, s, id_)
    await departement_de(db, s, body.departement_id)
    if body.departement_id != f.departement_id and await db.scalar(
        select(func.count(Epreuve.id)).where(Epreuve.filiere_id == f.id)
    ):
        raise HTTPException(409, "Cette filière a déjà des épreuves : elle ne peut pas changer de département.")
    f.departement_id, f.nom, f.code = body.departement_id, body.nom.strip(), body.code
    await rafraichir_recherche(db, Epreuve.filiere_id == f.id)
    await _commit(db, "Cette filière existe déjà dans ce département.")
    return {"id": f.id}


@router.delete("/filieres/{id_}", status_code=204)
async def supprimer_filiere(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await db.delete(await filiere_de(db, s, id_))
    await _commit(db, "Cette filière a encore des matières : supprimez-les d'abord.")


class NiveauIn(BaseModel):
    code: str = Field(min_length=1, max_length=10)
    libelle: str | None = Field(None, max_length=100)
    ordre: int = 0


@router.post("/niveaux", status_code=201)
async def creer_niveau(body: NiveauIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    n = Niveau(faculte_id=s.faculte_id, code=body.code.strip().upper(), libelle=body.libelle, ordre=body.ordre)
    db.add(n)
    await _commit(db, "Ce niveau existe déjà.")
    return {"id": n.id}


@router.patch("/niveaux/{id_}")
async def modifier_niveau(
    id_: int, body: NiveauIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    n = await niveau_de(db, s, id_)
    n.code, n.libelle, n.ordre = body.code.strip().upper(), body.libelle, body.ordre
    await rafraichir_recherche(db, Epreuve.niveau_id == n.id)
    await _commit(db, "Ce niveau existe déjà.")
    return {"id": n.id}


@router.delete("/niveaux/{id_}", status_code=204)
async def supprimer_niveau(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await db.delete(await niveau_de(db, s, id_))
    await _commit(db, "Ce niveau est encore utilisé par des matières.")


class MatiereIn(BaseModel):
    filiere_id: int
    niveau_id: int
    code: str = Field(min_length=2, max_length=20)
    intitule: str = Field(min_length=2, max_length=200)
    semestre: str | None = Field(None, max_length=10)


@router.post("/matieres", status_code=201)
async def creer_matiere(body: MatiereIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await filiere_de(db, s, body.filiere_id)
    await niveau_de(db, s, body.niveau_id)
    m = Matiere(
        filiere_id=body.filiere_id,
        niveau_id=body.niveau_id,
        code=body.code.strip().upper(),
        intitule=body.intitule.strip(),
        semestre=body.semestre,
    )
    db.add(m)
    await _commit(db, "Ce code de matière existe déjà pour cette filière et ce niveau.")
    return {"id": m.id}


@router.patch("/matieres/{id_}")
async def modifier_matiere(
    id_: int, body: MatiereIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    m = await matiere_de(db, s, id_)
    f = await filiere_de(db, s, body.filiere_id)
    await niveau_de(db, s, body.niveau_id)
    m.filiere_id, m.niveau_id = body.filiere_id, body.niveau_id
    m.code, m.intitule, m.semestre = body.code.strip().upper(), body.intitule.strip(), body.semestre
    # Les épreuves suivent leur matière (classement dénormalisé)
    for e in (await db.scalars(select(Epreuve).where(Epreuve.matiere_id == m.id))).unique():
        e.filiere_id, e.niveau_id, e.departement_id = m.filiere_id, m.niveau_id, f.departement_id
    await db.flush()
    await db.refresh(m)
    await rafraichir_recherche(db, Epreuve.matiere_id == m.id)
    await _commit(db, "Ce code de matière existe déjà pour cette filière et ce niveau.")
    return {"id": m.id}


@router.delete("/matieres/{id_}", status_code=204)
async def supprimer_matiere(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    await db.delete(await matiere_de(db, s, id_))
    await _commit(db, "Cette matière a des épreuves : elle ne peut pas être supprimée.")


class EnseignantIn(BaseModel):
    nom: str = Field(min_length=2, max_length=150)
    departement_ids: list[int] = Field(min_length=1)
    actif: bool = True


async def _departements(db, s: Scope, ids: list[int]) -> list[Departement]:
    return [await departement_de(db, s, i) for i in dict.fromkeys(ids)]


@router.post("/enseignants", status_code=201)
async def creer_enseignant(body: EnseignantIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    e = Enseignant(
        faculte_id=s.faculte_id,
        nom=body.nom.strip(),
        actif=body.actif,
        departements=await _departements(db, s, body.departement_ids),
    )
    db.add(e)
    await _commit(db)
    return {"id": e.id}


@router.patch("/enseignants/{id_}")
async def modifier_enseignant(
    id_: int, body: EnseignantIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    e = await enseignant_de(db, s, id_)
    e.nom, e.actif = body.nom.strip(), body.actif
    e.departements = await _departements(db, s, body.departement_ids)
    await rafraichir_recherche(db, Epreuve.enseignant_id == e.id)
    await _commit(db)
    return {"id": e.id}


@router.delete("/enseignants/{id_}", status_code=204)
async def supprimer_enseignant(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    e = await enseignant_de(db, s, id_)
    if await db.scalar(select(func.count(Epreuve.id)).where(Epreuve.enseignant_id == e.id)):
        raise HTTPException(409, "Cet enseignant est cité dans des épreuves : désactivez-le plutôt.")
    await db.delete(e)
    await _commit(db)


# ---------------------------------------------------------------- Épreuves


@router.get("/epreuves")
async def lister_epreuves(
    statut: Statut | None = None,
    q: str | None = Query(None, max_length=100),
    departement_id: int | None = None,
    filiere_id: int | None = None,
    niveau_id: int | None = None,
    matiere_id: int | None = None,
    enseignant_id: int | None = None,
    annee: str | None = None,
    type: TypeEpreuve | None = None,
    tri: str = "recent",
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
    s: Scope = Depends(scope),
    db: AsyncSession = Depends(get_db),
):
    params = dict(
        departement_id=departement_id,
        filiere_id=filiere_id,
        niveau_id=niveau_id,
        matiere_id=matiere_id,
        enseignant_id=enseignant_id,
        annee=annee,
        type=type.value if type else None,
        q=q,
        statut=statut,
    )
    base = filtrer(_classe(select(Epreuve.id), s), **params)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    stmt = trier(filtrer(_classe(select(Epreuve), s), **params), tri, q).limit(limit).offset(offset)
    items = (await db.scalars(stmt)).unique().all()
    return {"total": total, "items": [epreuve_dict(e, admin=True) for e in items]}


@router.get("/epreuves/{id_}")
async def detail_epreuve(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    e = await epreuve_de(db, s, id_)
    return epreuve_dict(e, admin=True) | {
        "corriges": [corrige_dict(c, admin=True) for c in e.corriges],
        "doublons": await doublons(db, e),
    }


@router.get("/enseignant-par-defaut")
async def enseignant_defaut(
    matiere_id: int,
    annee: str,
    sauf_id: int | None = None,
    s: Scope = Depends(scope),
    db: AsyncSession = Depends(get_db),
):
    await matiere_de(db, s, matiere_id)
    return {"enseignant_id": await enseignant_par_defaut(db, matiere_id, annee, sauf_id)}


@router.post("/epreuves", status_code=201)
async def ajouter_epreuve(
    matiere_id: int = Form(...),
    annee: str = Form(...),
    type: TypeEpreuve = Form(...),
    enseignant_id: int | None = Form(None),
    fichiers: list[UploadFile] = File(...),
    corrige_officiel: list[UploadFile] | None = File(None),
    s: Scope = Depends(scope),
    db: AsyncSession = Depends(get_db),
):
    """Dépôt d'un délégué ou d'un admin : publié directement. Corrigé officiel facultatif."""
    if not annee_valide(annee):
        raise HTTPException(422, "Année académique invalide (ex. 2024-2025).")
    m = await matiere_de(db, s, matiere_id)
    await enseignant_de(db, s, enseignant_id)
    f = await storage.enregistrer(db, fichiers)
    e = Epreuve(
        faculte_id=s.faculte_id,
        departement_id=m.filiere.departement_id,
        filiere_id=m.filiere_id,
        niveau_id=m.niveau_id,
        matiere_id=m.id,
        annee=annee,
        type=type,
        enseignant_id=enseignant_id or await enseignant_par_defaut(db, m.id, annee),
        fichier_id=f.id,
        source=_source(s),
        soumis_par_id=s.user.id,
    )
    publier(e, s.user)
    await indexer(db, e)
    db.add(e)
    await db.flush()
    if corrige_officiel:
        fc = await storage.enregistrer(db, corrige_officiel)
        c = Corrige(epreuve_id=e.id, fichier_id=fc.id, officiel=True, source=_source(s), soumis_par_id=s.user.id)
        publier(c, s.user)
        db.add(c)
    await _commit(db)
    e = await db.get(Epreuve, e.id, populate_existing=True)
    return epreuve_dict(e, admin=True) | {"doublons": await doublons(db, e)}


class EpreuveModif(BaseModel):
    matiere_id: int | None = None
    annee: str | None = None
    type: TypeEpreuve | None = None
    enseignant_id: int | None = None
    statut: Statut | None = None


@router.patch("/epreuves/{id_}")
async def modifier_epreuve(id_: int, body: EpreuveModif, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    e = await epreuve_de(db, s, id_)
    champs = body.model_fields_set
    if "matiere_id" in champs and body.matiere_id:
        m = await matiere_de(db, s, body.matiere_id)
        e.matiere_id, e.filiere_id, e.niveau_id = m.id, m.filiere_id, m.niveau_id
        e.departement_id = m.filiere.departement_id
    if "annee" in champs and body.annee:
        if not annee_valide(body.annee):
            raise HTTPException(422, "Année académique invalide (ex. 2024-2025).")
        e.annee = body.annee
    if "type" in champs and body.type:
        e.type = body.type
    if "enseignant_id" in champs:
        await enseignant_de(db, s, body.enseignant_id)
        e.enseignant_id = body.enseignant_id
    if "statut" in champs and body.statut:
        if body.statut == Statut.publie:
            publier(e, s.user)
        elif body.statut in (Statut.retire, Statut.refuse):
            e.statut = body.statut
        else:
            raise HTTPException(422, "Statut non autorisé.")
    await indexer(db, e)
    await _commit(db)
    return epreuve_dict(await db.get(Epreuve, e.id, populate_existing=True), admin=True)


@router.put("/epreuves/{id_}/fichier")
async def remplacer_fichier_epreuve(
    id_: int, fichiers: list[UploadFile] = File(...), s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)
):
    """Remplace le sujet (PDF ou photos) d'une épreuve ; l'ancien fichier est supprimé."""
    e = await epreuve_de(db, s, id_)
    if s.delegue and e.soumis_par_id != s.user.id:
        raise HTTPException(403, "Vous ne pouvez modifier que vos propres dépôts.")
    ancien = e.fichier_id
    e.fichier_id = (await storage.enregistrer(db, fichiers)).id
    a_effacer = await storage.supprimer_si_orphelin(db, ancien)
    await _commit(db)
    storage.effacer([a_effacer])
    return epreuve_dict(await db.get(Epreuve, e.id, populate_existing=True), admin=True)


@router.delete("/epreuves/{id_}", status_code=204)
async def supprimer_epreuve(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    e = await epreuve_de(db, s, id_)
    if s.delegue and e.soumis_par_id != s.user.id:
        raise HTTPException(403, "Vous ne pouvez supprimer que vos propres dépôts. Retirez-la plutôt.")
    fichiers = [e.fichier_id, *(c.fichier_id for c in e.corriges)]
    await db.delete(e)
    a_effacer = [await storage.supprimer_si_orphelin(db, f) for f in fichiers]
    await _commit(db)
    storage.effacer(a_effacer)


@router.post("/epreuves/{id_}/corriges", status_code=201)
async def ajouter_corrige(
    id_: int,
    officiel: bool = Form(False),
    fichiers: list[UploadFile] = File(...),
    s: Scope = Depends(scope),
    db: AsyncSession = Depends(get_db),
):
    e = await epreuve_de(db, s, id_)
    f = await storage.enregistrer(db, fichiers)
    c = Corrige(epreuve_id=e.id, fichier_id=f.id, officiel=officiel, source=_source(s), soumis_par_id=s.user.id)
    publier(c, s.user)
    db.add(c)
    await _commit(db)
    return corrige_dict(await db.get(Corrige, c.id, populate_existing=True), admin=True)


class CorrigeModif(BaseModel):
    officiel: bool | None = None
    statut: Statut | None = None


@router.patch("/corriges/{id_}")
async def modifier_corrige(id_: int, body: CorrigeModif, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    c = await corrige_de(db, s, id_)
    if body.officiel is not None:
        c.officiel = body.officiel
    if body.statut == Statut.publie:
        publier(c, s.user)
    elif body.statut in (Statut.retire, Statut.refuse):
        c.statut = body.statut
    await _commit(db)
    return corrige_dict(c, admin=True)


@router.delete("/corriges/{id_}", status_code=204)
async def supprimer_corrige(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    c = await corrige_de(db, s, id_)
    if s.delegue and c.soumis_par_id != s.user.id:
        raise HTTPException(403, "Vous ne pouvez supprimer que vos propres dépôts.")
    fichier = c.fichier_id
    await db.delete(c)
    a_effacer = await storage.supprimer_si_orphelin(db, fichier)
    await _commit(db)
    storage.effacer([a_effacer])


@router.put("/corriges/{id_}/fichier")
async def remplacer_fichier_corrige(
    id_: int, fichiers: list[UploadFile] = File(...), s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)
):
    """Remplace le document d'un corrigé ; l'ancien fichier est supprimé."""
    c = await corrige_de(db, s, id_)
    if s.delegue and c.soumis_par_id != s.user.id:
        raise HTTPException(403, "Vous ne pouvez modifier que vos propres dépôts.")
    ancien = c.fichier_id
    c.fichier_id = (await storage.enregistrer(db, fichiers)).id
    a_effacer = await storage.supprimer_si_orphelin(db, ancien)
    await _commit(db)
    storage.effacer([a_effacer])
    return corrige_dict(await db.get(Corrige, c.id, populate_existing=True), admin=True)


# ---------------------------------------------------------------- Propositions des étudiants


@router.get("/propositions")
async def propositions(s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    eps = (
        (
            await db.scalars(
                _classe(select(Epreuve), s).where(Epreuve.statut == Statut.en_attente).order_by(Epreuve.cree_le)
            )
        )
        .unique()
        .all()
    )
    corrs = (
        (
            await db.scalars(
                select(Corrige)
                .join(Epreuve)
                .where(
                    Corrige.statut == Statut.en_attente,
                    Epreuve.statut == Statut.publie,
                    Epreuve.faculte_id == s.faculte_id,
                    *(
                        (Epreuve.filiere_id == s.user.filiere_id, Epreuve.niveau_id == s.user.niveau_id)
                        if s.delegue
                        else ()
                    ),
                )
                .order_by(Corrige.cree_le)
            )
        )
        .unique()
        .all()
    )
    epreuves_des_corriges = {c.epreuve_id: await db.get(Epreuve, c.epreuve_id) for c in corrs}
    return {
        "epreuves": [epreuve_dict(e, admin=True) | {"doublons": await doublons(db, e)} for e in eps],
        "corriges": [
            corrige_dict(c, admin=True) | {"epreuve": epreuve_dict(epreuves_des_corriges[c.epreuve_id])} for c in corrs
        ],
    }


class Refus(BaseModel):
    motif: str = Field(min_length=3, max_length=300)


@router.post("/propositions/epreuves/{id_}/valider")
async def valider_epreuve(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    e = await epreuve_de(db, s, id_)
    if e.statut != Statut.en_attente:
        raise HTTPException(409, "Cette proposition a déjà été traitée.")
    publier(e, s.user)
    await _commit(db)
    return {"ok": True}


@router.post("/propositions/epreuves/{id_}/refuser")
async def refuser_epreuve(id_: int, body: Refus, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    e = await epreuve_de(db, s, id_)
    if e.statut != Statut.en_attente:
        raise HTTPException(409, "Cette proposition a déjà été traitée.")
    e.statut, e.motif_refus, e.valide_par_id = Statut.refuse, body.motif, s.user.id
    await _commit(db)
    return {"ok": True}


@router.post("/propositions/corriges/{id_}/valider")
async def valider_corrige(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    c = await corrige_de(db, s, id_)
    if c.statut != Statut.en_attente:
        raise HTTPException(409, "Cette proposition a déjà été traitée.")
    publier(c, s.user)
    await _commit(db)
    return {"ok": True}


@router.post("/propositions/corriges/{id_}/refuser")
async def refuser_corrige(id_: int, body: Refus, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    c = await corrige_de(db, s, id_)
    if c.statut != Statut.en_attente:
        raise HTTPException(409, "Cette proposition a déjà été traitée.")
    c.statut, c.motif_refus, c.valide_par_id = Statut.refuse, body.motif, s.user.id
    await _commit(db)
    return {"ok": True}


@router.get("/fichiers/{fichier_id}")
async def fichier_prive(fichier_id: str, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    """Aperçu d'un fichier non publié (proposition en attente) pour le validateur."""
    from fastapi.responses import FileResponse

    e = await db.scalar(select(Epreuve).where(Epreuve.fichier_id == fichier_id))
    c = None if e else await db.scalar(select(Corrige).where(Corrige.fichier_id == fichier_id))
    if e:
        await epreuve_de(db, s, e.id)
    elif c:
        await corrige_de(db, s, c.id)
    else:
        raise HTTPException(404, "Fichier introuvable.")
    f = (e or c).fichier
    return FileResponse(storage.chemin(f), media_type=f.mime, headers={"Cache-Control": "private, no-store"})


# ---------------------------------------------------------------- Signalements


@router.get("/signalements")
async def signalements(
    statut: StatutSignalement = StatutSignalement.ouvert, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Signalement)
        .where(Signalement.faculte_id == s.faculte_id, Signalement.statut == statut)
        .order_by(Signalement.cree_le.desc())
        .limit(200)
    )
    if s.delegue:
        stmt = stmt.where(Signalement.epreuve_id.in_(_classe(select(Epreuve.id), s)))
    rows = (await db.scalars(stmt)).unique().all()
    return [
        {
            "id": r.id,
            "motif": r.motif,
            "details": r.details,
            "statut": r.statut.value,
            "cree_le": r.cree_le,
            "corrige_id": r.corrige_id,
            "epreuve": epreuve_dict(r.epreuve, admin=True),
        }
        for r in rows
    ]


async def _signalement(db, s: Scope, id_: int) -> Signalement:
    r = await db.get(Signalement, id_)
    if not r or r.faculte_id != s.faculte_id:
        raise HTTPException(404, "Signalement introuvable.")
    await epreuve_de(db, s, r.epreuve_id)
    return r


@router.post("/signalements/{id_}/ignorer")
async def ignorer(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    r = await _signalement(db, s, id_)
    r.statut, r.traite_par_id, r.traite_le = StatutSignalement.ignore, s.user.id, datetime.now(UTC)
    await _commit(db)
    return {"ok": True}


@router.post("/signalements/{id_}/retirer")
async def retirer(id_: int, s: Scope = Depends(scope), db: AsyncSession = Depends(get_db)):
    """Retire le corrigé signalé, ou l'épreuve si le signalement la concerne."""
    r = await _signalement(db, s, id_)
    cible = await db.get(Corrige, r.corrige_id) if r.corrige_id else await db.get(Epreuve, r.epreuve_id)
    cible.statut = Statut.retire
    r.statut, r.traite_par_id, r.traite_le = StatutSignalement.traite, s.user.id, datetime.now(UTC)
    await _commit(db)
    return {"ok": True}


# ---------------------------------------------------------------- Comptes (délégués, admins)


class UtilisateurIn(BaseModel):
    role: Role = Role.delegue
    nom: str = Field(min_length=2, max_length=150)
    matricule: str = Field(min_length=2, max_length=40)
    telephone: str | None = Field(None, max_length=40)
    filiere_id: int | None = None
    niveau_id: int | None = None


class UtilisateurModif(BaseModel):
    nom: str | None = Field(None, min_length=2, max_length=150)
    telephone: str | None = Field(None, max_length=40)
    actif: bool | None = None
    filiere_id: int | None = None
    niveau_id: int | None = None


async def utilisateur_dict(db, u: Utilisateur) -> dict:
    fil = await db.get(Filiere, u.filiere_id) if u.filiere_id else None
    niv = await db.get(Niveau, u.niveau_id) if u.niveau_id else None
    nb = await db.scalar(select(func.count(Epreuve.id)).where(Epreuve.soumis_par_id == u.id))
    return {
        "id": u.id,
        "role": u.role.value,
        "nom": u.nom,
        "matricule": u.matricule,
        "telephone": u.telephone,
        "actif": u.actif,
        "dernier_acces": u.dernier_acces,
        "cree_le": u.cree_le,
        "depots": nb,
        "filiere": {"id": fil.id, "nom": fil.nom} if fil else None,
        "niveau": {"id": niv.id, "code": niv.code} if niv else None,
    }


def _peut_gerer(s: Scope, role: Role) -> None:
    if role == Role.superadmin or (role == Role.admin and s.user.role != Role.superadmin):
        raise HTTPException(403, "Seul le super administrateur gère les comptes administrateurs.")


async def _compte(db, s: Scope, id_: int) -> Utilisateur:
    u = await db.get(Utilisateur, id_)
    if not u or u.faculte_id != s.faculte_id:
        raise HTTPException(404, "Compte introuvable.")
    _peut_gerer(s, u.role)
    return u


@router.get("/utilisateurs")
async def utilisateurs(role: Role = Role.delegue, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(
            select(Utilisateur)
            .where(Utilisateur.faculte_id == s.faculte_id, Utilisateur.role == role)
            .order_by(Utilisateur.nom)
        )
    ).all()
    return [await utilisateur_dict(db, u) for u in rows]


@router.post("/utilisateurs", status_code=201)
async def creer_utilisateur(body: UtilisateurIn, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    """Crée le compte et renvoie son code de connexion, affiché une seule fois."""
    _peut_gerer(s, body.role)
    if body.role == Role.delegue:
        if not body.filiere_id or not body.niveau_id:
            raise HTTPException(422, "Un délégué doit être rattaché à une filière et à un niveau.")
        await filiere_de(db, s, body.filiere_id)
        await niveau_de(db, s, body.niveau_id)
    f = await db.get(Faculte, s.faculte_id)
    code = generer_code(f.sigle)
    u = Utilisateur(
        role=body.role,
        faculte_id=s.faculte_id,
        nom=body.nom.strip(),
        matricule=body.matricule.strip().upper(),
        telephone=body.telephone,
        code_hash=hacher_code(code),
        filiere_id=body.filiere_id if body.role == Role.delegue else None,
        niveau_id=body.niveau_id if body.role == Role.delegue else None,
    )
    db.add(u)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "Ce matricule a déjà un compte dans cette faculté.") from exc
    return {"utilisateur": await utilisateur_dict(db, u), "code": code}


@router.patch("/utilisateurs/{id_}")
async def modifier_utilisateur(
    id_: int, body: UtilisateurModif, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)
):
    u = await _compte(db, s, id_)
    if body.nom is not None:
        u.nom = body.nom.strip()
    if "telephone" in body.model_fields_set:
        u.telephone = body.telephone
    if body.actif is not None:
        if u.id == s.user.id and not body.actif:
            raise HTTPException(422, "Vous ne pouvez pas désactiver votre propre compte.")
        u.actif = body.actif
    if u.role == Role.delegue:
        if body.filiere_id:
            u.filiere_id = (await filiere_de(db, s, body.filiere_id)).id
        if body.niveau_id:
            u.niveau_id = (await niveau_de(db, s, body.niveau_id)).id
    await db.commit()
    return await utilisateur_dict(db, u)


@router.post("/utilisateurs/{id_}/code")
async def regenerer_code(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    u = await _compte(db, s, id_)
    code = generer_code((await db.get(Faculte, s.faculte_id)).sigle)
    u.code_hash = hacher_code(code)
    await db.commit()
    return {"code": code}


@router.delete("/utilisateurs/{id_}", status_code=204)
async def supprimer_utilisateur(id_: int, s: Scope = Depends(scope_admin), db: AsyncSession = Depends(get_db)):
    u = await _compte(db, s, id_)
    if u.id == s.user.id:
        raise HTTPException(422, "Vous ne pouvez pas supprimer votre propre compte.")
    await db.delete(u)
    await db.commit()
