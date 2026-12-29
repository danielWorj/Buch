import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import WhatsApp from "@mui/icons-material/WhatsApp";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { useState } from "react";
import { api } from "../../api";
import { useFacultes } from "../../hooks";
import { C } from "../../theme";
import { afficherNumero } from "./outils";
import { formDataPub, problemePub, PubChamps, pubVide, type PubSaisie } from "./PubChamps";

/** « Réserver l'espace » : un promoteur, sans compte, soumet son flyer et choisit son emplacement. */
export function ReservationDialog({ ouvert, onClose, faculteId }: { ouvert: boolean; onClose: () => void; faculteId: number | null }) {
  const mobile = useMediaQuery(useTheme().breakpoints.down("sm"));
  const facultes = (useFacultes().data ?? []).map((f) => ({ id: f.id, sigle: f.sigle, nom: f.nom }));
  const [s, setS] = useState<PubSaisie>(() => pubVide(faculteId ? [faculteId] : []));
  const [essai, setEssai] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState<string | null>(null);
  const probleme = problemePub(s, true);

  const fermer = () => {
    onClose();
    if (envoye) {
      setS(pubVide(faculteId ? [faculteId] : []));
      setEnvoye(null);
      setEssai(false);
    }
  };

  async function envoyer() {
    setEssai(true);
    setErreur(null);
    if (probleme) return;
    setEnvoi(true);
    try {
      await api("/api/public/pubs/reservations", { form: formDataPub(s) });
      const d = s.promoteur_whatsapp.replace(/\D/g, "");
      setEnvoye(afficherNumero(d.length === 9 ? `237${d}` : d));
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Dialog open={ouvert} onClose={fermer} fullWidth maxWidth="sm" fullScreen={mobile}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <CampaignOutlined sx={{ color: C.primary }} /> Réserver un espace publicitaire
      </DialogTitle>
      {envoye ? (
        <>
          <DialogContent>
            <Stack alignItems="center" textAlign="center" gap={1.5} sx={{ py: 3 }}>
              <Box sx={{ width: 64, height: 64, borderRadius: "50%", bgcolor: "#25d366", color: "#fff", display: "grid", placeItems: "center" }}>
                <WhatsApp sx={{ fontSize: 36 }} />
              </Box>
              <Typography variant="h5">Demande envoyée</Typography>
              <Typography color="text.secondary" maxWidth={380}>
                Votre publicité « {s.titre} » sera examinée par l'administration. Vous recevrez la réponse sur WhatsApp au <b>{envoye}</b>.
              </Typography>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button variant="contained" onClick={fermer}>
              Fermer
            </Button>
          </DialogActions>
        </>
      ) : (
        <>
          <DialogContent dividers>
            <Typography variant="body2" color="text.secondary" mb={2.5}>
              Votre flyer s'affiche dans les carrousels de l'annuaire, consulté chaque jour par les étudiants. Chaque demande est vérifiée avant publication.
            </Typography>
            <PubChamps valeur={s} onChange={setS} facultes={facultes} dispoUrl="/api/public/pubs/disponibilites" />
            {essai && probleme && (
              <Alert severity="warning" sx={{ mt: 2.5 }}>
                {probleme}
              </Alert>
            )}
            {erreur && (
              <Alert severity="error" sx={{ mt: 2.5 }}>
                {erreur}
              </Alert>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button color="inherit" onClick={fermer}>
              Annuler
            </Button>
            <Button variant="contained" onClick={envoyer} disabled={envoi}>
              {envoi ? "Envoi…" : "Envoyer la demande"}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
