import AddRounded from "@mui/icons-material/AddRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import DoneAllRounded from "@mui/icons-material/DoneAllRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import FolderOpenOutlined from "@mui/icons-material/FolderOpenOutlined";
import MoreVertRounded from "@mui/icons-material/MoreVertRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import PublishRounded from "@mui/icons-material/PublishRounded";
import {
  Box,
  Button,
  Card,
  Divider,
  IconButton,
  InputAdornment,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, fichierPriveUrl, libelleEpreuve } from "../../api";
import { BesoinFaculte } from "../../components/AdminLayout";
import { useToast } from "../../components/PublicLayout";
import { CorrigeBadge, dateCourte, Etiquette, PageTitle, StatutBadge, TypeBadge, Vide } from "../../components/ui";
import { useAction, useAdmin, useDebounce, useTitre } from "../../hooks";
import { C } from "../../theme";
import type { Corrige, Epreuve, EpreuveDetail, Page } from "../../types";
import { AjoutCorrige, Confirmer, EditionEpreuve, RemplacerCorrige, SelectMatiere } from "./common";

function Corriges({ id }: { id: number }) {
  const toast = useToast();
  const d = useAdmin<EpreuveDetail>(`/api/admin/epreuves/${id}`).data;
  const patch = useAction((v: { id: number; json: object }) => api(`/api/admin/corriges/${v.id}`, { method: "PATCH", json: v.json }));
  const suppr = useAction((cid: number) => api(`/api/admin/corriges/${cid}`, { method: "DELETE" }));
  const [remplacer, setRemplacer] = useState<Corrige | null>(null);
  if (!d) return null;
  if (!d.corriges.length) return <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 1 }}>Aucun corrigé.</Typography>;
  return (
    <Box sx={{ px: 2, pb: 1 }}>
      {d.corriges.map((c: Corrige) => (
        <Stack key={c.id} direction="row" alignItems="center" gap={1} sx={{ py: 0.75 }} flexWrap="wrap">
          <Etiquette color={c.officiel ? "#5bb42b" : "#02a4c7"}>{c.officiel ? "Officiel" : "Étudiant"}</Etiquette>
          {c.statut && <StatutBadge statut={c.statut} />}
          <Typography variant="body2" sx={{ flex: 1, minWidth: 120 }}>
            {c.contributeur_nom ?? c.contributeur} {c.contributeur_matricule ? `(${c.contributeur_matricule})` : ""}
          </Typography>
          <IconButton size="small" component="a" href={fichierPriveUrl(c.fichier.id)} target="_blank" aria-label="Voir">
            <OpenInNewRounded fontSize="small" />
          </IconButton>
          <Button size="small" onClick={() => setRemplacer(c)}>
            Remplacer
          </Button>
          <Button size="small" onClick={() => patch.mutateAsync({ id: c.id, json: { officiel: !c.officiel } }).then(() => toast("Corrigé mis à jour"))}>
            {c.officiel ? "Marquer étudiant" : "Marquer officiel"}
          </Button>
          {c.statut === "publie" ? (
            <Button size="small" color="inherit" onClick={() => patch.mutateAsync({ id: c.id, json: { statut: "retire" } }).then(() => toast("Corrigé retiré"))}>
              Retirer
            </Button>
          ) : (
            <Button size="small" onClick={() => patch.mutateAsync({ id: c.id, json: { statut: "publie" } }).then(() => toast("Corrigé publié"))}>
              Publier
            </Button>
          )}
          <IconButton size="small" onClick={() => suppr.mutateAsync(c.id).then(() => toast("Corrigé supprimé"))} aria-label="Supprimer">
            <DeleteOutlineRounded fontSize="small" />
          </IconButton>
        </Stack>
      ))}
      {remplacer && <RemplacerCorrige key={remplacer.id} c={remplacer} onClose={() => setRemplacer(null)} />}
    </Box>
  );
}

