import AddRounded from "@mui/icons-material/AddRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import KeyRounded from "@mui/icons-material/KeyRounded";
import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import {
  Button,
  Card,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { BesoinFaculte } from "../../components/AdminLayout";
import { useToast } from "../../components/PublicLayout";
import { dateCourte, PageTitle, Vide } from "../../components/ui";
import { useAction, useComptes, useReferentielAdmin, useTitre } from "../../hooks";
import type { Compte } from "../../types";
import { CodeDialog, Confirmer, FormDialog } from "./common";

interface Saisie {
  id?: number;
  nom: string;
  matricule: string;
  telephone: string;
  filiere_id: number | "";
  niveau_id: number | "";
}

export default function Comptes({ role }: { role: "delegue" | "admin" }) {
  const delegue = role === "delegue";
  useTitre(delegue ? "Délégués" : "Administrateurs");
  const toast = useToast();
  const { moi } = useAuth();
  const comptes = useComptes(role).data ?? [];
  const ref = useReferentielAdmin().data;
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [code, setCode] = useState<{ code: string; nom: string } | null>(null);
  const [suppr, setSuppr] = useState<Compte | null>(null);
  const [regen, setRegen] = useState<Compte | null>(null);

  const creer = useAction((s: Saisie) =>
    api<{ code: string }>("/api/admin/utilisateurs", {
      json: { role, nom: s.nom, matricule: s.matricule, telephone: s.telephone || null, filiere_id: s.filiere_id || null, niveau_id: s.niveau_id || null },
    }),
  );
  const modifier = useAction((v: { id: number; json: Record<string, unknown> }) => api(`/api/admin/utilisateurs/${v.id}`, { method: "PATCH", json: v.json }));
  const regenerer = useAction((id: number) => api<{ code: string }>(`/api/admin/utilisateurs/${id}/code`, { method: "POST" }));
  const supprimer = useAction((id: number) => api(`/api/admin/utilisateurs/${id}`, { method: "DELETE" }));

  const valide = saisie && saisie.nom.trim().length >= 2 && (saisie.id || saisie.matricule.trim().length >= 2) && (!delegue || (saisie.filiere_id && saisie.niveau_id));

  const enregistrer = async () => {
    const s = saisie!;
    if (s.id) {
      await modifier.mutateAsync({ id: s.id, json: { nom: s.nom, telephone: s.telephone || null, filiere_id: s.filiere_id || null, niveau_id: s.niveau_id || null } });
      toast("Compte mis à jour");
    } else {
      const r = await creer.mutateAsync(s);
      setCode({ code: r.code, nom: s.nom });
    }
  };

  return (
    <BesoinFaculte>
      <>
        <PageTitle
          avant="Comptes"
          titre={delegue ? "Délégués de classe" : "Administrateurs de la faculté"}
          actions={
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setSaisie({ nom: "", matricule: "", telephone: "", filiere_id: "", niveau_id: "" })}>
              {delegue ? "Nouveau délégué" : "Nouvel administrateur"}
            </Button>
          }
        />
        <Typography color="text.secondary" mb={2}>
          Connexion par <b>matricule + code</b>. Le code est généré à la création et affiché une seule fois.
          {delegue && " Un délégué publie et valide uniquement pour sa classe (filière + niveau)."}
        </Typography>
        <Card>
          {comptes.length === 0 ? (
            <Vide icon={<PeopleOutlineRounded />} titre={delegue ? "Aucun délégué" : "Aucun administrateur"} />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Nom</TableCell>
                    <TableCell>Matricule</TableCell>
                    {delegue && <TableCell>Classe</TableCell>}
                    <TableCell>Téléphone</TableCell>
                    <TableCell>Dépôts</TableCell>
                    <TableCell>Dernier accès</TableCell>
                    <TableCell>Actif</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {comptes.map((c) => {
                    const soi = c.id === moi?.id;
                    return (
                      <TableRow key={c.id} hover sx={{ opacity: c.actif ? 1 : 0.55 }}>
                        <TableCell sx={{ fontWeight: 600 }}>{c.nom}</TableCell>
                        <TableCell sx={{ fontFamily: "monospace" }}>{c.matricule}</TableCell>
                        {delegue && (
                          <TableCell>
                            {c.niveau?.code} · {c.filiere?.nom}
                          </TableCell>
                        )}
                        <TableCell>{c.telephone || "—"}</TableCell>
                        <TableCell>{c.depots}</TableCell>
                        <TableCell>{c.dernier_acces ? dateCourte(c.dernier_acces) : "jamais"}</TableCell>
                        <TableCell>
                          <Switch size="small" checked={c.actif} disabled={soi} onChange={(e) => modifier.mutateAsync({ id: c.id, json: { actif: e.target.checked } }).then(() => toast(e.target.checked ? "Compte activé" : "Compte désactivé"))} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <Tooltip title="Générer un nouveau code">
                            <IconButton size="small" onClick={() => setRegen(c)}>
                              <KeyRounded fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Modifier">
                            <IconButton size="small" onClick={() => setSaisie({ id: c.id, nom: c.nom, matricule: c.matricule, telephone: c.telephone ?? "", filiere_id: c.filiere?.id ?? "", niveau_id: c.niveau?.id ?? "" })}>
                              <EditOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {!soi && (
                            <Tooltip title="Supprimer">
                              <IconButton size="small" onClick={() => setSuppr(c)}>
                                <DeleteOutlineRounded fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>

        {saisie && (
          <FormDialog titre={saisie.id ? `Modifier ${saisie.nom}` : delegue ? "Nouveau délégué" : "Nouvel administrateur"} ouvert onClose={() => setSaisie(null)} desactive={!valide} onValider={enregistrer} valider={saisie.id ? "Enregistrer" : "Créer et générer le code"}>
            <TextField size="small" label="Nom complet *" value={saisie.nom} onChange={(e) => setSaisie({ ...saisie, nom: e.target.value })} />
            <TextField size="small" label="Matricule *" value={saisie.matricule} disabled={!!saisie.id} onChange={(e) => setSaisie({ ...saisie, matricule: e.target.value })} helperText={saisie.id ? "Le matricule ne se modifie pas." : undefined} />
            <TextField size="small" label="Téléphone" value={saisie.telephone} onChange={(e) => setSaisie({ ...saisie, telephone: e.target.value })} />
            {delegue && (
              <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                <TextField select fullWidth size="small" label="Filière *" value={saisie.filiere_id} onChange={(e) => setSaisie({ ...saisie, filiere_id: Number(e.target.value) })}>
                  {ref?.filieres.map((f) => (
                    <MenuItem key={f.id} value={f.id}>
                      {f.nom}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField select size="small" label="Niveau *" value={saisie.niveau_id} onChange={(e) => setSaisie({ ...saisie, niveau_id: Number(e.target.value) })} sx={{ minWidth: 140 }}>
                  {ref?.niveaux.map((n) => (
                    <MenuItem key={n.id} value={n.id}>
                      {n.code}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
            )}
          </FormDialog>
        )}
        <CodeDialog code={code?.code ?? null} nom={code?.nom ?? ""} onClose={() => setCode(null)} />
        <Confirmer
          ouvert={!!regen}
          titre="Générer un nouveau code ?"
          texte={`L'ancien code de ${regen?.nom ?? ""} cessera de fonctionner.`}
          action="Générer"
          onClose={() => setRegen(null)}
          onConfirmer={async () => {
            const r = await regenerer.mutateAsync(regen!.id);
            setCode({ code: r.code, nom: regen!.nom });
          }}
        />
        <Confirmer
          ouvert={!!suppr}
          titre="Supprimer ce compte ?"
          texte={`${suppr?.nom ?? ""} ne pourra plus se connecter. Ses dépôts restent publiés. Préférez la désactivation pour une suspension temporaire.`}
          action="Supprimer"
          danger
          onClose={() => setSuppr(null)}
          onConfirmer={() => supprimer.mutateAsync(suppr!.id).then(() => toast("Compte supprimé"))}
        />
      </>
    </BesoinFaculte>
  );
}
