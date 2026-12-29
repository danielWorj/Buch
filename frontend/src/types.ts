export type Role = "superadmin" | "admin" | "delegue";
export type TypeEpreuve = "CC" | "SN";
export type Statut = "en_attente" | "publie" | "refuse" | "retire";

export interface Ref {
  id: number;
}

export interface Faculte {
  id: number;
  nom: string;
  sigle: string;
  ville?: string | null;
  nb_epreuves?: number;
}

export interface Departement extends Ref {
  nom: string;
  code?: string | null;
}
export interface Filiere extends Ref {
  nom: string;
  code?: string | null;
  departement_id: number;
}
export interface Niveau extends Ref {
  code: string;
  libelle?: string | null;
  ordre: number;
}
export interface Matiere extends Ref {
  code: string;
  intitule: string;
  semestre?: string | null;
  filiere_id: number;
  niveau_id: number;
  departement_id: number;
}
export interface Enseignant extends Ref {
  nom: string;
  departement_ids: number[];
  actif?: boolean;
}

export interface Referentiel {
  departements: Departement[];
  filieres: Filiere[];
  niveaux: Niveau[];
  matieres: Matiere[];
  enseignants: Enseignant[];
  faculte?: Faculte;
}

export interface FichierInfo {
  id: string;
  pages: number | null;
  taille: number;
  nom?: string;
  sha256?: string;
}

export interface Epreuve {
  id: number;
  faculte_id: number;
  annee: string;
  type: TypeEpreuve;
  matiere: { id: number; code: string; intitule: string; semestre?: string | null };
  niveau: { id: number; code: string };
  filiere: { id: number; nom: string };
  departement: { id: number; nom: string };
  enseignant: { id: number; nom: string } | null;
  fichier: FichierInfo;
  corrige: "officiel" | "etudiant" | "aucun";
  nb_corriges: number;
  vues: number;
  telechargements: number;
  publie_le: string | null;
  contributeur: string;
  // Admin
  statut?: Statut;
  source?: "admin" | "delegue" | "etudiant";
  contributeur_nom?: string | null;
  contributeur_matricule?: string | null;
  anonyme?: boolean;
  motif_refus?: string | null;
  cree_le?: string;
  doublons?: Doublon[];
}

export interface Doublon {
  id: number;
  statut: Statut;
  meme_fichier: boolean;
  libelle: string;
}

export interface Corrige {
  id: number;
  epreuve_id: number;
  officiel: boolean;
  fichier: FichierInfo;
  contributeur: string;
  publie_le: string | null;
  telechargements: number;
  statut?: Statut;
  source?: string;
  contributeur_nom?: string | null;
  contributeur_matricule?: string | null;
  cree_le?: string;
  epreuve?: Epreuve;
}

export interface EpreuveDetail extends Epreuve {
  corriges: Corrige[];
  similaires?: Epreuve[];
}

export interface Page<T> {
  total: number;
  items: T[];
}

export interface Moi {
  id: number;
  nom: string;
  matricule: string;
  role: Role;
  faculte: Faculte | null;
  classe: { filiere: { id: number; nom: string }; niveau: { id: number; code: string } } | null;
}

export interface Compte {
  id: number;
  role: Role;
  nom: string;
  matricule: string;
  telephone: string | null;
  actif: boolean;
  dernier_acces: string | null;
  depots: number;
  filiere: { id: number; nom: string } | null;
  niveau: { id: number; code: string } | null;
}

export interface Signalement {
  id: number;
  motif: string;
  details: string | null;
  statut: string;
  cree_le: string;
  corrige_id: number | null;
  epreuve: Epreuve;
}

// ---------------------------------------------------------------- Vitrine : annonces et publicités

export type Cote = "gauche" | "droite";

export interface AnnoncePublique {
  id: number;
  texte: string;
  image: string;
}

export interface PubPublique {
  id: number;
  titre: string;
  flyer: string;
  souscription: boolean;
  lien: string | null;
  whatsapp: string | null;
  promoteur: string;
  rang: number;
}

export interface Vitrine {
  annonces: AnnoncePublique[];
  gauche: PubPublique[];
  droite: PubPublique[];
}

export interface FaculteCourte {
  id: number;
  sigle: string;
  nom: string;
}

export interface Pub extends PubPublique {
  contact_whatsapp: boolean;
  promoteur_whatsapp: string;
  cote: Cote;
  du: string;
  au: string;
  statut: "en_attente" | "publie" | "refuse" | "suspendu";
  etat: string;
  source: "promoteur" | "admin" | "superadmin";
  motif_refus: string | null;
  vues: number;
  clics: number;
  notifie_le: string | null;
  cree_le: string;
  facultes: FaculteCourte[];
  modifiable: boolean;
  conflits?: string[];
}

export interface Annonce extends AnnoncePublique {
  du: string;
  au: string;
  actif: boolean;
  etat: string;
  facultes: FaculteCourte[];
  par_superadmin: boolean;
  modifiable: boolean;
}

export interface Emplacement {
  rang: number;
  libre: boolean;
  pris_dans: string[];
  prix_jour: number;
  prix_total: number;
}

export interface Disponibilites {
  gauche: Emplacement[];
  droite: Emplacement[];
  gratuit: boolean;
  jours: number;
}
