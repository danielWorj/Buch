import PersonOutline from "@mui/icons-material/PersonOutline";
import PictureAsPdfRounded from "@mui/icons-material/PictureAsPdfRounded";
import VerifiedUserOutlined from "@mui/icons-material/VerifiedUserOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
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
  Grid2 as Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api, ApiError } from "../api";
import { useEnseignantParDefaut, useReferentielPublic } from "../hooks";
import { C, tint } from "../theme";
import type { Epreuve } from "../types";
import { anneesAcademiques, MATRICULE_RE } from "./annees";
import { EnseignantSelect } from "./EnseignantSelect";
import { FileDrop } from "./FileDrop";

interface Props {
  ouvert: boolean;
  onClose: () => void;
  faculteId: number | null;
  /** Corrigé d'une épreuve connue : on ne redemande que le nom et le matricule. */
  epreuve?: Epreuve;
  onEnvoye: (message: string) => void;
}

const Section = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <Stack direction="row" alignItems="center" gap={0.75} sx={{ mt: 1, mb: 1.5, color: C.heading, fontWeight: 600, fontSize: 13, "& svg": { fontSize: 18 } }}>
    {icon}
    {children}
  </Stack>
);

export function PropositionDialog({ ouvert, onClose, faculteId, epreuve, onEnvoye }: Props) {
  const corrige = !!epreuve;
  const mobile = useMediaQuery(useTheme().breakpoints.down("sm"));
  const ref = useReferentielPublic(corrige ? null : faculteId).data;
  const [f, setF] = useState({ matricule: "", nom: "", departement: "", niveau: "", filiere: "", matiere: "", annee: "", type: "" });
  const [enseignant, setEnseignant] = useState<number | "">("");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [anonyme, setAnonyme] = useState(false);
  const [tente, setTente] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));

  const filieres = ref?.filieres.filter((x) => String(x.departement_id) === f.departement) ?? [];
  const matieres = ref?.matieres.filter((m) => String(m.filiere_id) === f.filiere && String(m.niveau_id) === f.niveau) ?? [];
  const matiere = matieres.find((m) => String(m.id) === f.matiere);
  const defaut = useEnseignantParDefaut(matiere?.id ?? "", f.annee).data?.enseignant_id;

  const requis: (keyof typeof f)[] = corrige ? ["nom", "matricule"] : ["matricule", "departement", "niveau", "filiere", "matiere", "annee", "type"];
  const manquant = (k: keyof typeof f) => tente && !f[k];
  const matriculeOk = MATRICULE_RE.test(f.matricule.trim());

  const envoi = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.set("matricule", f.matricule.trim());
      fd.set("anonyme", String(anonyme));
      if (f.nom.trim()) fd.set("nom", f.nom.trim());
      fichiers.forEach((x) => fd.append("fichiers", x));
      if (corrige) {
        fd.set("epreuve_id", String(epreuve.id));
        return api("/api/public/propositions/corrige", { form: fd });
      }
      fd.set("filiere_id", f.filiere);
      fd.set("niveau_id", f.niveau);
      fd.set("matiere_id", f.matiere);
      fd.set("annee", f.annee);
      fd.set("type", f.type);
      if (enseignant) fd.set("enseignant_id", String(enseignant));
      return api("/api/public/propositions/epreuve", { form: fd });
    },
    onSuccess: () => {
      onEnvoye(corrige ? "Merci ! Votre corrigé sera vérifié avant publication." : "Merci ! Votre épreuve sera vérifiée avant publication.");
      reset();
    },
    onError: (e) => {
      // Hors ligne : le service worker garde l'envoi et le transmettra au retour du réseau
      if (e instanceof ApiError && e.status === 0 && "serviceWorker" in navigator && navigator.serviceWorker.controller) {
        onEnvoye("Vous êtes hors ligne : l'envoi partira automatiquement au retour du réseau.");
        reset();
      }
    },
  });

  function reset() {
    setF({ matricule: "", nom: "", departement: "", niveau: "", filiere: "", matiere: "", annee: "", type: "" });
    setFichiers([]);
    setEnseignant("");
    setAnonyme(false);
    setTente(false);
    onClose();
  }

  function envoyer() {
    setTente(true);
    if (requis.some((k) => !f[k]) || !matriculeOk || !fichiers.length) return;
    envoi.mutate();
  }

  const erreur = tente
    ? requis.some((k) => !f[k])
      ? "Merci de remplir les champs obligatoires (*)."
      : !matriculeOk
        ? "Matricule invalide. Format attendu : 21S4512."
        : !fichiers.length
          ? "Ajoutez le fichier."
          : null
    : null;

  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth="sm" fullScreen={mobile}>
      <DialogTitle>{corrige ? "Proposer un corrigé" : "Proposer une épreuve"}</DialogTitle>
      <DialogContent>
        {corrige && (
          <Stack direction="row" gap={1.5} alignItems="center" sx={{ p: 1.5, mb: 2, borderRadius: 1.5, border: `1px solid ${C.borderLight}`, bgcolor: "#fafafc" }}>
            <Box sx={{ ...tint(C.primary), width: 38, height: 38, borderRadius: 1, display: "grid", placeItems: "center" }}>
              <PictureAsPdfRounded fontSize="small" />
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 600, color: C.heading }}>
                Corrigé de : {epreuve.matiere.code} · {epreuve.type} {epreuve.annee}
              </Typography>
              <Typography variant="caption">{epreuve.matiere.intitule}</Typography>
            </Box>
          </Stack>
        )}

        <Section icon={<PersonOutline />}>Vous</Section>
        <Grid container spacing={2}>
          {corrige ? (
            <>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label="Nom complet *" value={f.nom} onChange={set("nom")} fullWidth size="small" error={manquant("nom")} placeholder="Ex. Awa Mballa" />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label="Matricule *" value={f.matricule} onChange={set("matricule")} fullWidth size="small" error={tente && !matriculeOk} placeholder="Ex. 21S4512" />
              </Grid>
            </>
          ) : (
            <>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField label="Matricule *" value={f.matricule} onChange={set("matricule")} fullWidth size="small" error={tente && !matriculeOk} placeholder="Ex. 21S4512" />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  select
                  label="Département *"
                  value={f.departement}
                  onChange={(e) => setF((v) => ({ ...v, departement: e.target.value, filiere: "", matiere: "" }))}
                  fullWidth
                  size="small"
                  error={manquant("departement")}
                >
                  {ref?.departements.map((d) => (
                    <MenuItem key={d.id} value={String(d.id)}>
                      {d.nom}
                    </MenuItem>
                  )) ?? []}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField select label="Niveau *" value={f.niveau} onChange={(e) => setF((v) => ({ ...v, niveau: e.target.value, matiere: "" }))} fullWidth size="small" error={manquant("niveau")}>
                  {ref?.niveaux.map((n) => (
                    <MenuItem key={n.id} value={String(n.id)}>
                      {n.code}
                    </MenuItem>
                  )) ?? []}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  select
                  label="Filière *"
                  value={f.filiere}
                  onChange={(e) => setF((v) => ({ ...v, filiere: e.target.value, matiere: "" }))}
                  fullWidth
                  size="small"
                  error={manquant("filiere")}
                  disabled={!f.departement}
                  helperText={!f.departement ? "Choisissez d'abord le département" : undefined}
                >
                  {filieres.map((x) => (
                    <MenuItem key={x.id} value={String(x.id)}>
                      {x.nom}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={12}>
                <TextField label="Nom complet (facultatif)" value={f.nom} onChange={set("nom")} fullWidth size="small" />
              </Grid>
            </>
          )}
        </Grid>

        {!corrige && (
          <>
            <Section icon={<DescriptionOutlined />}>L'épreuve</Section>
            <Grid container spacing={2}>
              <Grid size={12}>
                <TextField
                  select
                  label="Matière *"
                  value={f.matiere}
                  onChange={set("matiere")}
                  fullWidth
                  size="small"
                  error={manquant("matiere")}
                  disabled={!f.filiere || !f.niveau}
                  helperText={f.filiere && f.niveau && !matieres.length ? "Aucune matière enregistrée pour cette filière et ce niveau." : undefined}
                >
                  {matieres.map((m) => (
                    <MenuItem key={m.id} value={String(m.id)}>
                      {m.code} — {m.intitule}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6 }}>
                <TextField select label="Année académique *" value={f.annee} onChange={set("annee")} fullWidth size="small" error={manquant("annee")}>
                  {anneesAcademiques().map((a) => (
                    <MenuItem key={a} value={a}>
                      {a}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 6 }}>
                <TextField select label="Type *" value={f.type} onChange={set("type")} fullWidth size="small" error={manquant("type")}>
                  <MenuItem value="CC">CC (contrôle continu)</MenuItem>
                  <MenuItem value="SN">SN (session normale)</MenuItem>
                </TextField>
              </Grid>
              <Grid size={12}>
                <EnseignantSelect
                  enseignants={ref?.enseignants ?? []}
                  departementId={matiere?.departement_id ?? null}
                  value={enseignant}
                  onChange={setEnseignant}
                  parDefaut={defaut}
                  vide="Je ne sais pas"
                />
              </Grid>
            </Grid>
          </>
        )}

        <Box mt={2.5}>
          <FileDrop files={fichiers} onChange={setFichiers} label={corrige ? "Votre corrigé" : "Le sujet"} erreur={tente && !fichiers.length} compact />
        </Box>
        <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={anonyme} onChange={(e) => setAnonyme(e.target.checked)} size="small" />} label={<Typography variant="body2">Rester anonyme sur la plateforme</Typography>} />
        {(erreur || envoi.error) && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {erreur ?? (envoi.error as Error).message}
          </Alert>
        )}
        <Stack direction="row" gap={0.75} alignItems="flex-start" mt={1.5} sx={{ color: C.muted, "& svg": { fontSize: 16, mt: "2px" } }}>
          <VerifiedUserOutlined />
          <Typography variant="caption">Vérifié par un délégué ou un administrateur avant publication. 10 envois maximum par jour et par matricule.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit">
          Annuler
        </Button>
        <Button variant="contained" onClick={envoyer} disabled={envoi.isPending}>
          {envoi.isPending ? "Envoi…" : "Envoyer"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
