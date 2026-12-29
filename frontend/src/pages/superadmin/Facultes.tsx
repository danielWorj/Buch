import AddRounded from "@mui/icons-material/AddRounded";
import ApartmentRounded from "@mui/icons-material/ApartmentRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import {
  Button,
  Card,
  FormControlLabel,
  IconButton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { useToast } from "../../components/PublicLayout";
import { Etiquette, PageTitle, Vide } from "../../components/ui";
import { useAction, useTitre } from "../../hooks";
import { C } from "../../theme";
import { Confirmer, FormDialog } from "../admin/common";

interface FaculteAdmin {
  id: number;
  nom: string;
  sigle: string;
  ville: string | null;
  actif: boolean;
  epreuves: number;
  en_attente: number;
  admins: number;
  delegues: number;
}

type Saisie = { id?: number; nom: string; sigle: string; ville: string; actif: boolean };

export default function Facultes() {
  useTitre("Facultés");
  const toast = useToast();
  const navigate = useNavigate();
  const { moi, choisirFaculte } = useAuth();
  const liste =
    useQuery({ queryKey: ["admin", "super", "facultes"], queryFn: () => api<FaculteAdmin[]>("/api/superadmin/facultes"), enabled: moi?.role === "superadmin", networkMode: "online" }).data ?? [];
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [suppr, setSuppr] = useState<FaculteAdmin | null>(null);

  const enregistrer = useAction((s: Saisie) =>
    api<{ id: number }>(`/api/superadmin/facultes${s.id ? `/${s.id}` : ""}`, { method: s.id ? "PATCH" : "POST", json: { nom: s.nom, sigle: s.sigle, ville: s.ville || null, actif: s.actif } }),
  );
  const supprimer = useAction((id: number) => api(`/api/superadmin/facultes/${id}`, { method: "DELETE" }));

  const administrer = (id: number, page = "") => {
    choisirFaculte(id);
    navigate(`/admin${page}`);
  };

  const valide = saisie && saisie.nom.trim().length >= 2 && /^[A-Za-z0-9]{2,20}$/.test(saisie.sigle);

  if (moi?.role !== "superadmin") return null;
  return (
    <>
      <PageTitle
        avant="Plateforme"
        titre="Facultés et établissements"
        actions={
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setSaisie({ nom: "", sigle: "", ville: "", actif: true })}>
            Nouvelle faculté
          </Button>
        }
      />
      <Card>
        {liste.length === 0 ? (
          <Vide icon={<ApartmentRounded />} titre="Aucune faculté" texte="Créez la première faculté, puis ses administrateurs." />
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Faculté</TableCell>
                  <TableCell>Sigle</TableCell>
                  <TableCell>Ville</TableCell>
                  <TableCell align="right">Épreuves</TableCell>
                  <TableCell align="right">En attente</TableCell>
                  <TableCell align="right">Admins</TableCell>
                  <TableCell align="right">Délégués</TableCell>
                  <TableCell>État</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {liste.map((f) => (
                  <TableRow key={f.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{f.nom}</TableCell>
                    <TableCell sx={{ fontFamily: "monospace" }}>{f.sigle}</TableCell>
                    <TableCell>{f.ville || "—"}</TableCell>
                    <TableCell align="right">{f.epreuves}</TableCell>
                    <TableCell align="right">{f.en_attente}</TableCell>
                    <TableCell align="right">{f.admins === 0 ? <Etiquette color={C.error}>0</Etiquette> : f.admins}</TableCell>
                    <TableCell align="right">{f.delegues}</TableCell>
                    <TableCell>{f.actif ? <Etiquette color={C.success}>Active</Etiquette> : <Etiquette color={C.muted}>Inactive</Etiquette>}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Button size="small" onClick={() => administrer(f.id)}>
                        Administrer
                      </Button>
                      <Button size="small" color="inherit" onClick={() => administrer(f.id, "/admins")}>
                        Admins
                      </Button>
                      <Tooltip title="Modifier">
                        <IconButton size="small" onClick={() => setSaisie({ id: f.id, nom: f.nom, sigle: f.sigle, ville: f.ville ?? "", actif: f.actif })}>
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Supprimer">
                        <IconButton size="small" onClick={() => setSuppr(f)}>
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      {saisie && (
        <FormDialog
          titre={saisie.id ? `Modifier ${saisie.sigle}` : "Nouvelle faculté"}
          ouvert
          onClose={() => setSaisie(null)}
          desactive={!valide}
          onValider={() => enregistrer.mutateAsync(saisie).then(() => toast(saisie.id ? "Faculté mise à jour" : "Faculté créée : ajoutez ses administrateurs"))}
        >
          <TextField size="small" label="Nom *" value={saisie.nom} onChange={(e) => setSaisie({ ...saisie, nom: e.target.value })} placeholder="Faculté des sciences" />
          <TextField
            size="small"
            label="Sigle *"
            value={saisie.sigle}
            onChange={(e) => setSaisie({ ...saisie, sigle: e.target.value.toUpperCase() })}
            helperText="Lettres et chiffres. Sert de préfixe aux codes de connexion (ex. FS-XXXX-XXXX)."
          />
          <TextField size="small" label="Ville" value={saisie.ville} onChange={(e) => setSaisie({ ...saisie, ville: e.target.value })} />
          <FormControlLabel control={<Switch checked={saisie.actif} onChange={(e) => setSaisie({ ...saisie, actif: e.target.checked })} />} label="Active (visible dans l'annuaire, connexions autorisées)" />
        </FormDialog>
      )}
      <Confirmer
        ouvert={!!suppr}
        titre="Supprimer cette faculté ?"
        texte={`${suppr?.nom ?? ""} sera supprimée. Impossible si elle contient des épreuves : désactivez-la plutôt.`}
        action="Supprimer"
        danger
        onClose={() => setSuppr(null)}
        onConfirmer={() => supprimer.mutateAsync(suppr!.id).then(() => toast("Faculté supprimée"))}
      />
    </>
  );
}