export default function Epreuves() {
  useTitre("Épreuves");
  const toast = useToast();
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("publie");
  const [matiere, setMatiere] = useState<number | "">("");
  const [page, setPage] = useState(0);
  const [parPage, setParPage] = useState(25);
  const qd = useDebounce(q);
  const liste = useAdmin<Page<Epreuve>>("/api/admin/epreuves", { q: qd || undefined, statut: statut || undefined, matiere_id: matiere || undefined, limit: parPage, offset: page * parPage });
  const [menu, setMenu] = useState<{ el: HTMLElement; e: Epreuve } | null>(null);
  const [edition, setEdition] = useState<Epreuve | null>(null);
  const [corrige, setCorrige] = useState<Epreuve | null>(null);
  const [suppression, setSuppression] = useState<Epreuve | null>(null);
  const [ouvert, setOuvert] = useState<number | null>(null);
  const statutAction = useAction((v: { id: number; statut: string }) => api(`/api/admin/epreuves/${v.id}`, { method: "PATCH", json: { statut: v.statut } }));
  const supprimer = useAction((id: number) => api(`/api/admin/epreuves/${id}`, { method: "DELETE" }));
  const items = liste.data?.items ?? [];

  return (
    <BesoinFaculte>
      <>
        <PageTitle avant="Contenus" titre="Épreuves" actions={<Button variant="contained" startIcon={<AddRounded />} component={Link} to="/admin/depot">Déposer</Button>} />
        <Card>
          <Stack direction={{ xs: "column", md: "row" }} gap={2} sx={{ p: 2.5 }}>
            <TextField size="small" placeholder="Rechercher (matière, code, enseignant…)" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} sx={{ flex: 2 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />
            <Box sx={{ flex: 2 }}>
              <SelectMatiere filtre value={matiere} onChange={(v) => { setMatiere(v); setPage(0); }} />
            </Box>
            <TextField select size="small" label="Statut" value={statut} onChange={(e) => { setStatut(e.target.value); setPage(0); }} sx={{ flex: 1, minWidth: 150 }}>
              <MenuItem value="">Tous</MenuItem>
              <MenuItem value="publie">Publiées</MenuItem>
              <MenuItem value="en_attente">En attente</MenuItem>
              <MenuItem value="retire">Retirées</MenuItem>
              <MenuItem value="refuse">Refusées</MenuItem>
            </TextField>
          </Stack>
          {items.length === 0 && !liste.isLoading ? (
            <Vide icon={<FolderOpenOutlined />} titre="Aucune épreuve" texte="Modifiez les filtres ou déposez des épreuves." />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Épreuve</TableCell>
                    <TableCell>Enseignant</TableCell>
                    <TableCell>Corrigé</TableCell>
                    <TableCell>Statut</TableCell>
                    <TableCell align="right">Vues</TableCell>
                    <TableCell>Ajoutée</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((e) => [
                    <TableRow key={e.id} hover>
                      <TableCell sx={{ py: 1.25 }}>
                        <Stack direction="row" gap={1.25} alignItems="center">
                          <TypeBadge type={e.type} />
                          <Box>
                            <Typography sx={{ fontWeight: 600, color: C.heading, fontSize: 14 }}>
                              {e.matiere.code} · {e.annee}
                            </Typography>
                            <Typography variant="caption">{e.matiere.intitule}</Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>{e.enseignant?.nom ?? "—"}</TableCell>
                      <TableCell>
                        <Button size="small" onClick={() => setOuvert(ouvert === e.id ? null : e.id)} sx={{ p: 0, minWidth: 0 }}>
                          <CorrigeBadge corrige={e.corrige} />
                        </Button>
                      </TableCell>
                      <TableCell>{e.statut && <StatutBadge statut={e.statut} />}</TableCell>
                      <TableCell align="right">{e.vues}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{dateCourte(e.cree_le)}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={(ev) => setMenu({ el: ev.currentTarget, e })} aria-label="Actions">
                          <MoreVertRounded fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>,
                    ouvert === e.id && (
                      <TableRow key={`${e.id}-c`}>
                        <TableCell colSpan={7} sx={{ bgcolor: "#fafafc", p: 0 }}>
                          <Corriges id={e.id} />
                        </TableCell>
                      </TableRow>
                    ),
                  ])}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <TablePagination component="div" count={liste.data?.total ?? 0} page={page} onPageChange={(_, p) => setPage(p)} rowsPerPage={parPage} onRowsPerPageChange={(e) => { setParPage(Number(e.target.value)); setPage(0); }} labelRowsPerPage="Par page" labelDisplayedRows={({ from, to, count }) => `${from}–${to} sur ${count}`} />
        </Card>

        <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
          {menu && [
            <MenuItem key="v" component="a" href={fichierPriveUrl(menu.e.fichier.id)} target="_blank" onClick={() => setMenu(null)}>
              <ListItemIcon><OpenInNewRounded fontSize="small" /></ListItemIcon>Voir le sujet
            </MenuItem>,
            <MenuItem key="e" onClick={() => { setEdition(menu.e); setMenu(null); }}>
              <ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon>Modifier (classement, document)
            </MenuItem>,
            <MenuItem key="c" onClick={() => { setCorrige(menu.e); setMenu(null); }}>
              <ListItemIcon><DoneAllRounded fontSize="small" /></ListItemIcon>Ajouter un corrigé
            </MenuItem>,
            <Divider key="d" />,
            menu.e.statut === "publie" ? (
              <MenuItem key="r" onClick={() => { statutAction.mutateAsync({ id: menu.e.id, statut: "retire" }).then(() => toast("Épreuve retirée de l'annuaire")); setMenu(null); }}>
                <ListItemIcon><VisibilityOffOutlined fontSize="small" /></ListItemIcon>Retirer de l'annuaire
              </MenuItem>
            ) : (
              <MenuItem key="p" onClick={() => { statutAction.mutateAsync({ id: menu.e.id, statut: "publie" }).then(() => toast("Épreuve publiée")); setMenu(null); }}>
                <ListItemIcon><PublishRounded fontSize="small" /></ListItemIcon>Publier
              </MenuItem>
            ),
            <MenuItem key="s" sx={{ color: C.error }} onClick={() => { setSuppression(menu.e); setMenu(null); }}>
              <ListItemIcon><DeleteOutlineRounded fontSize="small" sx={{ color: C.error }} /></ListItemIcon>Supprimer
            </MenuItem>,
          ]}
        </Menu>
        {edition && <EditionEpreuve key={edition.id} e={edition} onClose={() => setEdition(null)} />}
        {corrige && <AjoutCorrige key={corrige.id} e={corrige} onClose={() => setCorrige(null)} />}
        <Confirmer
          ouvert={!!suppression}
          titre="Supprimer l'épreuve ?"
          texte={suppression ? `${libelleEpreuve(suppression)} et ses corrigés seront supprimés définitivement. Pour la masquer seulement, retirez-la de l'annuaire.` : ""}
          action="Supprimer"
          danger
          onClose={() => setSuppression(null)}
          onConfirmer={() => supprimer.mutateAsync(suppression!.id).then(() => toast("Épreuve supprimée"))}
        />
      </>
    </BesoinFaculte>
  );
}
