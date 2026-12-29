"""Vitrine de l'annuaire : annonces (ruban défilant) et publicités (carrousels gauche/droite).

- Public : lecture de la vitrine d'une faculté, réservation d'un emplacement par un promoteur, statistiques.
- Gestion : l'admin gère sa faculté ; le super admin gère toutes les facultés et choisit les facultés ciblées.

Règle d'emplacement : un rang (1 à 4) d'un côté (gauche/droite) n'accueille qu'une publicité publiée
par faculté et par période.
"""

import re
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import cache, storage
from app.core.db import get_db
from app.core.deps import utilisateur_courant
from app.models import (
    Annonce,
    Cote,
    Faculte,
    Fichier,
    Publicite,
    Role,
    StatutPub,
    Tarif,
    Utilisateur,
    annonce_faculte,
    publicite_faculte,
)

public = APIRouter(prefix="/api/public", tags=["vitrine"])
gestion_router = APIRouter(prefix="/api/admin/vitrine", tags=["vitrine"])

RANGS = range(1, 5)
DUREE_MAX = 180
RESERVATIONS_PAR_JOUR = 5


# ---------------------------------------------------------------- Règles communes


def numero_whatsapp(n: str) -> str:
    """Normalise un numéro : chiffres seuls, indicatif 237 ajouté aux numéros camerounais à 9 chiffres."""
    d = re.sub(r"\D", "", n or "")
    if len(d) == 9 and d[0] in "62":
        d = "237" + d
    if not 8 <= len(d) <= 15:
        raise HTTPException(422, "Numéro WhatsApp invalide.")
    return d


def verifier_periode(du: date, au: date, futur: bool) -> None:
    if au < du:
        raise HTTPException(422, "La date de fin doit suivre la date de début.")
    if futur and du < date.today():
        raise HTTPException(422, "La date de début est déjà passée.")
    if (au - du).days + 1 > DUREE_MAX:
        raise HTTPException(422, f"Durée maximale : {DUREE_MAX} jours.")


def verifier_objectif(souscription: bool, lien: str | None, contact_whatsapp: bool) -> str | None:
    if not (souscription or contact_whatsapp):
        raise HTTPException(422, "Choisissez au moins un objectif : souscription ou messages WhatsApp.")
    lien = (lien or "").strip() or None
    if souscription and not (lien and re.match(r"^https?://\S+\.\S+", lien)):
        raise HTTPException(422, "Pour la souscription, indiquez le lien d'inscription (https://…).")
    return lien if souscription else None


async def facultes_valides(db: AsyncSession, ids: list[int]) -> list[Faculte]:
    ids = sorted(set(ids))
    if not ids:
        raise HTTPException(422, "Choisissez au moins une faculté.")
    rows = (await db.scalars(select(Faculte).where(Faculte.id.in_(ids), Faculte.actif))).all()
    if len(rows) != len(ids):
        raise HTTPException(422, "Faculté inconnue ou inactive.")
    return list(rows)


async def conflits(
    db: AsyncSession, faculte_ids: list[int], cote: Cote, rang: int, du: date, au: date, sauf_id: int | None = None
) -> list[str]:
    """Sigles des facultés où l'emplacement est déjà pris sur la période."""
    q = (
        select(Faculte.sigle)
        .join(publicite_faculte, publicite_faculte.c.faculte_id == Faculte.id)
        .join(Publicite, Publicite.id == publicite_faculte.c.publicite_id)
        .where(
            Publicite.statut == StatutPub.publie,
            Publicite.cote == cote,
            Publicite.rang == rang,
            Publicite.du <= au,
            Publicite.au >= du,
            Faculte.id.in_(faculte_ids),
        )
        .distinct()
    )
    if sauf_id:
        q = q.where(Publicite.id != sauf_id)
    return list((await db.scalars(q)).all())


async def tarifs(db: AsyncSession) -> dict[str, dict[int, int]]:
    t = {c.value: {r: 0 for r in RANGS} for c in Cote}
    for row in (await db.scalars(select(Tarif))).all():
        t[row.cote.value][row.rang] = row.prix_jour
    return t


