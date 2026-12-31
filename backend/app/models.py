"""Modèle de données.

Faculté → départements → filières → matières (filière + niveau).
Les enseignants appartiennent à la faculté et interviennent dans un ou plusieurs départements.
Une épreuve = matière + année académique + type (CC/SN) + enseignant.
"""

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Column,
    Computed,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import TSVECTOR, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    # Récupère les valeurs calculées par la base (dates, index) dès l'INSERT/UPDATE,
    # sans chargement paresseux ultérieur (interdit en asynchrone).
    __mapper_args__ = {"eager_defaults": True}


def _enum(e: type[enum.Enum]) -> Enum:
    # VARCHAR + CHECK plutôt qu'un type ENUM natif : plus simple à faire évoluer.
    return Enum(e, native_enum=False, length=20, values_callable=lambda x: [m.value for m in x])


class Role(str, enum.Enum):
    superadmin = "superadmin"
    admin = "admin"
    delegue = "delegue"


class TypeEpreuve(str, enum.Enum):
    CC = "CC"
    SN = "SN"


class Statut(str, enum.Enum):
    en_attente = "en_attente"
    publie = "publie"
    refuse = "refuse"
    retire = "retire"


class Source(str, enum.Enum):
    admin = "admin"
    delegue = "delegue"
    etudiant = "etudiant"


class StatutSignalement(str, enum.Enum):
    ouvert = "ouvert"
    traite = "traite"
    ignore = "ignore"


class Horodatage:
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


# ---------------------------------------------------------------- Référentiel


class Faculte(Horodatage, Base):
    __tablename__ = "faculte"
    id: Mapped[int] = mapped_column(primary_key=True)
    nom: Mapped[str] = mapped_column(String(200))
    sigle: Mapped[str] = mapped_column(String(20), unique=True)
    ville: Mapped[str | None] = mapped_column(String(100))
    actif: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")


