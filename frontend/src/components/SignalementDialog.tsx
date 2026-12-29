import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import type { Corrige } from "../types";

const MOTIFS = ["Mauvais classement (matière, année, type)", "Document illisible ou incomplet", "Erreur dans le corrigé", "Doublon", "Publication non autorisée"];

export function SignalementDialog({ ouvert, onClose, epreuveId, corriges, onEnvoye }: { ouvert: boolean; onClose: () => void; epreuveId: number; corriges: Corrige[]; onEnvoye: (m: string) => void }) {
  const [motif, setMotif] = useState(MOTIFS[0]);
  const [corrige, setCorrige] = useState<number | "">("");
  const [details, setDetails] = useState("");
  const envoi = useMutation({
    mutationFn: () => api("/api/public/signalements", { json: { epreuve_id: epreuveId, corrige_id: corrige || null, motif, details: details || null } }),
    onSuccess: () => {
      onEnvoye("Merci ! Le signalement a été transmis.");
      setDetails("");
      onClose();
    },
  });
  return (
    <Dialog open={ouvert} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Signaler un problème</DialogTitle>
      <DialogContent>
        <Stack gap={2} mt={1}>
          <TextField select label="Motif" value={motif} onChange={(e) => setMotif(e.target.value)} size="small">
            {MOTIFS.map((m) => (
              <MenuItem key={m} value={m}>
                {m}
              </MenuItem>
            ))}
          </TextField>
          {corriges.length > 0 && (
            <TextField select label="Concerne" value={corrige} onChange={(e) => setCorrige(e.target.value === "" ? "" : Number(e.target.value))} size="small">
              <MenuItem value="">Le sujet</MenuItem>
              {corriges.map((c, i) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.officiel ? "Le corrigé officiel" : `Le corrigé n° ${i + 1} (${c.contributeur})`}
                </MenuItem>
              ))}
            </TextField>
          )}
          <TextField label="Précisions (facultatif)" value={details} onChange={(e) => setDetails(e.target.value)} multiline minRows={3} placeholder="Ex. c'est le sujet de 2023, pas de 2024" />
          {envoi.error && <Alert severity="error">{(envoi.error as Error).message}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit">
          Annuler
        </Button>
        <Button variant="contained" onClick={() => envoi.mutate()} disabled={envoi.isPending}>
          Envoyer le signalement
        </Button>
      </DialogActions>
    </Dialog>
  );
}
