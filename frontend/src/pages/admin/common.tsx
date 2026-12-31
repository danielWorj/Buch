import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import KeyRounded from "@mui/icons-material/KeyRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import PictureAsPdfOutlined from "@mui/icons-material/PictureAsPdfOutlined";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useState, type ReactNode } from "react";
import { api, fichierPriveUrl } from "../../api";
import { anneesAcademiques } from "../../components/annees";
import { EnseignantSelect } from "../../components/EnseignantSelect";
import { FileDrop } from "../../components/FileDrop";
import { useAction, useEnseignantParDefaut, useReferentielAdmin } from "../../hooks";
import { C, tint } from "../../theme";
import type { Corrige, Epreuve, FichierInfo, Matiere } from "../../types";
import { useAuth } from "../../auth";

export function FormDialog({ titre, ouvert, onClose, onValider, children, valider = "Enregistrer", desactive, large }: { titre: string; ouvert: boolean; onClose: () => void; onValider: () => Promise<unknown>; children: ReactNode; valider?: string; desactive?: boolean; large?: boolean }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const mobile = useMediaQuery(useTheme().breakpoints.down("sm"));
  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth={large ? "md" : "sm"} fullScreen={mobile}>
      <DialogTitle>{titre}</DialogTitle>
      <DialogContent>
        <Stack gap={2} pt={1}>
          {children}
          {erreur && <Alert severity="error">{erreur}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button color="inherit" onClick={onClose}>
          Annuler
        </Button>
        <Button
          variant="contained"
          disabled={envoi || desactive}
          onClick={async () => {
            setErreur(null);
            setEnvoi(true);
            try {
              await onValider();
              onClose();
            } catch (e) {
              setErreur((e as Error).message);
            } finally {
              setEnvoi(false);
            }
          }}
        >
          {envoi ? "…" : valider}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function Confirmer({ ouvert, titre, texte, onClose, onConfirmer, action = "Confirmer", danger }: { ouvert: boolean; titre: string; texte: ReactNode; onClose: () => void; onConfirmer: () => Promise<unknown>; action?: string; danger?: boolean }) {
  return (
    <FormDialog titre={titre} ouvert={ouvert} onClose={onClose} onValider={onConfirmer} valider={action}>
      <Typography sx={danger ? { color: C.error } : undefined}>{texte}</Typography>
    </FormDialog>
  );
}

/** Affiche une seule fois le code de connexion généré. */
export function CodeDialog({ code, nom, onClose }: { code: string | null; nom: string; onClose: () => void }) {
  const [copie, setCopie] = useState(false);
  return (
    <Dialog open={!!code} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Code de connexion</DialogTitle>
      <DialogContent>
        <Typography mb={2}>
          Transmettez ce code à <b>{nom}</b>. Il ne sera plus affiché : en cas de perte, générez-en un nouveau.
        </Typography>
        <Stack direction="row" alignItems="center" gap={1.5} sx={{ ...tint(C.primary, 0.1), p: 2, borderRadius: 2 }}>
          <KeyRounded />
          <Typography sx={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, letterSpacing: 1, flex: 1 }}>{code}</Typography>
          <Button
            size="small"
            startIcon={<ContentCopyRounded />}
            onClick={() => {
              navigator.clipboard?.writeText(code ?? "").then(() => setCopie(true));
            }}
          >
            {copie ? "Copié" : "Copier"}
          </Button>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="contained" onClick={onClose}>
          J'ai noté le code
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Matières utilisables : celles de la classe pour un délégué. */
export function useMatieresAutorisees(): Matiere[] {
  const { moi } = useAuth();
  const ref = useReferentielAdmin().data;
  const toutes = ref?.matieres ?? [];
  if (moi?.role === "delegue" && moi.classe) return toutes.filter((m) => m.filiere_id === moi.classe!.filiere.id && m.niveau_id === moi.classe!.niveau.id);
  return toutes;
}

export function SelectMatiere({ value, onChange, size = "small", filtre }: { value: number | ""; onChange: (v: number | "") => void; size?: "small" | "medium"; filtre?: boolean }) {
  const matieres = useMatieresAutorisees();
  const ref = useReferentielAdmin().data;
  const niveau = (id: number) => ref?.niveaux.find((n) => n.id === id)?.code ?? "";
  return (
    <TextField select label={filtre ? "Matière" : "Matière *"} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} size={size} fullWidth SelectProps={{ MenuProps: { PaperProps: { sx: { maxHeight: 380 } } } }}>
      {filtre && (
        <MenuItem value="">
          <em>Toutes les matières</em>
        </MenuItem>
      )}
      {matieres.length === 0 && (
        <MenuItem value="" disabled>
          Aucune matière : complétez le référentiel
        </MenuItem>
      )}
      {matieres.map((m) => (
        <MenuItem key={m.id} value={m.id}>
          {m.code} — {m.intitule} <Box component="span" sx={{ color: C.muted, ml: 1 }}>({niveau(m.niveau_id)})</Box>
        </MenuItem>
      ))}
    </TextField>
  );
}

export function SelectAnnee({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextField select label="Année académique *" value={value} onChange={(e) => onChange(e.target.value)} size="small" fullWidth>
      {anneesAcademiques(10).map((a) => (
        <MenuItem key={a} value={a}>
          {a}
        </MenuItem>
      ))}
    </TextField>
  );
}

export function SelectType({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextField select label="Type *" value={value} onChange={(e) => onChange(e.target.value)} size="small" fullWidth>
      <MenuItem value="CC">CC</MenuItem>
      <MenuItem value="SN">SN</MenuItem>
    </TextField>
  );
}

/** Champ enseignant branché sur le référentiel et sur la règle « même enseignant CC/SN ». */
export function ChampEnseignant({ matiereId, annee, value, onChange, saufId }: { matiereId: number | ""; annee: string; value: number | ""; onChange: (v: number | "") => void; saufId?: number }) {
  const ref = useReferentielAdmin().data;
  const matiere = ref?.matieres.find((m) => m.id === matiereId);
  const defaut = useEnseignantParDefaut(matiereId, annee, false, saufId).data?.enseignant_id;
  return <EnseignantSelect key={`${matiereId}-${annee}`} enseignants={ref?.enseignants ?? []} departementId={matiere?.departement_id ?? null} value={value} onChange={onChange} parDefaut={defaut} />;
}

export function EditionEpreuve({ e, onClose }: { e: Epreuve | null; onClose: () => void }) {
  const [matiere, setMatiere] = useState<number | "">(e?.matiere.id ?? "");
  const [annee, setAnnee] = useState(e?.annee ?? "");
  const [type, setType] = useState<string>(e?.type ?? "CC");
  const [ens, setEns] = useState<number | "">(e?.enseignant?.id ?? "");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const action = useAction(async () => {
    await api(`/api/admin/epreuves/${e!.id}`, { method: "PATCH", json: { matiere_id: matiere, annee, type, enseignant_id: ens || null } });
    if (fichiers.length) await remplacerFichier(`/api/admin/epreuves/${e!.id}/fichier`, fichiers);
  });
  if (!e) return null;
  return (
    <FormDialog titre={`Modifier ${e.matiere.code} · ${e.type} ${e.annee}`} ouvert onClose={onClose} onValider={() => action.mutateAsync(undefined)} desactive={!matiere || !annee}>
      <SelectMatiere value={matiere} onChange={setMatiere} />
      <Stack direction="row" gap={2}>
        <SelectAnnee value={annee} onChange={setAnnee} />
        <SelectType value={type} onChange={setType} />
      </Stack>
      <ChampEnseignant matiereId={matiere} annee={annee} value={ens} onChange={setEns} saufId={e.id} />
      <ChampDocument actuel={e.fichier} fichiers={fichiers} onChange={setFichiers} label="Nouveau sujet" />
    </FormDialog>
  );
}

const remplacerFichier = (url: string, fichiers: File[]) => {
  const fd = new FormData();
  fichiers.forEach((f) => fd.append("fichiers", f));
  return api(url, { method: "PUT", form: fd });
};

/** Document déjà déposé, avec possibilité de le remplacer (PDF ou photos). */
function ChampDocument({ actuel, fichiers, onChange, label }: { actuel: FichierInfo; fichiers: File[]; onChange: (f: File[]) => void; label: string }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 600, color: C.heading, mb: 1 }}>
        Document
      </Typography>
      <Stack direction="row" alignItems="center" gap={1.25} sx={{ p: 1.25, mb: 1.25, border: `1px solid ${C.border}`, borderRadius: 1.5, opacity: fichiers.length ? 0.55 : 1 }}>
        <PictureAsPdfOutlined sx={{ color: C.error }} />
        <Typography variant="body2" sx={{ flex: 1 }}>
          {fichiers.length ? "Sera remplacé par le nouveau document" : "Document actuel"}
          {actuel.pages ? ` · ${actuel.pages} page${actuel.pages > 1 ? "s" : ""}` : ""} · {Math.max(1, Math.round(actuel.taille / 1024))} Ko
        </Typography>
        <Button size="small" endIcon={<OpenInNewRounded fontSize="small" />} component="a" href={fichierPriveUrl(actuel.id)} target="_blank" rel="noopener">
          Voir
        </Button>
      </Stack>
      <FileDrop files={fichiers} onChange={onChange} label={label} compact aide="Facultatif : déposez un PDF ou des photos pour remplacer le document actuel." />
    </Box>
  );
}

