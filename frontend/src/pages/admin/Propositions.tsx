import CheckRounded from "@mui/icons-material/CheckRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import CelebrationOutlined from "@mui/icons-material/CelebrationOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import { Alert, Badge, Box, Button, Card, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { api, fichierPriveUrl, libelleEpreuve } from "../../api";
import { useAuth } from "../../auth";
import { BesoinFaculte } from "../../components/AdminLayout";
import { useToast } from "../../components/PublicLayout";
import { dateCourte, Etiquette, PageTitle, TypeBadge, Vide } from "../../components/ui";
import { useAction, useAdmin, useTitre } from "../../hooks";
import { C } from "../../theme";
import type { Corrige, Epreuve } from "../../types";
import { EditionEpreuve, FormDialog } from "./common";

const MOTIFS = ["Illisible ou incomplet", "Doublon", "Mauvais classement", "Corrigé erroné", "Publication non autorisée"];

function Carte({ titre, sous, contributeur, matricule, date, fichierId, children, actions }: { titre: React.ReactNode; sous: string; contributeur: string; matricule?: string | null; date?: string; fichierId: string; children?: React.ReactNode; actions: React.ReactNode }) {
  return (
    <Box sx={{ px: 3, py: 2, borderTop: `1px solid ${C.borderLight}` }}>
      <Stack direction={{ xs: "column", md: "row" }} gap={2} alignItems={{ md: "center" }}>
        <Box flex={1} minWidth={0}>
          <Typography sx={{ fontWeight: 600, color: C.heading }}>{titre}</Typography>
          <Typography variant="body2" color="text.secondary">
            {sous}
          </Typography>
          <Typography variant="caption">
            Envoyé par {contributeur}
            {matricule ? ` · matricule ${matricule}` : ""} · {dateCourte(date)}
          </Typography>
          {children}
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button size="small" startIcon={<OpenInNewRounded />} href={fichierPriveUrl(fichierId)} target="_blank">
            Voir
          </Button>
          {actions}
        </Stack>
      </Stack>
    </Box>
  );
}

export default function Propositions() {
  useTitre("Propositions à valider");
  const { moi } = useAuth();
  const toast = useToast();
  const [onglet, setOnglet] = useState(0);
  const data = useAdmin<{ epreuves: Epreuve[]; corriges: Corrige[] }>("/api/admin/propositions").data;
  const [edition, setEdition] = useState<Epreuve | null>(null);
  const [refus, setRefus] = useState<{ type: "epreuves" | "corriges"; id: number; libelle: string } | null>(null);
  const [motif, setMotif] = useState(MOTIFS[0]);
  const valider = useAction((v: { type: string; id: number }) => api(`/api/admin/propositions/${v.type}/${v.id}/valider`, { method: "POST" }));
  const refuser = useAction((v: { type: string; id: number; motif: string }) => api(`/api/admin/propositions/${v.type}/${v.id}/refuser`, { json: { motif: v.motif } }));
  const eps = data?.epreuves ?? [];
  const corrs = data?.corriges ?? [];

  const boutons = (type: "epreuves" | "corriges", id: number, libelle: string) => (
    <>
      <Button size="small" variant="contained" color="success" startIcon={<CheckRounded />} onClick={() => valider.mutateAsync({ type, id }).then(() => toast("Publié dans l'annuaire"))}>
        Publier
      </Button>
      <Button size="small" color="error" startIcon={<CloseRounded />} onClick={() => setRefus({ type, id, libelle })}>
        Refuser
      </Button>
    </>
  );

  return (
    <BesoinFaculte>
      <>
        <PageTitle avant={moi?.role === "delegue" ? "Ma classe" : "Contenus"} titre="Propositions à valider" />
        <Card>
          <Tabs value={onglet} onChange={(_, v) => setOnglet(v)} sx={{ px: 2, borderBottom: `1px solid ${C.borderLight}` }}>
            <Tab label={<Badge badgeContent={eps.length} color="error" sx={{ pr: 1.5 }}>Épreuves</Badge>} />
            <Tab label={<Badge badgeContent={corrs.length} color="error" sx={{ pr: 1.5 }}>Corrigés</Badge>} />
          </Tabs>
          <Typography variant="body2" color="text.secondary" sx={{ px: 3, py: 1.5 }}>
            {moi?.role === "delegue" ? "Propositions des étudiants de votre classe." : "Toutes les classes de la faculté. Un délégué ou un administrateur peut valider."} Vérifiez le classement et la lisibilité, puis publiez.
          </Typography>
          {onglet === 0 &&
            (eps.length === 0 ? (
              <Vide icon={<CelebrationOutlined />} titre="Tout est à jour" texte="Aucune épreuve en attente." />
            ) : (
              eps.map((e) => (
                <Carte
                  key={e.id}
                  titre={
                    <Stack direction="row" gap={1} alignItems="center" component="span">
                      <TypeBadge type={e.type} /> {e.matiere.code} — {e.matiere.intitule} · {e.annee}
                    </Stack>
                  }
                  sous={`${e.niveau.code} · ${e.filiere.nom} · ${e.enseignant?.nom ?? "enseignant non précisé"}`}
                  contributeur={e.anonyme ? `${e.contributeur_nom ?? "Étudiant"} (anonyme en public)` : (e.contributeur_nom ?? "Étudiant")}
                  matricule={e.contributeur_matricule}
                  date={e.cree_le}
                  fichierId={e.fichier.id}
                  actions={
                    <>
                      <Button size="small" startIcon={<EditOutlined />} onClick={() => setEdition(e)}>
                        Corriger le classement
                      </Button>
                      {boutons("epreuves", e.id, libelleEpreuve(e))}
                    </>
                  }
                >
                  {e.doublons && e.doublons.length > 0 && (
                    <Alert severity="warning" sx={{ mt: 1, py: 0 }}>
                      Doublon possible : {e.doublons.map((d) => `${d.libelle}${d.meme_fichier ? " (même fichier)" : ""}`).join(", ")}
                    </Alert>
                  )}
                </Carte>
              ))
            ))}
          {onglet === 1 &&
            (corrs.length === 0 ? (
              <Vide icon={<CelebrationOutlined />} titre="Tout est à jour" texte="Aucun corrigé en attente." />
            ) : (
              corrs.map((c) => (
                <Carte
                  key={c.id}
                  titre={
                    <Stack direction="row" gap={1} alignItems="center" component="span">
                      <Etiquette color="#02a4c7">Corrigé</Etiquette> {c.epreuve ? libelleEpreuve(c.epreuve) : ""}
                    </Stack>
                  }
                  sous={c.epreuve?.matiere.intitule ?? ""}
                  contributeur={c.contributeur_nom ?? "Étudiant"}
                  matricule={c.contributeur_matricule}
                  date={c.cree_le}
                  fichierId={c.fichier.id}
                  actions={
                    <>
                      {c.epreuve && (
                        <Button size="small" href={fichierPriveUrl(c.epreuve.fichier.id)} target="_blank">
                          Voir le sujet
                        </Button>
                      )}
                      {boutons("corriges", c.id, c.epreuve ? libelleEpreuve(c.epreuve) : "")}
                    </>
                  }
                />
              ))
            ))}
        </Card>
        {edition && <EditionEpreuve key={edition.id} e={edition} onClose={() => setEdition(null)} />}
        <FormDialog
          titre={`Refuser — ${refus?.libelle ?? ""}`}
          ouvert={!!refus}
          onClose={() => setRefus(null)}
          valider="Refuser"
          onValider={() => refuser.mutateAsync({ type: refus!.type, id: refus!.id, motif }).then(() => toast("Proposition refusée"))}
        >
          <TextField select label="Motif" value={motif} onChange={(e) => setMotif(e.target.value)} size="small">
            {MOTIFS.map((m) => (
              <MenuItem key={m} value={m}>
                {m}
              </MenuItem>
            ))}
          </TextField>
        </FormDialog>
      </>
    </BesoinFaculte>
  );
}
