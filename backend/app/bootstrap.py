"""Démarrage : création du super admin (variables d'environnement) et données de démonstration."""

import hashlib
import io
import logging
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import func, select, text

from app.core import cache
from app.core.config import settings
from app.core.db import SessionLocal, engine
from app.core.security import hacher_code
from app.models import (
    Annonce,
    Corrige,
    Cote,
    Departement,
    Enseignant,
    Epreuve,
    Faculte,
    Fichier,
    Filiere,
    Matiere,
    Niveau,
    Publicite,
    Role,
    Source,
    Statut,
    StatutPub,
    TypeEpreuve,
    Utilisateur,
)
from app.services import indexer, publier

log = logging.getLogger("bootstrap")


async def initialiser() -> None:
    try:
        # Plusieurs workers démarrent ensemble : un verrou sur une connexion dédiée sérialise l'initialisation.
        async with engine.connect() as verrou:
            await verrou.execute(text("SELECT pg_advisory_lock(724001)"))
            try:
                async with SessionLocal() as db:
                    await _superadmin(db)
                    if settings.seed_demo and not await db.scalar(select(func.count(Faculte.id))):
                        await _demo(db)
                        await cache.invalider_public()
                    if settings.seed_demo and not await db.scalar(select(func.count(Annonce.id))):
                        await _demo_vitrine(db)
                        await cache.invalider_public()
            finally:
                await verrou.execute(text("SELECT pg_advisory_unlock(724001)"))
    except Exception:  # la base peut ne pas être migrée au tout premier démarrage des tests
        log.exception("Initialisation impossible")


async def _superadmin(db) -> None:
    if not (settings.superadmin_matricule and settings.superadmin_code):
        return
    if await db.scalar(select(func.count(Utilisateur.id)).where(Utilisateur.role == Role.superadmin)):
        return
    db.add(
        Utilisateur(
            role=Role.superadmin,
            nom=settings.superadmin_nom,
            matricule=settings.superadmin_matricule.upper(),
            code_hash=hacher_code(settings.superadmin_code),
        )
    )
    await db.commit()
    log.info("Super admin créé (matricule %s)", settings.superadmin_matricule)


def _pdf(titre: str, lignes: list[str]) -> bytes:
    img = Image.new("RGB", (1240, 1754), "white")
    d = ImageDraw.Draw(img)
    y = 120
    d.text((100, y), "UNIVERSITÉ — FACULTÉ DES SCIENCES (démonstration)", fill="black")
    y += 60
    d.line((100, y, 1140, y), fill="black", width=3)
    y += 60
    d.text((100, y), titre, fill="black")
    y += 80
    for ligne in lignes:
        d.text((100, y), ligne, fill="black")
        y += 50
    out = io.BytesIO()
    img.save(out, format="PDF", resolution=150)
    return out.getvalue()


async def _fichier(db, titre: str, lignes: list[str]) -> Fichier:
    data = _pdf(titre, lignes)
    fid = uuid.uuid4()
    cle = f"{fid.hex[:2]}/{fid.hex}.pdf"
    p = Path(settings.upload_dir) / cle
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    f = Fichier(
        id=fid,
        cle=cle,
        nom_original=f"{titre}.pdf",
        mime="application/pdf",
        taille=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        pages=1,
    )
    db.add(f)
    await db.flush()
    return f