/** Remplacer le document d'un corrigé. */
export function RemplacerCorrige({ c, onClose }: { c: Corrige; onClose: () => void }) {
  const [fichiers, setFichiers] = useState<File[]>([]);
  const action = useAction(() => remplacerFichier(`/api/admin/corriges/${c.id}/fichier`, fichiers));
  return (
    <FormDialog titre="Remplacer le document du corrigé" ouvert onClose={onClose} onValider={() => action.mutateAsync(undefined)} desactive={!fichiers.length} valider="Remplacer">
      <ChampDocument actuel={c.fichier} fichiers={fichiers} onChange={setFichiers} label="Nouveau corrigé" />
    </FormDialog>
  );
}

export function AjoutCorrige({ e, onClose }: { e: Epreuve | null; onClose: () => void }) {
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [officiel, setOfficiel] = useState(true);
  const action = useAction(() => {
    const fd = new FormData();
    fichiers.forEach((f) => fd.append("fichiers", f));
    fd.set("officiel", String(officiel));
    return api(`/api/admin/epreuves/${e!.id}/corriges`, { form: fd });
  });
  if (!e) return null;
  return (
    <FormDialog titre={`Ajouter un corrigé — ${e.matiere.code} · ${e.type} ${e.annee}`} ouvert onClose={onClose} onValider={() => action.mutateAsync(undefined)} desactive={!fichiers.length} valider="Publier le corrigé">
      <FileDrop files={fichiers} onChange={setFichiers} label="Le corrigé" />
      <FormControlLabel control={<Checkbox checked={officiel} onChange={(x) => setOfficiel(x.target.checked)} />} label="Corrigé officiel (fourni par l'enseignant)" />
    </FormDialog>
  );
}
