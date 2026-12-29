import AddRounded from "@mui/icons-material/AddRounded";
import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import DoneAllRounded from "@mui/icons-material/DoneAllRounded";
import EditNoteRounded from "@mui/icons-material/EditNoteRounded";
import FlagOutlined from "@mui/icons-material/FlagOutlined";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import PictureAsPdfRounded from "@mui/icons-material/PictureAsPdfRounded";
import VerifiedRounded from "@mui/icons-material/VerifiedRounded";
import HowToRegOutlined from "@mui/icons-material/HowToRegOutlined";
import { Box, Button, Card, CardContent, Fab, IconButton, Skeleton, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { api, fichierUrl } from "../../api";
import { ExamRow } from "../../components/ExamRow";
import { PropositionDialog } from "../../components/PropositionDialog";
import { useToast } from "../../components/PublicLayout";
import { SignalementDialog } from "../../components/SignalementDialog";
import { CorrigeBadge, Etiquette, TypeBadge, Vide } from "../../components/ui";
import { useEpreuvePublique, useTitre } from "../../hooks";
import { C, tint } from "../../theme";
import type { Corrige } from "../../types";

function LigneCorrige({ c }: { c: Corrige }) {
  return (
    <Stack direction="row" gap={1.5} alignItems="center" sx={{ p: 1.5, border: `1px solid ${C.borderLight}`, borderRadius: 1.5, mb: 1.25 }}>
      <Box sx={{ ...tint(c.officiel ? "#5bb42b" : "#02a4c7"), width: 38, height: 38, borderRadius: 1, display: "grid", placeItems: "center", flexShrink: 0 }}>
        {c.officiel ? <VerifiedRounded fontSize="small" /> : <HowToRegOutlined fontSize="small" />}
      </Box>
      <Box flex={1} minWidth={0}>
        <Typography sx={{ fontWeight: 600, color: C.heading, fontSize: 14 }}>{c.officiel ? "Corrigé de l'enseignant" : "Corrigé proposé par un étudiant"}</Typography>
        <Typography variant="caption">
          {c.officiel ? "Officiel" : `${c.contributeur} · vérifié`}
          {c.fichier.pages ? ` · ${c.fichier.pages} page${c.fichier.pages > 1 ? "s" : ""}` : ""}
        </Typography>
      </Box>
      <IconButton size="small" component="a" href={fichierUrl(c.fichier.id)} target="_blank" rel="noopener" aria-label="Ouvrir">
        <OpenInNewRounded fontSize="small" />
      </IconButton>
      <IconButton size="small" color="primary" component="a" href={fichierUrl(c.fichier.id, true)} aria-label="Télécharger le corrigé" sx={tint(C.primary)}>
        <DownloadRounded fontSize="small" />
      </IconButton>
    </Stack>
  );
}

const Info = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "130px 1fr" }, gap: { xs: 0, sm: 2 }, py: 0.75 }}>
    <Typography variant="body2" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="body2" sx={{ color: C.heading, fontWeight: 500 }}>
      {children}
    </Typography>
  </Box>
);