async def _demo(db) -> None:
    """Une faculté fictive complète, avec un admin et un délégué aux codes connus (développement uniquement)."""
    fac = Faculte(nom="Faculté des sciences (démo)", sigle="FS", ville="Yaoundé")
    db.add(fac)
    await db.flush()
    niveaux = {c: Niveau(faculte_id=fac.id, code=c, ordre=i) for i, c in enumerate(["L1", "L2", "L3", "M1", "M2"])}
    db.add_all(niveaux.values())
    info, maths = (
        Departement(faculte_id=fac.id, nom="Informatique", code="INF"),
        Departement(faculte_id=fac.id, nom="Mathématiques", code="MAT"),
    )
    db.add_all([info, maths])
    await db.flush()
    gl, res = Filiere(departement_id=info.id, nom="Génie logiciel"), Filiere(departement_id=info.id, nom="Réseaux")
    mf = Filiere(departement_id=maths.id, nom="Mathématiques fondamentales")
    db.add_all([gl, res, mf])
    await db.flush()
    ens = {
        n: Enseignant(faculte_id=fac.id, nom=n, departements=deps)
        for n, deps in [
            ("Dr Nkoulou", [info]),
            ("Pr Fotso", [info]),
            ("Dr Ewane", [info]),
            ("Pr Tchakounté", [maths, info]),
            ("Dr Abena", [maths]),
        ]
    }
    db.add_all(ens.values())
    matieres = [
        (gl, "L1", "INF111", "Introduction à la programmation", "S1", "Dr Nkoulou"),
        (gl, "L2", "INF211", "Algorithmique et structures de données", "S3", "Dr Nkoulou"),
        (gl, "L2", "INF221", "Bases de données", "S3", "Pr Fotso"),
        (gl, "L2", "INF231", "Systèmes d'exploitation", "S4", "Dr Ewane"),
        (gl, "L2", "MAT201", "Analyse 3", "S3", "Pr Tchakounté"),
        (gl, "L3", "INF311", "Génie logiciel", "S5", "Pr Fotso"),
        (res, "L2", "INF241", "Réseaux informatiques", "S4", "Dr Ewane"),
        (mf, "L2", "MAT221", "Probabilités et statistiques", "S4", "Dr Abena"),
    ]
    admin = Utilisateur(
        role=Role.admin, faculte_id=fac.id, nom="Admin démo", matricule="ADMIN01", code_hash=hacher_code("FS-DEMO-ADMN")
    )
    delegue = Utilisateur(
        role=Role.delegue,
        faculte_id=fac.id,
        nom="Junior Essomba",
        matricule="21S4512",
        code_hash=hacher_code("FS-DEMO-DLG2"),
        filiere_id=gl.id,
        niveau_id=niveaux["L2"].id,
    )
    db.add_all([admin, delegue])
    await db.flush()
    n = 0
    for fil, niv, code, intitule, sem, prof in matieres:
        m = Matiere(filiere_id=fil.id, niveau_id=niveaux[niv].id, code=code, intitule=intitule, semestre=sem)
        db.add(m)
        await db.flush()
        for annee in ["2024-2025", "2023-2024", "2022-2023"]:
            for t in (TypeEpreuve.CC, TypeEpreuve.SN):
                n += 1
                if n % 7 == 0:
                    continue  # quelques trous, pour voir la couverture
                f = await _fichier(
                    db,
                    f"{t.value} {annee} — {intitule}",
                    [
                        f"{code} · Durée : {'1 h 30' if t == TypeEpreuve.CC else '3 h'}",
                        "Exercice 1 (6 points) : questions de cours.",
                        "Exercice 2 (7 points) : application.",
                        "Exercice 3 (7 points) : problème de synthèse.",
                    ],
                )
                e = Epreuve(
                    faculte_id=fac.id,
                    departement_id=fil.departement_id,
                    filiere_id=fil.id,
                    niveau_id=m.niveau_id,
                    matiere_id=m.id,
                    annee=annee,
                    type=t,
                    enseignant_id=ens[prof].id,
                    fichier_id=f.id,
                    source=Source.admin,
                    soumis_par_id=admin.id,
                    vues=(n * 37) % 400,
                )
                publier(e, admin)
                await indexer(db, e)
                db.add(e)
                await db.flush()
                if n % 3 == 0:
                    fc = await _fichier(db, f"Corrigé {t.value} {annee} — {intitule}", ["Éléments de correction."])
                    c = Corrige(
                        epreuve_id=e.id,
                        fichier_id=fc.id,
                        officiel=n % 2 == 0,
                        source=Source.admin,
                        soumis_par_id=admin.id,
                    )
                    publier(c, admin)
                    db.add(c)
    # Une proposition d'étudiant en attente, pour la file de validation
    m = (await db.scalars(select(Matiere).where(Matiere.code == "INF231"))).unique().one()
    f = await _fichier(db, "CC 2025-2026 — Systèmes d'exploitation", ["Photo envoyée par un étudiant."])
    e = Epreuve(
        faculte_id=fac.id,
        departement_id=info.id,
        filiere_id=gl.id,
        niveau_id=niveaux["L2"].id,
        matiere_id=m.id,
        annee="2025-2026",
        type=TypeEpreuve.CC,
        enseignant_id=ens["Dr Ewane"].id,
        fichier_id=f.id,
        statut=Statut.en_attente,
        source=Source.etudiant,
        contributeur_nom="Awa Mballa",
        contributeur_matricule="22S1034",
    )
    await indexer(db, e)
    db.add(e)
    await db.commit()
    log.info("Données de démonstration créées : admin ADMIN01 / FS-DEMO-ADMN, délégué 21S4512 / FS-DEMO-DLG2")


def _degrade(w: int, h: int, c1: tuple, c2: tuple) -> Image.Image:
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line((0, y, w, y), fill=tuple(int(a + (b - a) * t) for a, b in zip(c1, c2, strict=True)))
    return img


