"""Règles métier partagées par l'API publique et les espaces d'administration."""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import Select, and_, desc, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.text import normalize
from app.models import Corrige, Epreuve, Matiere, Niveau, Source, Statut, TypeEpreuve, Utilisateur

# ---------------------------------------------------------------- Index de recherche


def texte_recherche(e: Epreuve) -> str:
    m = e.matiere
    parts = [
        m.code,
        m.intitule,
        m.filiere.nom,
        m.filiere.departement.nom,
        m.niveau.code,
        m.semestre,
        e.annee,
        e.type.value if e.type else "",
        e.enseignant.nom if e.enseignant else "",
    ]
    return normalize(" ".join(p for p in parts if p))


async def indexer(db: AsyncSession, e: Epreuve) -> None:
    """Charge matière et enseignant puis met à jour le texte indexé (évite tout chargement paresseux)."""
    from app.models import Enseignant

    e.matiere = await db.get(Matiere, e.matiere_id, populate_existing=True)
    e.enseignant = await db.get(Enseignant, e.enseignant_id) if e.enseignant_id else None
    e.search_text = texte_recherche(e)


async def rafraichir_recherche(db: AsyncSession, *conditions) -> None:
    """Recalcule le texte indexé après le renommage d'une matière, d'une filière ou d'un enseignant."""
    for e in (await db.scalars(select(Epreuve).where(*conditions))).unique():
        e.search_text = texte_recherche(e)


# ---------------------------------------------------------------- Enseignant par défaut


async def enseignant_par_defaut(
    db: AsyncSession, matiere_id: int, annee: str, sauf_id: int | None = None
) -> int | None:
    """Le même enseignant fait en général le CC et la SN d'une matière pour une année."""
    stmt = (
        select(Epreuve.enseignant_id)
        .where(
            Epreuve.matiere_id == matiere_id,
            Epreuve.annee == annee,
            Epreuve.enseignant_id.is_not(None),
            Epreuve.statut.in_([Statut.publie, Statut.en_attente]),
        )
        .order_by(Epreuve.statut == Statut.en_attente, Epreuve.id)  # publiées d'abord
        .limit(1)
    )
    if sauf_id:
        stmt = stmt.where(Epreuve.id != sauf_id)
    return await db.scalar(stmt)


# ---------------------------------------------------------------- Requêtes d'annuaire

nb_corriges = (
    select(func.count(Corrige.id))
    .where(Corrige.epreuve_id == Epreuve.id, Corrige.statut == Statut.publie)
    .correlate(Epreuve)
    .scalar_subquery()
)
corrige_officiel = (
    select(func.coalesce(func.bool_or(Corrige.officiel), False))
    .where(Corrige.epreuve_id == Epreuve.id, Corrige.statut == Statut.publie)
    .correlate(Epreuve)
    .scalar_subquery()
)


def filtrer(
    stmt: Select,
    *,
    faculte_id=None,
    departement_id=None,
    filiere_id=None,
    niveau_id=None,
    niveau_code=None,
    matiere_id=None,
    enseignant_id=None,
    annee=None,
    type=None,
    avec_corrige=False,
    q=None,
    statut=None,
) -> Select:
    conds = []
    if statut is not None:
        conds.append(Epreuve.statut == statut)
    for col, val in (
        (Epreuve.faculte_id, faculte_id),
        (Epreuve.departement_id, departement_id),
        (Epreuve.filiere_id, filiere_id),
        (Epreuve.niveau_id, niveau_id),
        (Epreuve.matiere_id, matiere_id),
        (Epreuve.enseignant_id, enseignant_id),
        (Epreuve.annee, annee),
    ):
        if val:
            conds.append(col == val)
    if type:
        conds.append(Epreuve.type == TypeEpreuve(type))
    if niveau_code:
        conds.append(Epreuve.niveau_id.in_(select(Niveau.id).where(Niveau.code == niveau_code)))
    if avec_corrige:
        conds.append(nb_corriges > 0)
    if q and (qn := normalize(q)):
        # Plein texte (radicaux français) OU sous-chaîne (index trigrammes) pour les fautes et mots partiels
        conds.append(
            or_(
                Epreuve.search_vector.op("@@")(func.websearch_to_tsquery("french", qn)),
                Epreuve.search_text.ilike(f"%{qn}%"),
            )
        )
    return stmt.where(and_(*conds)) if conds else stmt


def trier(stmt: Select, tri: str, q: str | None) -> Select:
    if q and (qn := normalize(q)):
        stmt = stmt.order_by(desc(func.ts_rank(Epreuve.search_vector, func.websearch_to_tsquery("french", qn))))
    if tri == "vues":
        return stmt.order_by(Epreuve.vues.desc(), Epreuve.id.desc())
    if tri == "matiere":
        return stmt.order_by(Epreuve.search_text, Epreuve.annee.desc())
    return stmt.order_by(Epreuve.annee.desc(), Epreuve.publie_le.desc().nulls_last(), Epreuve.id.desc())