export default function EpreuvePage() {
  const id = Number(useParams().id);
  const toast = useToast();
  const mobile = useMediaQuery(useTheme().breakpoints.down("md"));
  const { data: e, isLoading, isError } = useEpreuvePublique(id);
  const [proposer, setProposer] = useState(false);
  const [signaler, setSignaler] = useState(false);
  useTitre(e ? `${e.matiere.code} ${e.type} ${e.annee} — ${e.matiere.intitule}` : "Épreuve");

  useEffect(() => {
    if (id) api(`/api/public/epreuves/${id}/vue`, { method: "POST" }).catch(() => undefined);
  }, [id]);

  if (isLoading) return <Skeleton variant="rounded" height={480} sx={{ mt: 4 }} />;
  if (isError || !e)
    return (
      <Card sx={{ mt: 4 }}>
        <Vide icon={<PictureAsPdfRounded />} titre="Épreuve introuvable" texte="Elle a peut-être été retirée, ou n'est pas disponible hors ligne." action={<Button component={RouterLink} to="/">Retour à l'annuaire</Button>} />
      </Card>
    );

  const premierCorrige = e.corriges[0];
  return (
    <Box sx={{ pb: { xs: 13, md: 4 } }}>
      <Button component={RouterLink} to="/" startIcon={<ChevronLeftRounded />} size="small" sx={{ mt: { xs: 2, md: 3 }, mb: 1, px: 0.5 }}>
        Retour à l'annuaire
      </Button>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={1.5} mb={1.5}>
        <Box>
          <Typography component="h1" variant="h4" sx={{ fontSize: { xs: 19, md: 24 } }}>
            {e.matiere.code} — {e.matiere.intitule}
          </Typography>
          <Typography color="text.secondary">
            {e.type === "CC" ? "Contrôle continu" : "Session normale"} {e.annee}
          </Typography>
        </Box>
        <Stack direction="row" gap={1} sx={{ display: { xs: "none", md: "flex" } }}>
          <Button color="inherit" startIcon={<FlagOutlined />} onClick={() => setSignaler(true)}>
            Signaler
          </Button>
          <Button variant="contained" startIcon={<DownloadRounded />} href={fichierUrl(e.fichier.id, true)}>
            Télécharger le sujet
          </Button>
        </Stack>
      </Stack>
      <Stack direction="row" gap={0.75} flexWrap="wrap" mb={2.5}>
        <TypeBadge type={e.type} />
        <Etiquette color={C.secondary}>{e.annee}</Etiquette>
        <Etiquette color={C.secondary}>
          {e.niveau.code}
          {e.matiere.semestre ? ` · ${e.matiere.semestre}` : ""}
        </Etiquette>
        <CorrigeBadge corrige={e.corrige} />
      </Stack>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,2fr) minmax(0,1fr)" }, gap: 3 }}>
        <Card>
          {mobile ? (
            // Les navigateurs mobiles n'affichent pas les PDF intégrés : on propose de l'ouvrir
            <CardContent sx={{ textAlign: "center", py: 5 }}>
              <Box sx={{ ...tint(C.primary), width: 72, height: 84, borderRadius: 2, display: "grid", placeItems: "center", mx: "auto", mb: 2 }}>
                <PictureAsPdfRounded sx={{ fontSize: 40 }} />
              </Box>
              <Typography variant="h6">Sujet en PDF</Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                {e.fichier.pages ? `${e.fichier.pages} page${e.fichier.pages > 1 ? "s" : ""} · ` : ""}disponible hors ligne une fois ouvert
              </Typography>
              <Button variant="outlined" startIcon={<OpenInNewRounded />} href={fichierUrl(e.fichier.id)} target="_blank" rel="noopener">
                Ouvrir le sujet
              </Button>
            </CardContent>
          ) : (
            <Box component="iframe" title={`Sujet ${e.matiere.code}`} src={`${fichierUrl(e.fichier.id)}#view=FitH`} sx={{ width: "100%", height: 720, border: 0, display: "block", borderRadius: 2 }} />
          )}
        </Card>

        <Stack gap={3} alignSelf="start">
          <Card>
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                <Typography variant="h5">Corrigés</Typography>
                <CorrigeBadge corrige={e.corrige} />
              </Stack>
              {e.corriges.length === 0 ? (
                <Vide
                  icon={<EditNoteRounded />}
                  titre="Pas encore de corrigé"
                  texte="Vous l'avez ? Partagez-le."
                  action={
                    <Button size="small" variant="outlined" startIcon={<AddRounded />} onClick={() => setProposer(true)}>
                      Proposer un corrigé
                    </Button>
                  }
                />
              ) : (
                <>
                  {e.corriges.map((c) => (
                    <LigneCorrige key={c.id} c={c} />
                  ))}
                  <Button size="small" startIcon={<AddRounded />} onClick={() => setProposer(true)}>
                    Proposer un autre corrigé
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Typography variant="h5" mb={1}>
                Informations
              </Typography>
              <Info label="Matière">{e.matiere.intitule}</Info>
              <Info label="Département">{e.departement.nom}</Info>
              <Info label="Filière">{e.filiere.nom}</Info>
              <Info label="Niveau">
                {e.niveau.code}
                {e.matiere.semestre ? ` · ${e.matiere.semestre}` : ""}
              </Info>
              <Info label="Année">{e.annee}</Info>
              <Info label="Enseignant">
                {e.enseignant ? (
                  <>
                    {e.enseignant.nom} ·{" "}
                    <RouterLink to={`/?faculte=${e.faculte_id}&enseignant_id=${e.enseignant.id}`} style={{ color: C.primary, fontWeight: 400 }}>
                      ses épreuves
                    </RouterLink>
                  </>
                ) : (
                  "Non précisé"
                )}
              </Info>
              <Info label="Publié par">{e.contributeur}</Info>
            </CardContent>
          </Card>
          {e.similaires && e.similaires.length > 0 && (
            <Card sx={{ containerType: "inline-size" }}>
              <CardContent sx={{ pb: 0 }}>
                <Typography variant="h5">Même matière, autres années</Typography>
              </CardContent>
              <Box mt={1.5}>
                {e.similaires.map((s) => (
                  <ExamRow key={s.id} e={s} />
                ))}
              </Box>
            </Card>
          )}
        </Stack>
      </Box>

      {/* Mobile : actions fixées en bas */}
      <Stack direction="row" gap={1.25} sx={{ display: { xs: "flex", md: "none" }, position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, bgcolor: "#fff", p: 1.5, boxShadow: "0 -2px 12px rgba(67,89,113,.15)" }}>
        <IconButton onClick={() => setSignaler(true)} aria-label="Signaler" sx={{ border: `1px solid ${C.border}` }}>
          <FlagOutlined />
        </IconButton>
        {premierCorrige && (
          <Button variant="outlined" startIcon={<DoneAllRounded />} href={fichierUrl(premierCorrige.fichier.id, true)}>
            Corrigé
          </Button>
        )}
        <Button variant="contained" startIcon={<DownloadRounded />} href={fichierUrl(e.fichier.id, true)} sx={{ flex: 1 }}>
          Télécharger le sujet
        </Button>
      </Stack>

      <Fab
        aria-label="Proposer un corrigé"
        onClick={() => setProposer(true)}
        sx={{ position: "fixed", right: { xs: 16, md: 24 }, bottom: { xs: 86, md: 24 }, width: 58, height: 58, bgcolor: C.blue, color: "#fff", boxShadow: "0 6px 18px rgba(47,128,237,.45)", "&:hover": { bgcolor: "#256fd1" } }}
      >
        <AddRounded sx={{ fontSize: 32 }} />
      </Fab>
      <PropositionDialog ouvert={proposer} onClose={() => setProposer(false)} faculteId={e.faculte_id} epreuve={e} onEnvoye={toast} />
      <SignalementDialog ouvert={signaler} onClose={() => setSignaler(false)} epreuveId={e.id} corriges={e.corriges} onEnvoye={toast} />
    </Box>
  );
}