async def _image(db, img: Image.Image, nom: str) -> Fichier:
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=85)
    data = out.getvalue()
    fid = uuid.uuid4()
    cle = f"{fid.hex[:2]}/{fid.hex}.jpg"
    p = Path(settings.upload_dir) / cle
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    f = Fichier(
        id=fid,
        cle=cle,
        nom_original=nom,
        mime="image/jpeg",
        taille=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        pages=None,
    )
    db.add(f)
    await db.flush()
    return f


def _police(taille: int):
    """DejaVu (accents) si elle est installée, sinon la police intégrée de Pillow."""
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", taille)
    except OSError:
        return ImageFont.load_default(size=taille)


def _flyer(titre: str, sous: str, promoteur: str, c1: tuple, c2: tuple) -> Image.Image:
    img = _degrade(800, 1000, c1, c2)
    d = ImageDraw.Draw(img)
    grand, moyen, petit = (_police(s) for s in (74, 38, 30))
    d.rounded_rectangle((60, 60, 740, 130), radius=35, fill=(255, 255, 255))
    d.text((400, 95), promoteur.upper(), font=petit, fill=c1, anchor="mm")
    y = 300
    for ligne in titre.split("\n"):
        d.text((400, y), ligne, font=grand, fill="white", anchor="mm")
        y += 95
    d.text((400, y + 40), sous, font=moyen, fill=(255, 255, 255), anchor="mm")
    d.rounded_rectangle((150, 820, 650, 900), radius=20, fill=(255, 214, 0))
    d.text((400, 860), "Affiche de démonstration", font=petit, fill=(40, 40, 40), anchor="mm")
    return img


async def _demo_vitrine(db) -> None:
    from datetime import date, timedelta

    fac = await db.scalar(select(Faculte).where(Faculte.sigle == "FS"))
    if not fac:
        return
    today = date.today()
    annonces = [
        ("Les sujets de SN 2025-2026 du semestre 1 sont en ligne", (105, 108, 255)),
        ("Inscriptions pédagogiques du S2 : jusqu'au 15 janvier", (3, 195, 236)),
        ("Nouveau : corrigés officiels en Informatique L2", (113, 221, 55)),
    ]
    for texte, c in annonces:
        img = _degrade(300, 300, c, tuple(max(0, v - 60) for v in c))
        db.add(
            Annonce(
                texte=texte,
                image_id=(await _image(db, img, "annonce.jpg")).id,
                du=today - timedelta(days=3),
                au=today + timedelta(days=30),
                facultes=[fac],
            )
        )
    pubs = [
        (
            "Prépa concours\nENSP 2027",
            "Cours du soir et sujets corrigés",
            "Institut Prépa Plus",
            Cote.gauche,
            1,
            (47, 128, 237),
            (3, 195, 236),
            True,
            False,
        ),
        (
            "Imprimerie\ndu Campus",
            "Impression et reliure dès 10 F",
            "Imprim'Campus",
            Cote.gauche,
            2,
            (255, 171, 0),
            (255, 62, 29),
            False,
            True,
        ),
        (
            "Séminaire IA\net recherche",
            "Jeudi 21 janvier, amphi 500",
            "Club Informatique",
            Cote.droite,
            1,
            (40, 50, 160),
            (105, 108, 255),
            True,
            True,
        ),
    ]
    for titre, sous, prom, cote, rang, c1, c2, souscr, wa in pubs:
        f = await _image(db, _flyer(titre, sous, prom, c1, c2), "flyer.jpg")
        db.add(
            Publicite(
                titre=titre.replace("\n", " "),
                flyer_id=f.id,
                souscription=souscr,
                lien="https://exemple.org/inscription" if souscr else None,
                contact_whatsapp=wa,
                promoteur_nom=prom,
                promoteur_whatsapp="237690000000",
                cote=cote,
                rang=rang,
                du=today - timedelta(days=2),
                au=today + timedelta(days=45),
                statut=StatutPub.publie,
                source="superadmin",
                facultes=[fac],
            )
        )
    f = await _image(
        db,
        _flyer(
            "Cours de soutien\nMaths L1", "Groupes de 10, tous les samedis", "Répét'Sup", (113, 180, 55), (40, 120, 60)
        ),
        "flyer.jpg",
    )
    db.add(
        Publicite(
            titre="Cours de soutien Maths L1",
            flyer_id=f.id,
            souscription=False,
            contact_whatsapp=True,
            promoteur_nom="Répét'Sup",
            promoteur_whatsapp="237677000000",
            cote=Cote.droite,
            rang=2,
            du=today + timedelta(days=1),
            au=today + timedelta(days=31),
            statut=StatutPub.en_attente,
            source="promoteur",
            facultes=[fac],
        )
    )
    await db.commit()
    log.info("Vitrine de démonstration créée (annonces et publicités)")