async def disponibilites(db: AsyncSession, faculte_ids: list[int], du: date, au: date, sauf_id: int | None = None):
    t = await tarifs(db)
    jours = (au - du).days + 1
    res = {}
    for c in Cote:
        res[c.value] = []
        for r in RANGS:
            pris = await conflits(db, faculte_ids, c, r, du, au, sauf_id) if faculte_ids else []
            res[c.value].append(
                {
                    "rang": r,
                    "libre": not pris,
                    "pris_dans": pris,
                    "prix_jour": t[c.value][r],
                    "prix_total": t[c.value][r] * jours,
                }
            )
    res["gratuit"] = all(p == 0 for c in Cote for p in t[c.value].values())
    res["jours"] = jours
    return res


def _fac(f: Faculte) -> dict:
    return {"id": f.id, "sigle": f.sigle, "nom": f.nom}


def _uuid(v: str) -> uuid.UUID:
    try:
        return uuid.UUID(v)
    except ValueError as exc:
        raise HTTPException(404, "Image introuvable.") from exc


def pub_public(p: Publicite) -> dict:
    return {
        "id": p.id,
        "titre": p.titre,
        "flyer": str(p.flyer_id),
        "souscription": p.souscription,
        "lien": p.lien,
        "whatsapp": p.promoteur_whatsapp if p.contact_whatsapp else None,
        "promoteur": p.promoteur_nom,
        "rang": p.rang,
    }


# ---------------------------------------------------------------- Public


@public.get("/vitrine")
async def vitrine(faculte_id: int, db: AsyncSession = Depends(get_db)):
    """Annonces en cours et publicités du jour d'une faculté (carrousels triés par rang)."""
    today = date.today()

    async def build():
        annonces = (
            (
                await db.scalars(
                    select(Annonce)
                    .join(annonce_faculte)
                    .where(
                        annonce_faculte.c.faculte_id == faculte_id,
                        Annonce.actif,
                        Annonce.du <= today,
                        Annonce.au >= today,
                    )
                    .order_by(Annonce.du.desc(), Annonce.id.desc())
                    .limit(12)
                )
            )
            .unique()
            .all()
        )
        pubs = (
            (
                await db.scalars(
                    select(Publicite)
                    .join(publicite_faculte)
                    .where(
                        publicite_faculte.c.faculte_id == faculte_id,
                        Publicite.statut == StatutPub.publie,
                        Publicite.du <= today,
                        Publicite.au >= today,
                    )
                    .order_by(Publicite.rang)
                )
            )
            .unique()
            .all()
        )
        return {
            "annonces": [{"id": a.id, "texte": a.texte, "image": str(a.image_id)} for a in annonces],
            "gauche": [pub_public(p) for p in pubs if p.cote == Cote.gauche],
            "droite": [pub_public(p) for p in pubs if p.cote == Cote.droite],
        }

    # La date fait partie de la clé : la vitrine change d'elle-même chaque jour.
    return await cache.cached("vitrine", {"f": faculte_id, "d": today.isoformat()}, build)


@public.get("/medias/{fichier_id}")
async def media(fichier_id: str, db: AsyncSession = Depends(get_db)):
    """Image d'une annonce active ou flyer d'une publicité publiée."""
    fichier_id = _uuid(fichier_id)
    a = await db.scalar(select(Annonce.id).where(Annonce.image_id == fichier_id, Annonce.actif))
    p = (
        None
        if a
        else await db.scalar(
            select(Publicite.id).where(Publicite.flyer_id == fichier_id, Publicite.statut == StatutPub.publie)
        )
    )
    if not (a or p):
        raise HTTPException(404, "Image introuvable.")
    f = await db.get(Fichier, fichier_id)
    return FileResponse(
        storage.chemin(f), media_type=f.mime, headers={"Cache-Control": "public, max-age=604800, immutable"}
    )


class Vues(BaseModel):
    ids: list[int] = Field(max_length=8)