class Departement(Horodatage, Base):
    __tablename__ = "departement"
    __table_args__ = (UniqueConstraint("faculte_id", "nom"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    faculte_id: Mapped[int] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"), index=True)
    nom: Mapped[str] = mapped_column(String(150))
    code: Mapped[str | None] = mapped_column(String(20))


class Filiere(Horodatage, Base):
    __tablename__ = "filiere"
    __table_args__ = (UniqueConstraint("departement_id", "nom"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    departement_id: Mapped[int] = mapped_column(ForeignKey("departement.id", ondelete="RESTRICT"), index=True)
    nom: Mapped[str] = mapped_column(String(150))
    code: Mapped[str | None] = mapped_column(String(20))
    departement: Mapped[Departement] = relationship(lazy="joined")


class Niveau(Horodatage, Base):
    __tablename__ = "niveau"
    __table_args__ = (UniqueConstraint("faculte_id", "code"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    faculte_id: Mapped[int] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(10))  # L1, L2… M2
    libelle: Mapped[str | None] = mapped_column(String(100))
    ordre: Mapped[int] = mapped_column(Integer, default=0)


class Matiere(Horodatage, Base):
    __tablename__ = "matiere"
    __table_args__ = (UniqueConstraint("filiere_id", "niveau_id", "code"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    filiere_id: Mapped[int] = mapped_column(ForeignKey("filiere.id", ondelete="RESTRICT"), index=True)
    niveau_id: Mapped[int] = mapped_column(ForeignKey("niveau.id", ondelete="RESTRICT"), index=True)
    code: Mapped[str] = mapped_column(String(20))
    intitule: Mapped[str] = mapped_column(String(200))
    semestre: Mapped[str | None] = mapped_column(String(10))
    filiere: Mapped[Filiere] = relationship(lazy="joined")
    niveau: Mapped[Niveau] = relationship(lazy="joined")


enseignant_departement = Table(
    "enseignant_departement",
    Base.metadata,
    Column("enseignant_id", ForeignKey("enseignant.id", ondelete="CASCADE"), primary_key=True),
    Column("departement_id", ForeignKey("departement.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class Enseignant(Horodatage, Base):
    __tablename__ = "enseignant"
    id: Mapped[int] = mapped_column(primary_key=True)
    faculte_id: Mapped[int] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"), index=True)
    nom: Mapped[str] = mapped_column(String(150))  # ex. « Dr Nkoulou »
    actif: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    departements: Mapped[list[Departement]] = relationship(secondary=enseignant_departement, lazy="selectin")


# ---------------------------------------------------------------- Comptes


class Utilisateur(Horodatage, Base):
    """Super admin, admin de faculté ou délégué. Connexion : matricule + code généré."""

    __tablename__ = "utilisateur"
    __table_args__ = (UniqueConstraint("faculte_id", "matricule"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    role: Mapped[Role] = mapped_column(_enum(Role), index=True)
    faculte_id: Mapped[int | None] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"), index=True)
    nom: Mapped[str] = mapped_column(String(150))
    matricule: Mapped[str] = mapped_column(String(40), index=True)
    code_hash: Mapped[str] = mapped_column(String(200))
    telephone: Mapped[str | None] = mapped_column(String(40))
    # Classe gérée par un délégué
    filiere_id: Mapped[int | None] = mapped_column(ForeignKey("filiere.id", ondelete="SET NULL"))
    niveau_id: Mapped[int | None] = mapped_column(ForeignKey("niveau.id", ondelete="SET NULL"))
    actif: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    dernier_acces: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------------------------------------------------------------- Contenus


class Fichier(Base):
    __tablename__ = "fichier"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cle: Mapped[str] = mapped_column(String(200))  # chemin dans le stockage
    nom_original: Mapped[str] = mapped_column(String(255))
    mime: Mapped[str] = mapped_column(String(100))
    taille: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64), index=True)
    pages: Mapped[int | None] = mapped_column(Integer)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Epreuve(Horodatage, Base):
    __tablename__ = "epreuve"
    __table_args__ = (
        # Filtres de l'annuaire public
        Index("ix_epreuve_filtres", "statut", "faculte_id", "niveau_id", "annee", "type"),
        Index("ix_epreuve_matiere_annee", "matiere_id", "annee"),
        # Recherche plein texte (français, sans accents) et recherche approchée (fautes, mots partiels)
        Index("ix_epreuve_search_vector", "search_vector", postgresql_using="gin"),
        Index(
            "ix_epreuve_search_trgm",
            "search_text",
            postgresql_using="gin",
            postgresql_ops={"search_text": "gin_trgm_ops"},
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    # Dénormalisé depuis la matière pour filtrer vite et isoler chaque faculté
    faculte_id: Mapped[int] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"))
    departement_id: Mapped[int] = mapped_column(ForeignKey("departement.id"), index=True)
    filiere_id: Mapped[int] = mapped_column(ForeignKey("filiere.id"), index=True)
    niveau_id: Mapped[int] = mapped_column(ForeignKey("niveau.id"))
    matiere_id: Mapped[int] = mapped_column(ForeignKey("matiere.id", ondelete="RESTRICT"))
    annee: Mapped[str] = mapped_column(String(9))  # 2024-2025
    type: Mapped[TypeEpreuve] = mapped_column(_enum(TypeEpreuve))
    enseignant_id: Mapped[int | None] = mapped_column(ForeignKey("enseignant.id", ondelete="SET NULL"), index=True)
    fichier_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("fichier.id"))

    statut: Mapped[Statut] = mapped_column(_enum(Statut), default=Statut.en_attente)
    source: Mapped[Source] = mapped_column(_enum(Source))
    soumis_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    contributeur_nom: Mapped[str | None] = mapped_column(String(150))
    contributeur_matricule: Mapped[str | None] = mapped_column(String(40), index=True)
    anonyme: Mapped[bool] = mapped_column(Boolean, default=False)
    motif_refus: Mapped[str | None] = mapped_column(String(300))
    valide_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    publie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    vues: Mapped[int] = mapped_column(Integer, default=0)
    telechargements: Mapped[int] = mapped_column(Integer, default=0)

    search_text: Mapped[str] = mapped_column(Text, default="")
    search_vector = mapped_column(
        TSVECTOR, Computed("to_tsvector('french'::regconfig, coalesce(search_text, ''))", persisted=True)
    )

    matiere: Mapped[Matiere] = relationship(lazy="joined")
    enseignant: Mapped[Enseignant | None] = relationship(lazy="joined")
    fichier: Mapped[Fichier] = relationship(lazy="joined")
    departement: Mapped[Departement] = relationship(lazy="joined")
    corriges: Mapped[list["Corrige"]] = relationship(
        back_populates="epreuve",
        lazy="selectin",
        order_by="Corrige.id",
        # Supprimer une épreuve supprime ses corrigés (sans tenter de vider epreuve_id)
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Corrige(Horodatage, Base):
    __tablename__ = "corrige"
    __table_args__ = (Index("ix_corrige_epreuve_statut", "epreuve_id", "statut"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    epreuve_id: Mapped[int] = mapped_column(ForeignKey("epreuve.id", ondelete="CASCADE"))
    fichier_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("fichier.id"))
    officiel: Mapped[bool] = mapped_column(Boolean, default=False)
    statut: Mapped[Statut] = mapped_column(_enum(Statut), default=Statut.en_attente, index=True)
    source: Mapped[Source] = mapped_column(_enum(Source))
    soumis_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    contributeur_nom: Mapped[str | None] = mapped_column(String(150))
    contributeur_matricule: Mapped[str | None] = mapped_column(String(40), index=True)
    anonyme: Mapped[bool] = mapped_column(Boolean, default=False)
    motif_refus: Mapped[str | None] = mapped_column(String(300))
    valide_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    publie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    telechargements: Mapped[int] = mapped_column(Integer, default=0)

    epreuve: Mapped[Epreuve] = relationship(back_populates="corriges")
    fichier: Mapped[Fichier] = relationship(lazy="joined")


class Signalement(Base):
    __tablename__ = "signalement"
    __table_args__ = (Index("ix_signalement_faculte_statut", "faculte_id", "statut"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    faculte_id: Mapped[int] = mapped_column(ForeignKey("faculte.id", ondelete="CASCADE"))
    epreuve_id: Mapped[int] = mapped_column(ForeignKey("epreuve.id", ondelete="CASCADE"))
    corrige_id: Mapped[int | None] = mapped_column(ForeignKey("corrige.id", ondelete="CASCADE"))
    motif: Mapped[str] = mapped_column(String(100))
    details: Mapped[str | None] = mapped_column(String(1000))
    statut: Mapped[StatutSignalement] = mapped_column(_enum(StatutSignalement), default=StatutSignalement.ouvert)
    traite_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    traite_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    epreuve: Mapped[Epreuve] = relationship(lazy="joined")


# ---------------------------------------------------------------- Vitrine : annonces et publicités


class StatutPub(str, enum.Enum):
    en_attente = "en_attente"
    publie = "publie"
    refuse = "refuse"
    suspendu = "suspendu"


class Cote(str, enum.Enum):
    gauche = "gauche"
    droite = "droite"


# Une annonce ou une publicité peut cibler plusieurs facultés (le super admin et les promoteurs choisissent).
annonce_faculte = Table(
    "annonce_faculte",
    Base.metadata,
    Column("annonce_id", ForeignKey("annonce.id", ondelete="CASCADE"), primary_key=True),
    Column("faculte_id", ForeignKey("faculte.id", ondelete="CASCADE"), primary_key=True, index=True),
)
publicite_faculte = Table(
    "publicite_faculte",
    Base.metadata,
    Column("publicite_id", ForeignKey("publicite.id", ondelete="CASCADE"), primary_key=True),
    Column("faculte_id", ForeignKey("faculte.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class Annonce(Horodatage, Base):
    """Annonce du ruban défilant : une image et un texte court, sur une période."""

    __tablename__ = "annonce"
    __table_args__ = (Index("ix_annonce_periode", "actif", "du", "au"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    texte: Mapped[str] = mapped_column(String(140))
    image_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("fichier.id", ondelete="RESTRICT"))
    du: Mapped[date] = mapped_column(Date)
    au: Mapped[date] = mapped_column(Date)
    actif: Mapped[bool] = mapped_column(Boolean, default=True)
    par_superadmin: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))

    image: Mapped[Fichier] = relationship(lazy="joined")
    facultes: Mapped[list[Faculte]] = relationship(secondary=annonce_faculte, lazy="selectin")


class Publicite(Horodatage, Base):
    """Publicité d'un promoteur : son flyer, un objectif (souscription et/ou WhatsApp), un emplacement et une période.

    Emplacement = côté (gauche/droite) + rang dans le carrousel (1 à 4). Un rang n'accueille qu'une publicité
    publiée par faculté et par période.
    """

    __tablename__ = "publicite"
    __table_args__ = (Index("ix_publicite_emplacement", "statut", "cote", "rang", "du", "au"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    titre: Mapped[str] = mapped_column(String(120))
    flyer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("fichier.id", ondelete="RESTRICT"))
    souscription: Mapped[bool] = mapped_column(Boolean, default=False)
    lien: Mapped[str | None] = mapped_column(String(500))
    contact_whatsapp: Mapped[bool] = mapped_column(Boolean, default=False)
    promoteur_nom: Mapped[str] = mapped_column(String(150))
    promoteur_whatsapp: Mapped[str] = mapped_column(String(20))
    cote: Mapped[Cote] = mapped_column(_enum(Cote))
    rang: Mapped[int] = mapped_column(Integer)
    du: Mapped[date] = mapped_column(Date)
    au: Mapped[date] = mapped_column(Date)
    statut: Mapped[StatutPub] = mapped_column(_enum(StatutPub), default=StatutPub.en_attente)
    source: Mapped[str] = mapped_column(String(20), default="promoteur")  # promoteur | admin | superadmin
    motif_refus: Mapped[str | None] = mapped_column(String(300))
    cree_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    valide_par_id: Mapped[int | None] = mapped_column(ForeignKey("utilisateur.id", ondelete="SET NULL"))
    notifie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    vues: Mapped[int] = mapped_column(Integer, default=0)
    clics: Mapped[int] = mapped_column(Integer, default=0)

    flyer: Mapped[Fichier] = relationship(lazy="joined")
    facultes: Mapped[list[Faculte]] = relationship(secondary=publicite_faculte, lazy="selectin")


class Tarif(Base):
    """Prix par jour d'un emplacement (0 = gratuit, offre de lancement)."""

    __tablename__ = "tarif"
    cote: Mapped[Cote] = mapped_column(_enum(Cote), primary_key=True)
    rang: Mapped[int] = mapped_column(Integer, primary_key=True)
    prix_jour: Mapped[int] = mapped_column(Integer, default=0)
