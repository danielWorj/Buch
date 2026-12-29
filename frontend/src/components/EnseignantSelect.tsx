import LockOutlined from "@mui/icons-material/LockOutlined";
import { Box, Button, ListSubheader, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { C } from "../theme";
import type { Enseignant } from "../types";

interface Props {
  enseignants: Enseignant[];
  departementId: number | null;
  value: number | "";
  onChange: (id: number | "") => void;
  /** Enseignant de l'autre épreuve (CC/SN) de la même matière et de la même année. */
  parDefaut: number | null | undefined;
  label?: string;
  vide?: string;
}

/**
 * Choix de l'enseignant :
 * - par défaut, celui qui a fait l'autre épreuve de l'année (verrouillé, bouton « Changer d'enseignant ») ;
 * - sinon, les enseignants du département de la matière, avec « Autre… » pour les autres départements.
 */
export function EnseignantSelect({ enseignants, departementId, value, onChange, parDefaut, label = "Enseignant", vide = "Non précisé" }: Props) {
  const [deverrouille, setDeverrouille] = useState(false);
  const [autres, setAutres] = useState(false);
  const actifs = enseignants.filter((e) => e.actif !== false);
  const duDep = useMemo(() => actifs.filter((e) => departementId && e.departement_ids.includes(departementId)), [actifs, departementId]);
  const horsDep = useMemo(() => actifs.filter((e) => !departementId || !e.departement_ids.includes(departementId)), [actifs, departementId]);
  const verrou = !!parDefaut && !deverrouille;

  useEffect(() => {
    if (verrou && value !== parDefaut) onChange(parDefaut!);
  }, [verrou, parDefaut, value, onChange]);
  useEffect(() => {
    // La valeur choisie vient d'un autre département : on ouvre la liste complète
    if (value && !duDep.some((e) => e.id === value)) setAutres(true);
  }, [value, duDep]);

  if (verrou) {
    const nom = enseignants.find((e) => e.id === parDefaut)?.nom ?? "—";
    return (
      <Box>
        <TextField
          label={label}
          value={nom}
          fullWidth
          size="small"
          disabled
          InputProps={{ startAdornment: <LockOutlined sx={{ fontSize: 18, mr: 1, color: C.muted }} /> }}
          helperText="Même enseignant que l'autre épreuve de cette année."
        />
        <Button size="small" onClick={() => setDeverrouille(true)} sx={{ mt: 0.5 }}>
          Changer d'enseignant
        </Button>
      </Box>
    );
  }

  return (
    <Stack gap={0.5}>
      <TextField
        select
        label={label}
        value={value}
        size="small"
        fullWidth
        onChange={(e) => {
          if (e.target.value === "__autre") return setAutres(true);
          onChange(e.target.value === "" ? "" : Number(e.target.value));
        }}
        SelectProps={{ MenuProps: { PaperProps: { sx: { maxHeight: 360 } } } }}
      >
        <MenuItem value="">
          <em>{vide}</em>
        </MenuItem>
        {departementId && <ListSubheader>Du département</ListSubheader>}
        {duDep.map((e) => (
          <MenuItem key={e.id} value={e.id}>
            {e.nom}
          </MenuItem>
        ))}
        {!autres && horsDep.length > 0 && (
          <MenuItem value="__autre" sx={{ color: C.primary, fontWeight: 500 }}>
            Autre (autre département)…
          </MenuItem>
        )}
        {autres && <ListSubheader>Autres départements</ListSubheader>}
        {autres &&
          horsDep.map((e) => (
            <MenuItem key={e.id} value={e.id}>
              {e.nom}
            </MenuItem>
          ))}
      </TextField>
      {parDefaut && deverrouille && (
        <Typography variant="caption" color="text.secondary">
          Exception : un autre enseignant que celui de l'autre épreuve de l'année.
        </Typography>
      )}
    </Stack>
  );
}