# ---------------------------------------------------------------- Sérialisation


def _ref(obj, *champs) -> dict | None:
    return {c: getattr(obj, c) for c in ("id", *champs)} if obj else None


def contributeur(source: Source, nom: str | None, anonyme: bool) -> str:
    if source == Source.etudiant:
        return "Étudiant (anonyme)" if anonyme or not nom else nom
    return "Délégué de classe" if source == Source.delegue else "Administration"


def epreuve_dict(e: Epreuve, nb_corr: int | None = None, officiel: bool | None = None, admin: bool = False) -> dict:
    m = e.matiere
    if nb_corr is None:
        publies = [c for c in e.corriges if c.statut == Statut.publie]
        nb_corr, officiel = len(publies), any(c.officiel for c in publies)
    d: dict[str, Any] = {
        "id": e.id,
        "faculte_id": e.faculte_id,
        "annee": e.annee,
        "type": e.type.value,
        "matiere": _ref(m, "code", "intitule", "semestre"),
        "niveau": _ref(m.niveau, "code"),
        "filiere": _ref(m.filiere, "nom"),
        "departement": _ref(m.filiere.departement, "nom"),
        "enseignant": _ref(e.enseignant, "nom"),
        "fichier": {"id": str(e.fichier.id), "pages": e.fichier.pages, "taille": e.fichier.taille},
        "corrige": "officiel" if officiel else ("etudiant" if nb_corr else "aucun"),
        "nb_corriges": nb_corr,
        "vues": e.vues,
        "telechargements": e.telechargements,
        "publie_le": e.publie_le,
        "contributeur": contributeur(e.source, e.contributeur_nom, e.anonyme),
    }
    if admin:
        d |= {
            "statut": e.statut.value,
            "source": e.source.value,
            "contributeur_nom": e.contributeur_nom,
            "contributeur_matricule": e.contributeur_matricule,
            "anonyme": e.anonyme,
            "motif_refus": e.motif_refus,
            "cree_le": e.cree_le,
            "fichier": d["fichier"] | {"nom": e.fichier.nom_original, "sha256": e.fichier.sha256},
        }
    return d


def corrige_dict(c: Corrige, admin: bool = False) -> dict:
    d = {
        "id": c.id,
        "epreuve_id": c.epreuve_id,
        "officiel": c.officiel,
        "fichier": {"id": str(c.fichier.id), "pages": c.fichier.pages, "taille": c.fichier.taille},
        "contributeur": contributeur(c.source, c.contributeur_nom, c.anonyme),
        "publie_le": c.publie_le,
        "telechargements": c.telechargements,
    }
    if admin:
        d |= {
            "statut": c.statut.value,
            "source": c.source.value,
            "contributeur_nom": c.contributeur_nom,
            "contributeur_matricule": c.contributeur_matricule,
            "anonyme": c.anonyme,
            "motif_refus": c.motif_refus,
            "cree_le": c.cree_le,
            "fichier": d["fichier"] | {"nom": c.fichier.nom_original, "sha256": c.fichier.sha256},
        }
    return d


# ---------------------------------------------------------------- Publication


def publier(obj: Epreuve | Corrige, par: Utilisateur | None) -> None:
    obj.statut = Statut.publie
    obj.publie_le = datetime.now(UTC)
    obj.motif_refus = None
    obj.valide_par_id = par.id if par else None


async def doublons(db: AsyncSession, e: Epreuve) -> list[dict]:
    """Même fichier, ou même matière + année + type déjà présents."""
    stmt = (
        select(Epreuve)
        .where(
            Epreuve.id != e.id,
            Epreuve.statut.in_([Statut.publie, Statut.en_attente]),
            or_(
                Epreuve.fichier.has(sha256=e.fichier.sha256),
                and_(Epreuve.matiere_id == e.matiere_id, Epreuve.annee == e.annee, Epreuve.type == e.type),
            ),
        )
        .limit(5)
    )
    return [
        {
            "id": d.id,
            "statut": d.statut.value,
            "meme_fichier": d.fichier.sha256 == e.fichier.sha256,
            "libelle": f"{d.matiere.code} · {d.type.value} {d.annee}",
        }
        for d in (await db.scalars(stmt)).unique()
    ]


async def matiere_complete(db: AsyncSession, matiere_id: int) -> Matiere | None:
    return await db.get(Matiere, matiere_id)


async def incrementer(db: AsyncSession, model, obj_id: int, champ: str) -> None:
    await db.execute(update(model).where(model.id == obj_id).values({champ: getattr(model, champ) + 1}))
    await db.commit()