@public.post("/pubs/vues", status_code=204)
async def compter_vues(body: Vues, request: Request, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "?"
    if not body.ids or await cache.limite(f"rl:pubv:{ip}:{date.today()}", 300, 86400):
        return
    await db.execute(
        update(Publicite)
        .where(Publicite.id.in_(body.ids), Publicite.statut == StatutPub.publie)
        .values(vues=Publicite.vues + 1)
    )
    await db.commit()


@public.post("/pubs/{pub_id}/clic", status_code=204)
async def compter_clic(pub_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "?"
    if await cache.limite(f"rl:pubc:{ip}:{date.today()}", 200, 86400):
        return
    await db.execute(update(Publicite).where(Publicite.id == pub_id).values(clics=Publicite.clics + 1))
    await db.commit()


def _ids(facultes: str) -> list[int]:
    try:
        return [int(x) for x in facultes.split(",") if x.strip()]
    except ValueError as exc:
        raise HTTPException(422, "Liste de facultés invalide.") from exc


@public.get("/pubs/disponibilites")
async def disponibilites_publiques(facultes: str, du: date, au: date, db: AsyncSession = Depends(get_db)):
    verifier_periode(du, au, futur=False)
    return await disponibilites(db, _ids(facultes), du, au)


@public.post("/pubs/reservations", status_code=201)
async def reserver(
    request: Request,
    flyer: UploadFile = File(...),
    titre: str = Form(..., min_length=3, max_length=120),
    souscription: bool = Form(False),
    lien: str | None = Form(None, max_length=500),
    contact_whatsapp: bool = Form(False),
    promoteur_nom: str = Form(..., min_length=2, max_length=150),
    promoteur_whatsapp: str = Form(...),
    facultes: list[int] = Form(...),
    cote: Cote = Form(...),
    rang: int = Form(..., ge=1, le=4),
    du: date = Form(...),
    au: date = Form(...),
    db: AsyncSession = Depends(get_db),
):
    """Réservation d'un emplacement par un promoteur (sans compte) : en attente de validation."""
    ip = request.client.host if request.client else "?"
    if await cache.limite(f"rl:resa:{ip}:{date.today()}", RESERVATIONS_PAR_JOUR, 86400):
        raise HTTPException(429, f"Limite atteinte : {RESERVATIONS_PAR_JOUR} réservations par jour.")
    verifier_periode(du, au, futur=True)
    lien = verifier_objectif(souscription, lien, contact_whatsapp)
    tel = numero_whatsapp(promoteur_whatsapp)
    facs = await facultes_valides(db, facultes)
    pris = await conflits(db, [f.id for f in facs], cote, rang, du, au)
    if pris:
        raise HTTPException(409, f"Ce rang est déjà réservé sur cette période pour : {', '.join(pris)}.")
    img = await storage.enregistrer_image(db, flyer)
    p = Publicite(
        titre=titre.strip(),
        flyer_id=img.id,
        souscription=souscription,
        lien=lien,
        contact_whatsapp=contact_whatsapp,
        promoteur_nom=promoteur_nom.strip(),
        promoteur_whatsapp=tel,
        cote=cote,
        rang=rang,
        du=du,
        au=au,
        statut=StatutPub.en_attente,
        source="promoteur",
        facultes=facs,
    )
    db.add(p)
    await db.commit()
    return {"id": p.id}


# ---------------------------------------------------------------- Gestion (admin, super admin)


@dataclass
class Gestion:
    user: Utilisateur
    faculte_ids: set[int] | None  # None : toutes (super admin)

    @property
    def super(self) -> bool:
        return self.faculte_ids is None

    def voit(self, facs: list[Faculte]) -> bool:
        return self.super or any(f.id in self.faculte_ids for f in facs)

    def gere(self, facs: list[Faculte]) -> bool:
        """Un admin ne modifie que ce qui ne concerne que sa faculté ; le reste relève du super admin."""
        return self.super or (bool(facs) and all(f.id in self.faculte_ids for f in facs))


async def gestion(user: Utilisateur = Depends(utilisateur_courant)) -> Gestion:
    if user.role == Role.superadmin:
        return Gestion(user, None)
    if user.role == Role.admin and user.faculte_id:
        return Gestion(user, {user.faculte_id})
    raise HTTPException(403, "Réservé aux administrateurs.")


async def _cibles(db: AsyncSession, g: Gestion, facultes: list[int]) -> list[Faculte]:
    if g.super:
        return await facultes_valides(db, facultes)
    return list((await db.scalars(select(Faculte).where(Faculte.id.in_(g.faculte_ids)))).all())


def _filtre(model, table, col, g: Gestion):
    q = select(model)
    if not g.super:
        q = q.where(model.id.in_(select(table.c[col]).where(table.c.faculte_id.in_(g.faculte_ids))))
    return q


def _etat(du: date, au: date, actif: bool = True) -> str:
    today = date.today()
    if not actif:
        return "inactive"
    return "programmee" if du > today else "expiree" if au < today else "en_ligne"


def annonce_dict(a: Annonce, g: Gestion) -> dict:
    return {
        "id": a.id,
        "texte": a.texte,
        "image": str(a.image_id),
        "du": a.du,
        "au": a.au,
        "actif": a.actif,
        "etat": _etat(a.du, a.au, a.actif),
        "facultes": [_fac(f) for f in a.facultes],
        "par_superadmin": a.par_superadmin,
        "modifiable": g.gere(a.facultes) and (g.super or not a.par_superadmin),
    }


def pub_dict(p: Publicite, g: Gestion) -> dict:
    return {
        **pub_public(p),
        "contact_whatsapp": p.contact_whatsapp,
        "promoteur_whatsapp": p.promoteur_whatsapp,
        "cote": p.cote.value,
        "du": p.du,
        "au": p.au,
        "statut": p.statut.value,
        "source": p.source,
        "etat": _etat(p.du, p.au) if p.statut == StatutPub.publie else p.statut.value,
        "motif_refus": p.motif_refus,
        "vues": p.vues,
        "clics": p.clics,
        "notifie_le": p.notifie_le,
        "cree_le": p.cree_le,
        "facultes": [_fac(f) for f in p.facultes],
        "modifiable": g.gere(p.facultes) and (g.super or p.source != "superadmin"),
    }


async def _commit(db: AsyncSession) -> None:
    await db.commit()
    await cache.invalider_public()


@gestion_router.get("/compteur")
async def compteur(g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    q = _filtre(Publicite, publicite_faculte, "publicite_id", g).where(Publicite.statut == StatutPub.en_attente)
    pubs = (await db.scalars(q)).unique().all()
    return {"reservations": sum(1 for p in pubs if g.gere(p.facultes))}


@gestion_router.get("/medias/{fichier_id}")
async def media_prive(fichier_id: str, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    f = await db.get(Fichier, _uuid(fichier_id))
    if not f or not f.mime.startswith("image/"):
        raise HTTPException(404, "Image introuvable.")
    return FileResponse(storage.chemin(f), media_type=f.mime, headers={"Cache-Control": "private, max-age=3600"})


@gestion_router.get("/facultes")
async def facultes_ciblables(g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    q = select(Faculte).where(Faculte.actif).order_by(Faculte.nom)
    if not g.super:
        q = q.where(Faculte.id.in_(g.faculte_ids))
    return [_fac(f) for f in (await db.scalars(q)).all()]


# --- Annonces


@gestion_router.get("/annonces")
async def annonces(g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    q = _filtre(Annonce, annonce_faculte, "annonce_id", g).order_by(Annonce.du.desc(), Annonce.id.desc())
    return [annonce_dict(a, g) for a in (await db.scalars(q)).unique().all()]


async def _annonce(db: AsyncSession, g: Gestion, id_: int) -> Annonce:
    a = await db.get(Annonce, id_)
    if not a or not g.voit(a.facultes):
        raise HTTPException(404, "Annonce introuvable.")
    if not annonce_dict(a, g)["modifiable"]:
        raise HTTPException(403, "Cette annonce est gérée par le super administrateur.")
    return a


@gestion_router.post("/annonces", status_code=201)
async def creer_annonce(
    texte: str = Form(..., min_length=3, max_length=140),
    du: date = Form(...),
    au: date = Form(...),
    actif: bool = Form(True),
    facultes: list[int] = Form([]),
    image: UploadFile = File(...),
    g: Gestion = Depends(gestion),
    db: AsyncSession = Depends(get_db),
):
    verifier_periode(du, au, futur=False)
    facs = await _cibles(db, g, facultes)
    img = await storage.enregistrer_image(db, image, taille_max=(600, 600))
    a = Annonce(
        texte=texte.strip(),
        image_id=img.id,
        du=du,
        au=au,
        actif=actif,
        par_superadmin=g.super,
        cree_par_id=g.user.id,
        facultes=facs,
    )
    db.add(a)
    await _commit(db)
    return annonce_dict(a, g)


@gestion_router.patch("/annonces/{id_}")
async def modifier_annonce(
    id_: int,
    texte: str = Form(..., min_length=3, max_length=140),
    du: date = Form(...),
    au: date = Form(...),
    actif: bool = Form(True),
    facultes: list[int] = Form([]),
    image: UploadFile | None = File(None),
    g: Gestion = Depends(gestion),
    db: AsyncSession = Depends(get_db),
):
    a = await _annonce(db, g, id_)
    verifier_periode(du, au, futur=False)
    a.texte, a.du, a.au, a.actif = texte.strip(), du, au, actif
    if g.super:
        a.facultes = await _cibles(db, g, facultes)
    if image is not None and image.filename:
        a.image_id = (await storage.enregistrer_image(db, image, taille_max=(600, 600))).id
    await _commit(db)
    await db.refresh(a)
    return annonce_dict(a, g)


@gestion_router.delete("/annonces/{id_}", status_code=204)
async def supprimer_annonce(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    await db.delete(await _annonce(db, g, id_))
    await _commit(db)


# --- Publicités


@gestion_router.get("/pubs")
async def pubs(statut: StatutPub | None = None, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    q = _filtre(Publicite, publicite_faculte, "publicite_id", g)
    if statut:
        q = q.where(Publicite.statut == statut)
    q = (
        q.order_by(Publicite.cree_le.desc())
        if statut == StatutPub.en_attente
        else q.order_by(Publicite.cote, Publicite.rang, Publicite.du.desc())
    )
    res = []
    for p in (await db.scalars(q)).unique().all():
        d = pub_dict(p, g)
        if p.statut == StatutPub.en_attente:
            d["conflits"] = await conflits(db, [f.id for f in p.facultes], p.cote, p.rang, p.du, p.au, p.id)
        res.append(d)
    return res


async def _pub(db: AsyncSession, g: Gestion, id_: int) -> Publicite:
    p = await db.get(Publicite, id_)
    if not p or not g.voit(p.facultes):
        raise HTTPException(404, "Publicité introuvable.")
    if not pub_dict(p, g)["modifiable"]:
        raise HTTPException(403, "Cette publicité concerne d'autres facultés : elle relève du super administrateur.")
    return p


async def _verifier_libre(db: AsyncSession, p: Publicite) -> None:
    pris = await conflits(db, [f.id for f in p.facultes], p.cote, p.rang, p.du, p.au, p.id)
    if pris:
        raise HTTPException(
            409, f"Le rang {p.rang} ({p.cote.value}) est déjà occupé sur cette période pour : {', '.join(pris)}."
        )


@gestion_router.get("/disponibilites")
async def disponibilites_gestion(
    facultes: str,
    du: date,
    au: date,
    sauf_id: int | None = None,
    g: Gestion = Depends(gestion),
    db: AsyncSession = Depends(get_db),
):
    ids = _ids(facultes) if g.super else sorted(g.faculte_ids)
    return await disponibilites(db, ids, du, au, sauf_id)


@gestion_router.post("/pubs", status_code=201)
async def creer_pub(
    titre: str = Form(..., min_length=3, max_length=120),
    souscription: bool = Form(False),
    lien: str | None = Form(None, max_length=500),
    contact_whatsapp: bool = Form(False),
    promoteur_nom: str = Form(..., min_length=2, max_length=150),
    promoteur_whatsapp: str = Form(...),
    facultes: list[int] = Form([]),
    cote: Cote = Form(...),
    rang: int = Form(..., ge=1, le=4),
    du: date = Form(...),
    au: date = Form(...),
    flyer: UploadFile = File(...),
    g: Gestion = Depends(gestion),
    db: AsyncSession = Depends(get_db),
):
    """Publicité saisie par l'admin ou le super admin : publiée directement."""
    verifier_periode(du, au, futur=False)
    lien = verifier_objectif(souscription, lien, contact_whatsapp)
    p = Publicite(
        titre=titre.strip(),
        souscription=souscription,
        lien=lien,
        contact_whatsapp=contact_whatsapp,
        promoteur_nom=promoteur_nom.strip(),
        promoteur_whatsapp=numero_whatsapp(promoteur_whatsapp),
        cote=cote,
        rang=rang,
        du=du,
        au=au,
        statut=StatutPub.publie,
        source="superadmin" if g.super else "admin",
        cree_par_id=g.user.id,
        valide_par_id=g.user.id,
        facultes=await _cibles(db, g, facultes),
    )
    await _verifier_libre(db, p)
    p.flyer_id = (await storage.enregistrer_image(db, flyer)).id
    db.add(p)
    await _commit(db)
    return {"id": p.id}


@gestion_router.patch("/pubs/{id_}")
async def modifier_pub(
    id_: int,
    titre: str = Form(..., min_length=3, max_length=120),
    souscription: bool = Form(False),
    lien: str | None = Form(None, max_length=500),
    contact_whatsapp: bool = Form(False),
    promoteur_nom: str = Form(..., min_length=2, max_length=150),
    promoteur_whatsapp: str = Form(...),
    facultes: list[int] = Form([]),
    cote: Cote = Form(...),
    rang: int = Form(..., ge=1, le=4),
    du: date = Form(...),
    au: date = Form(...),
    flyer: UploadFile | None = File(None),
    g: Gestion = Depends(gestion),
    db: AsyncSession = Depends(get_db),
):
    p = await _pub(db, g, id_)
    verifier_periode(du, au, futur=False)
    p.lien = verifier_objectif(souscription, lien, contact_whatsapp)
    p.titre, p.souscription, p.contact_whatsapp = titre.strip(), souscription, contact_whatsapp
    p.promoteur_nom, p.promoteur_whatsapp = promoteur_nom.strip(), numero_whatsapp(promoteur_whatsapp)
    p.cote, p.rang, p.du, p.au = cote, rang, du, au
    if g.super:
        p.facultes = await _cibles(db, g, facultes)
    if p.statut == StatutPub.publie:
        await _verifier_libre(db, p)
    if flyer is not None and flyer.filename:
        p.flyer_id = (await storage.enregistrer_image(db, flyer)).id
    await _commit(db)
    return {"id": p.id}


@gestion_router.post("/pubs/{id_}/valider")
async def valider_pub(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    p = await _pub(db, g, id_)
    if p.statut != StatutPub.en_attente:
        raise HTTPException(409, "Cette réservation a déjà été traitée.")
    await _verifier_libre(db, p)
    p.statut, p.valide_par_id, p.motif_refus = StatutPub.publie, g.user.id, None
    await _commit(db)
    return pub_dict(p, g)


class Refus(BaseModel):
    motif: str = Field(min_length=3, max_length=300)


@gestion_router.post("/pubs/{id_}/refuser")
async def refuser_pub(id_: int, body: Refus, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    p = await _pub(db, g, id_)
    if p.statut != StatutPub.en_attente:
        raise HTTPException(409, "Cette réservation a déjà été traitée.")
    p.statut, p.valide_par_id, p.motif_refus = StatutPub.refuse, g.user.id, body.motif
    await _commit(db)
    return pub_dict(p, g)


@gestion_router.post("/pubs/{id_}/suspendre")
async def suspendre_pub(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    p = await _pub(db, g, id_)
    if p.statut != StatutPub.publie:
        raise HTTPException(409, "Seule une publicité publiée peut être suspendue.")
    p.statut = StatutPub.suspendu
    await _commit(db)
    return pub_dict(p, g)


@gestion_router.post("/pubs/{id_}/reprendre")
async def reprendre_pub(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    p = await _pub(db, g, id_)
    if p.statut != StatutPub.suspendu:
        raise HTTPException(409, "Cette publicité n'est pas suspendue.")
    await _verifier_libre(db, p)
    p.statut = StatutPub.publie
    await _commit(db)
    return pub_dict(p, g)


@gestion_router.post("/pubs/{id_}/notifie")
async def marquer_notifie(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    """Le gestionnaire a envoyé le message WhatsApp de confirmation (envoi semi-automatique)."""
    p = await _pub(db, g, id_)
    p.notifie_le = datetime.now(UTC)
    await db.commit()
    return pub_dict(p, g)


@gestion_router.delete("/pubs/{id_}", status_code=204)
async def supprimer_pub(id_: int, g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    await db.delete(await _pub(db, g, id_))
    await _commit(db)


# --- Tarifs (super admin)


@gestion_router.get("/tarifs")
async def lire_tarifs(g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    return await tarifs(db)


class TarifIn(BaseModel):
    cote: Cote
    rang: int = Field(ge=1, le=4)
    prix_jour: int = Field(ge=0, le=10_000_000)


@gestion_router.put("/tarifs")
async def ecrire_tarifs(body: list[TarifIn], g: Gestion = Depends(gestion), db: AsyncSession = Depends(get_db)):
    if not g.super:
        raise HTTPException(403, "Réservé au super administrateur.")
    for t in body:
        row = await db.get(Tarif, (t.cote, t.rang))
        if row:
            row.prix_jour = t.prix_jour
        else:
            db.add(Tarif(cote=t.cote, rang=t.rang, prix_jour=t.prix_jour))
    await db.commit()
    return await tarifs(db)
