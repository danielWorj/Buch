import AddRounded from "@mui/icons-material/AddRounded";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import ErrorOutlineRounded from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import { Alert, Box, Button, Card, CardContent, Grid2 as Grid, IconButton, Stack, Typography } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { BesoinFaculte } from "../../components/AdminLayout";
import { anneesAcademiques } from "../../components/annees";
import { FileDrop } from "../../components/FileDrop";
import { useToast } from "../../components/PublicLayout";
import { PageTitle } from "../../components/ui";
import { useTitre } from "../../hooks";
import { C } from "../../theme";
import type { Epreuve, Matiere } from "../../types";
import { ChampEnseignant, SelectAnnee, SelectMatiere, SelectType, useMatieresAutorisees } from "./common";

interface Ligne {
  cle: number;
  fichiers: File[];
  corrige: File[];
  matiere: number | "";
  annee: string;
  type: string;
  enseignant: number | "";
  etat?: "ok" | "erreur";
  message?: string;
  doublons?: Epreuve["doublons"];
  devine?: boolean;
}

let compteur = 0;

/** Pré-remplit le classement depuis le nom du fichier, ex. « CC_INF211_2024.pdf ». */
function deviner(nom: string, matieres: Matiere[]): Partial<Ligne> {
  const n = nom.toUpperCase();
  const type = /(^|[^A-Z])SN([^A-Z]|$)|SESSION/.test(n) ? "SN" : /(^|[^A-Z])CC([^A-Z]|$)|CONTROLE/.test(n) ? "CC" : "";
  const m = matieres.find((x) => n.replace(/[\s_-]/g, "").includes(x.code.replace(/[\s_-]/g, "")));
  const an = n.match(/(20\d{2})\s*[-_/]?\s*(20\d{2})?/);
  let annee = "";
  if (an) {
    const a = Number(an[1]);
    annee = an[2] && Number(an[2]) === a + 1 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
    if (!anneesAcademiques(10).includes(annee)) annee = "";
  }
  return { type, matiere: m?.id ?? "", annee, devine: !!(type || m || annee) };
}

