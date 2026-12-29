import FlagOutlined from "@mui/icons-material/FlagOutlined";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import { Box, Button, Card, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useState } from "react";
import { api, fichierPriveUrl, libelleEpreuve } from "../../api";
import { BesoinFaculte } from "../../components/AdminLayout";
import { useToast } from "../../components/PublicLayout";
import { dateCourte, Etiquette, PageTitle, Vide } from "../../components/ui";
import { useAction, useSignalements, useTitre } from "../../hooks";
import { C } from "../../theme";
import { Confirmer } from "./common";
import type { Signalement } from "../../types";

const STATUTS = ["ouvert", "traite", "ignore"] as const;

export default function Signalements() {
  useTitre("Signalements");
  const toast = useToast();
  const [onglet, setOnglet] = useState(0);
  const liste = useSignalements(STATUTS[onglet]).data ?? [];
  const [retrait, setRetrait] = useState<Signalement | null>(null);
  const ignorer = useAction((id: number) => api(`/api/admin/signalements/${id}/ignorer`, { method: "POST" }));
  const retirer = useAction((id: number) => api(`/api/admin/signalements/${id}/retirer`, { method: "POST" }));

  return (
    <BesoinFaculte>
      <>
        <PageTitle avant="Contenus" titre="Signalements" />
        <Card>
          <Tabs value={onglet} onChange={(_, v) => setOnglet(v)} sx={{ px: 2, borderBottom: `1px solid ${C.borderLight}` }}>
            <Tab label="Ouverts" />
            <Tab label="Traités" />
            <Tab label="Ignorés" />
          </Tabs>
          {liste.length === 0 ? (
            <Vide icon={<FlagOutlined />} titre="Aucun signalement" />
          ) : (
            liste.map((s) => (
              <Box key={s.id} sx={{ px: 3, py: 2, borderTop: `1px solid ${C.borderLight}` }}>
                <Stack direction={{ xs: "column", md: "row" }} gap={2} alignItems={{ md: "center" }}>
                  <Box flex={1} minWidth={0}>
                    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                      <Typography sx={{ fontWeight: 600, color: C.heading }}>
                        {libelleEpreuve(s.epreuve)}
                        {s.corrige_id ? " — corrigé" : ""}
                      </Typography>
                      <Etiquette color={s.motif.includes("autorisée") ? C.error : "#d18d00"}>{s.motif}</Etiquette>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {s.epreuve.matiere.intitule} · {dateCourte(s.cree_le)}
                    </Typography>
                    {s.details && (
                      <Typography variant="body2" sx={{ mt: 0.5, fontStyle: "italic" }}>
                        « {s.details} »
                      </Typography>
                    )}
                  </Box>
                  <Stack direction="row" gap={1}>
                    <Button size="small" startIcon={<OpenInNewRounded />} href={fichierPriveUrl(s.epreuve.fichier.id)} target="_blank">
                      Voir
                    </Button>
                    {s.statut === "ouvert" && (
                      <>
                        <Button size="small" color="inherit" onClick={() => ignorer.mutateAsync(s.id).then(() => toast("Signalement classé sans suite"))}>
                          Ignorer
                        </Button>
                        <Button size="small" color="error" variant="outlined" onClick={() => setRetrait(s)}>
                          Retirer {s.corrige_id ? "le corrigé" : "l'épreuve"}
                        </Button>
                      </>
                    )}
                  </Stack>
                </Stack>
              </Box>
            ))
          )}
        </Card>
        <Confirmer
          ouvert={!!retrait}
          titre="Retirer de l'annuaire ?"
          texte={retrait ? `${retrait.corrige_id ? "Le corrigé" : "L'épreuve"} ${libelleEpreuve(retrait.epreuve)} ne sera plus visible. Vous pourrez la republier depuis « Épreuves ».` : ""}
          action="Retirer"
          onClose={() => setRetrait(null)}
          onConfirmer={() => retirer.mutateAsync(retrait!.id).then(() => toast("Retiré de l'annuaire"))}
        />
      </>
    </BesoinFaculte>
  );
}