export default function Depot() {
  useTitre("Déposer des épreuves");
  const { moi } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const matieres = useMatieresAutorisees();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [envoi, setEnvoi] = useState(false);

  const ajouter = (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf");
    const photos = files.filter((f) => f.type.startsWith("image/"));
    // Un PDF = une épreuve ; les photos déposées ensemble = une épreuve (une photo par page)
    const groupes = [...pdfs.map((f) => [f]), ...(photos.length ? [photos] : [])];
    setLignes((l) => [...l, ...groupes.map((g) => ({ cle: ++compteur, fichiers: g, corrige: [], matiere: "" as const, annee: "", type: "", enseignant: "" as const, ...deviner(g[0].name, matieres) }))]);
  };
  const maj = (cle: number, v: Partial<Ligne>) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, ...v, etat: undefined, message: undefined } : x)));
  const aEnvoyer = lignes.filter((l) => l.etat !== "ok");
  const incompletes = aEnvoyer.filter((l) => !l.fichiers.length || !l.matiere || !l.annee || !l.type);

  async function publier() {
    setEnvoi(true);
    let ok = 0;
    for (const l of aEnvoyer) {
      const fd = new FormData();
      l.fichiers.forEach((f) => fd.append("fichiers", f));
      l.corrige.forEach((f) => fd.append("corrige_officiel", f));
      fd.set("matiere_id", String(l.matiere));
      fd.set("annee", l.annee);
      fd.set("type", l.type);
      if (l.enseignant) fd.set("enseignant_id", String(l.enseignant));
      try {
        const r = await api<Epreuve>("/api/admin/epreuves", { form: fd });
        ok++;
        setLignes((ls) => ls.map((x) => (x.cle === l.cle ? { ...x, etat: "ok", doublons: r.doublons } : x)));
      } catch (e) {
        setLignes((ls) => ls.map((x) => (x.cle === l.cle ? { ...x, etat: "erreur", message: (e as Error).message } : x)));
      }
    }
    setEnvoi(false);
    qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["public"] });
    if (ok) toast(`${ok} épreuve${ok > 1 ? "s" : ""} publiée${ok > 1 ? "s" : ""} dans l'annuaire`);
  }

  return (
    <BesoinFaculte>
      <>
        <PageTitle avant={moi?.role === "delegue" ? "Ma classe" : "Contenus"} titre="Déposer des épreuves" />
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,2.2fr) minmax(0,1fr)" }, gap: 3, alignItems: "start" }}>
          <Card>
            <CardContent>
              <Typography variant="h5" mb={2}>
                1. Fichiers
              </Typography>
              <FileDrop files={[]} onChange={ajouter} label="Déposez plusieurs fichiers à la fois" />
              {lignes.length > 0 && (
                <>
                  <Typography variant="h5" mt={3} mb={1}>
                    2. Vérifier le classement{" "}
                    <Typography component="span" variant="body2" color="text.secondary">
                      ({lignes.length})
                    </Typography>
                  </Typography>
                  {lignes.map((l) => (
                    <Box key={l.cle} sx={{ py: 2, borderTop: `1px solid ${C.borderLight}` }}>
                      <Stack direction="row" alignItems="center" gap={1} mb={1.5}>
                        {l.etat === "ok" ? <CheckCircleRounded sx={{ color: "#5bb42b" }} /> : l.etat === "erreur" ? <ErrorOutlineRounded color="error" /> : null}
                        <Typography sx={{ fontWeight: 600, color: C.heading, flex: 1, minWidth: 0 }} noWrap>
                          {l.fichiers.length === 1 ? l.fichiers[0].name : `${l.fichiers.length} photos`}
                        </Typography>
                        {l.devine && !l.etat && (
                          <Stack direction="row" gap={0.5} alignItems="center" sx={{ color: "#02a4c7", fontSize: 12 }}>
                            <AutoAwesomeOutlined sx={{ fontSize: 14 }} />
                            pré-rempli, à vérifier
                          </Stack>
                        )}
                        <IconButton size="small" onClick={() => setLignes((x) => x.filter((y) => y.cle !== l.cle))} aria-label="Retirer" disabled={envoi}>
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </Stack>
                      {l.etat !== "ok" && (
                        <Grid container spacing={1.5}>
                          <Grid size={{ xs: 12, md: 6 }}>
                            <SelectMatiere value={l.matiere} onChange={(v) => maj(l.cle, { matiere: v, enseignant: "" })} />
                          </Grid>
                          <Grid size={{ xs: 6, md: 3 }}>
                            <SelectAnnee value={l.annee} onChange={(v) => maj(l.cle, { annee: v, enseignant: "" })} />
                          </Grid>
                          <Grid size={{ xs: 6, md: 3 }}>
                            <SelectType value={l.type} onChange={(v) => maj(l.cle, { type: v })} />
                          </Grid>
                          <Grid size={{ xs: 12, md: 6 }}>
                            <ChampEnseignant matiereId={l.matiere} annee={l.annee} value={l.enseignant} onChange={(v) => maj(l.cle, { enseignant: v })} />
                          </Grid>
                          <Grid size={{ xs: 12, md: 6 }}>
                            <FileDrop files={l.corrige} onChange={(f) => maj(l.cle, { corrige: f })} label="Corrigé officiel (facultatif)" compact />
                          </Grid>
                        </Grid>
                      )}
                      {l.message && (
                        <Alert severity="error" sx={{ mt: 1 }}>
                          {l.message}
                        </Alert>
                      )}
                      {l.doublons && l.doublons.length > 0 && (
                        <Alert severity="warning" icon={<WarningAmberRounded />} sx={{ mt: 1 }}>
                          Doublon possible : {l.doublons.map((d) => `${d.libelle}${d.meme_fichier ? " (même fichier)" : ""}`).join(", ")}. Vérifiez dans « Épreuves ».
                        </Alert>
                      )}
                    </Box>
                  ))}
                  <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5} mt={2}>
                    <Button startIcon={<AddRounded />} onClick={() => setLignes((l) => [...l, { cle: ++compteur, fichiers: [], corrige: [], matiere: "", annee: "", type: "", enseignant: "" }])}>
                      Ligne vide
                    </Button>
                    <Button variant="contained" onClick={publier} disabled={envoi || !aEnvoyer.length || incompletes.length > 0}>
                      {envoi ? "Publication…" : `Publier ${aEnvoyer.length} épreuve${aEnvoyer.length > 1 ? "s" : ""}`}
                    </Button>
                  </Stack>
                  {incompletes.length > 0 && aEnvoyer.length > 0 && (
                    <Typography variant="caption" color="error" display="block" textAlign="right" mt={0.5}>
                      {incompletes.length} ligne(s) incomplète(s) : matière, année et type sont obligatoires.
                    </Typography>
                  )}
                </>
              )}
            </CardContent>
          </Card>
          <Stack gap={3}>
            <Card>
              <CardContent>
                <Typography variant="h5" mb={1.5}>
                  Bonnes pratiques
                </Typography>
                {["Un PDF par épreuve ; le corrigé dans un fichier séparé.", "Photos : à plat, bien éclairées, toutes les pages déposées ensemble.", "Nommer les fichiers « CC_INF211_2024.pdf » pré-remplit le classement.", "Ne publiez que les sujets autorisés par la faculté."].map((t) => (
                  <Stack key={t} direction="row" gap={1} mb={1}>
                    <CheckCircleRounded sx={{ color: "#5bb42b", fontSize: 18, mt: "2px" }} />
                    <Typography variant="body2">{t}</Typography>
                  </Stack>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="h6" mb={1}>
                  Publication directe
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {moi?.role === "delegue"
                    ? "En tant que délégué, vos dépôts sont publiés sans validation, pour les matières de votre classe."
                    : "Les dépôts des administrateurs sont publiés sans validation."}{" "}
                  Ils restent modifiables, et les étudiants peuvent les signaler. Le même enseignant est repris pour le CC et la SN d'une année.
                </Typography>
              </CardContent>
            </Card>
          </Stack>
        </Box>
      </>
    </BesoinFaculte>
  );
}
