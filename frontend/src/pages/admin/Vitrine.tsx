import AddRounded from "@mui/icons-material/AddRounded";
import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import CheckRounded from "@mui/icons-material/CheckRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import EditNoteRounded from "@mui/icons-material/EditNoteRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import MoreVertRounded from "@mui/icons-material/MoreVertRounded";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import WhatsApp from "@mui/icons-material/WhatsApp";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  FormControlLabel,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { FileDrop } from "../../components/FileDrop";
import { useToast } from "../../components/PublicLayout";
import { dateCourte, Etiquette, PageTitle, Vide } from "../../components/ui";
import { afficherNumero, emplacement, lienWhatsapp, mediaUrl, messageDecision } from "../../components/vitrine/outils";
import { formDataPub, problemePub, PubChamps, pubDepuis, pubVide, type PubSaisie } from "../../components/vitrine/PubChamps";
import { useAction, useTitre } from "../../hooks";
import { C } from "../../theme";
import type { Annonce, FaculteCourte, Pub } from "../../types";
import { Confirmer, FormDialog } from "./common";

const ETATS: Record<string, [string, string]> = {
  en_ligne: ["En ligne", C.success],
  programmee: ["Programmée", C.info],
  expiree: ["Terminée", C.secondary],
  inactive: ["Inactive", C.secondary],
  en_attente: ["En attente", C.warning],
  suspendu: ["Suspendue", C.warning],
  refuse: ["Refusée", C.error],
};
const Etat = ({ e }: { e: string }) => <Etiquette color={ETATS[e]?.[1] ?? C.secondary}>{ETATS[e]?.[0] ?? e}</Etiquette>;
const periode = (du: string, au: string) => `${dateCourte(du)} → ${dateCourte(au)}`;

function useGestion<T>(path: string, params?: Record<string, unknown>) {
  const { moi } = useAuth();
  return useQuery({ queryKey: ["admin", "vitrine", path, params], queryFn: () => api<T>(path, { params }), enabled: !!moi, networkMode: "online", staleTime: 10_000 });
}

function Vignette({ id, onClick, ratio = "4 / 5", largeur = 56 }: { id: string; onClick?: () => void; ratio?: string; largeur?: number }) {
  return (
    <Box
      component="img"
      src={mediaUrl(id, true)}
      alt=""
      onClick={onClick}
      sx={{ width: largeur, aspectRatio: ratio, objectFit: "cover", objectPosition: "top", borderRadius: 1, boxShadow: "0 1px 4px rgba(67,89,113,.25)", cursor: onClick ? "zoom-in" : undefined, flexShrink: 0, bgcolor: C.borderLight }}
    />
  );
}

function Zoom({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Dialog open={!!id} onClose={onClose} PaperProps={{ sx: { bgcolor: "transparent", boxShadow: "none" } }}>
      {id && <Box component="img" src={mediaUrl(id, true)} alt="" onClick={onClose} sx={{ maxWidth: "min(520px, 92vw)", maxHeight: "88vh", borderRadius: 2, display: "block" }} />}
    </Dialog>
  );
}

const Facultes = ({ f }: { f: FaculteCourte[] }) => (
  <Stack direction="row" gap={0.5} flexWrap="wrap">
    {f.map((x) => (
      <Chip key={x.id} size="small" label={x.sigle} title={x.nom} />
    ))}
  </Stack>
);

const Objectifs = ({ p }: { p: Pub }) => (
  <Stack direction="row" gap={0.75} flexWrap="wrap">
    {p.souscription && <Chip size="small" icon={<EditNoteRounded />} label="Souscriptions" variant="outlined" color="primary" />}
    {p.contact_whatsapp && <Chip size="small" icon={<WhatsApp />} label="WhatsApp" variant="outlined" color="success" />}
  </Stack>
);

// ---------------------------------------------------------------- Notification WhatsApp (semi-automatique)

function Notifier({ cible, onClose }: { cible: { p: Pub; decision: "publie" | "refuse"; motif?: string } | null; onClose: () => void }) {
  const toast = useToast();
  const [texte, setTexte] = useState<string | null>(null);
  const marquer = useAction((id: number) => api(`/api/admin/vitrine/pubs/${id}/notifie`, { method: "POST" }));
  if (!cible) return null;
  const msg = texte ?? messageDecision(cible.p, cible.decision, cible.motif);
  const fermer = () => {
    setTexte(null);
    onClose();
  };
  return (
    <Dialog open onClose={fermer} maxWidth="sm" fullWidth>
      <Box sx={{ p: 3 }}>
        <Stack direction="row" gap={1.25} alignItems="center" mb={1}>
          <Box sx={{ width: 40, height: 40, borderRadius: "50%", bgcolor: "#25d366", color: "#fff", display: "grid", placeItems: "center" }}>
            <WhatsApp />
          </Box>
          <Box>
            <Typography variant="h5">Informer le promoteur</Typography>
            <Typography variant="caption">
              {cible.p.promoteur} · {afficherNumero(cible.p.promoteur_whatsapp)}
            </Typography>
          </Box>
        </Stack>
        <Typography variant="body2" color="text.secondary" mb={2}>
          WhatsApp s'ouvre avec ce message déjà rédigé : il ne reste qu'à l'envoyer.
        </Typography>
        <TextField multiline minRows={4} fullWidth value={msg} onChange={(e) => setTexte(e.target.value)} />
        <Stack direction="row" justifyContent="flex-end" gap={1} mt={2.5}>
          <Button color="inherit" onClick={fermer}>
            Plus tard
          </Button>
          <Button
            variant="contained"
            startIcon={<WhatsApp />}
            component="a"
            href={lienWhatsapp(cible.p.promoteur_whatsapp, msg)}
            target="_blank"
            rel="noopener"
            sx={{ bgcolor: "#25d366", "&:hover": { bgcolor: "#1ebe5a" } }}
            onClick={() => {
              marquer.mutateAsync(cible.p.id).then(() => toast("Notification marquée comme envoyée"));
              fermer();
            }}
          >
            Ouvrir WhatsApp
          </Button>
        </Stack>
      </Box>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Formulaire publicité (admin)

function PubDialog({ pub, facultes, superadmin, onClose }: { pub: Pub | "nouvelle"; facultes: FaculteCourte[]; superadmin: boolean; onClose: () => void }) {
  const toast = useToast();
  const nouvelle = pub === "nouvelle";
  const [s, setS] = useState<PubSaisie>(() => (nouvelle ? pubVide(superadmin ? [] : facultes.map((f) => f.id)) : pubDepuis(pub)));
  const probleme = problemePub(s, nouvelle);
  const action = useAction(() =>
    api(nouvelle ? "/api/admin/vitrine/pubs" : `/api/admin/vitrine/pubs/${pub.id}`, { method: nouvelle ? "POST" : "PATCH", form: formDataPub(s) }),
  );
  return (
    <FormDialog
      large
      ouvert
      titre={nouvelle ? "Nouvelle publicité" : `Modifier « ${pub.titre} »`}
      onClose={onClose}
      desactive={!!probleme}
      valider={nouvelle ? "Publier" : "Enregistrer"}
      onValider={() => action.mutateAsync(undefined).then(() => toast(nouvelle ? "Publicité publiée" : "Publicité mise à jour"))}
    >
      {nouvelle && (
        <Alert severity="info" sx={{ py: 0.25 }}>
          Saisie par l'administration : la publicité est publiée directement, sans validation.
        </Alert>
      )}
      <PubChamps
        valeur={s}
        onChange={setS}
        facultes={facultes}
        facultesFixes={!superadmin}
        dispoUrl="/api/admin/vitrine/disponibilites"
        sautId={nouvelle ? undefined : pub.id}
        flyerActuel={nouvelle ? undefined : pub.flyer}
        passeAutorise
      />
      {probleme && (
        <Typography variant="caption" sx={{ color: C.warning }}>
          {probleme}
        </Typography>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------- Réservations à valider

function Reservations({ onModifier, onNotifier, onZoom }: { onModifier: (p: Pub) => void; onNotifier: (c: { p: Pub; decision: "publie" | "refuse"; motif?: string }) => void; onZoom: (id: string) => void }) {
  const liste = useGestion<Pub[]>("/api/admin/vitrine/pubs", { statut: "en_attente" }).data ?? [];
  const [refus, setRefus] = useState<Pub | null>(null);
  const [motif, setMotif] = useState("");
  const valider = useAction((id: number) => api<Pub>(`/api/admin/vitrine/pubs/${id}/valider`, { method: "POST" }));
  const refuser = useAction((v: { id: number; motif: string }) => api<Pub>(`/api/admin/vitrine/pubs/${v.id}/refuser`, { json: { motif: v.motif } }));
  const [erreur, setErreur] = useState<string | null>(null);

  if (!liste.length) return <Vide icon={<CampaignOutlined />} titre="Aucune réservation en attente" texte="Les demandes des promoteurs (bouton « Réserver l'espace ») arrivent ici." />;
  return (
    <>
      {erreur && (
        <Alert severity="error" onClose={() => setErreur(null)} sx={{ m: 2 }}>
          {erreur}
        </Alert>
      )}
      {liste.map((p) => (
        <Stack key={p.id} direction={{ xs: "column", md: "row" }} gap={2.5} sx={{ p: 3, borderTop: `1px solid ${C.borderLight}` }}>
          <Vignette id={p.flyer} largeur={120} onClick={() => onZoom(p.flyer)} />
          <Box flex={1} minWidth={0}>
            <Typography variant="h6">{p.titre}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {p.promoteur} ·{" "}
              <a href={lienWhatsapp(p.promoteur_whatsapp, "")} target="_blank" rel="noopener" style={{ color: "inherit", fontWeight: 600, textDecoration: "none" }}>
                {afficherNumero(p.promoteur_whatsapp)}
              </a>{" "}
              · reçue le {dateCourte(p.cree_le)}
            </Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 16px", fontSize: 14, alignItems: "center" }}>
              <Typography variant="body2" color="text.secondary">Objectif</Typography>
              <Objectifs p={p} />
              {p.lien && (
                <>
                  <Typography variant="body2" color="text.secondary">Lien</Typography>
                  <a href={p.lien} target="_blank" rel="noopener" style={{ overflowWrap: "anywhere" }}>
                    {p.lien}
                  </a>
                </>
              )}
              <Typography variant="body2" color="text.secondary">Emplacement</Typography>
              <span style={{ color: C.heading }}>{emplacement(p.cote, p.rang)}</span>
              <Typography variant="body2" color="text.secondary">Période</Typography>
              <span style={{ color: C.heading }}>{periode(p.du, p.au)}</span>
              <Typography variant="body2" color="text.secondary">Facultés</Typography>
              <Facultes f={p.facultes} />
            </Box>
            {!!p.conflits?.length && (
              <Alert severity="warning" icon={<WarningAmberRounded />} sx={{ mt: 1.5, py: 0.25 }}>
                Slide déjà occupée sur cette période pour : {p.conflits.join(", ")}. Modifiez l'emplacement ou la période avant de publier.
              </Alert>
            )}
            {!p.modifiable && (
              <Alert severity="info" sx={{ mt: 1.5, py: 0.25 }}>
                Cette demande cible aussi d'autres facultés : sa validation revient au super administrateur.
              </Alert>
            )}
          </Box>
          {p.modifiable && (
            <Stack gap={1} sx={{ minWidth: 170 }}>
              <Button
                variant="contained"
                color="success"
                startIcon={<CheckRounded />}
                disabled={!!p.conflits?.length}
                onClick={() =>
                  valider
                    .mutateAsync(p.id)
                    .then((r) => onNotifier({ p: r, decision: "publie" }))
                    .catch((e) => setErreur((e as Error).message))
                }
              >
                Publier
              </Button>
              <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => onModifier(p)}>
                Modifier
              </Button>
              <Button color="error" startIcon={<CloseRounded />} onClick={() => setRefus(p)}>
                Refuser
              </Button>
            </Stack>
          )}
        </Stack>
      ))}
      <FormDialog
        titre={`Refuser « ${refus?.titre ?? ""} »`}
        ouvert={!!refus}
        onClose={() => {
          setRefus(null);
          setMotif("");
        }}
        valider="Refuser"
        desactive={motif.trim().length < 3}
        onValider={() =>
          refuser.mutateAsync({ id: refus!.id, motif: motif.trim() }).then((r) => {
            onNotifier({ p: r, decision: "refuse", motif: motif.trim() });
            setMotif("");
          })
        }
      >
        <TextField label="Motif (transmis au promoteur)" value={motif} onChange={(e) => setMotif(e.target.value)} multiline minRows={2} placeholder="Ex. Flyer illisible, contenu non conforme…" />
      </FormDialog>
    </>
  );
}

// ---------------------------------------------------------------- Publicités

function Publicites({ onModifier, onNotifier, onZoom }: { onModifier: (p: Pub) => void; onNotifier: (c: { p: Pub; decision: "publie" | "refuse" }) => void; onZoom: (id: string) => void }) {
  const toast = useToast();
  const [statut, setStatut] = useState("publie");
  const liste = useGestion<Pub[]>("/api/admin/vitrine/pubs", { statut }).data ?? [];
  const [menu, setMenu] = useState<{ el: HTMLElement; p: Pub } | null>(null);
  const [suppr, setSuppr] = useState<Pub | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const action = useAction((v: { id: number; a: string }) => api(`/api/admin/vitrine/pubs/${v.id}/${v.a}`, { method: "POST" }));
  const supprimer = useAction((id: number) => api(`/api/admin/vitrine/pubs/${id}`, { method: "DELETE" }));
  const agir = (p: Pub, a: string, msg: string) => {
    setMenu(null);
    action
      .mutateAsync({ id: p.id, a })
      .then(() => toast(msg))
      .catch((e) => setErreur((e as Error).message));
  };

  return (
    <>
      <Box sx={{ px: 3, py: 2 }}>
        <ToggleButtonGroup exclusive size="small" color="primary" value={statut} onChange={(_, v) => v && setStatut(v)}>
          <ToggleButton value="publie">Publiées</ToggleButton>
          <ToggleButton value="suspendu">Suspendues</ToggleButton>
          <ToggleButton value="refuse">Refusées</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      {erreur && (
        <Alert severity="error" onClose={() => setErreur(null)} sx={{ mx: 3, mb: 2 }}>
          {erreur}
        </Alert>
      )}
      {!liste.length ? (
        <Vide icon={<CampaignOutlined />} titre="Aucune publicité" />
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Publicité</TableCell>
                <TableCell>Emplacement</TableCell>
                <TableCell>Période</TableCell>
                <TableCell>Facultés</TableCell>
                <TableCell>État</TableCell>
                <TableCell align="right">Vues</TableCell>
                <TableCell align="right">Clics</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {liste.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell>
                    <Stack direction="row" gap={1.5} alignItems="center">
                      <Vignette id={p.flyer} largeur={44} onClick={() => onZoom(p.flyer)} />
                      <Box minWidth={0}>
                        <Typography sx={{ fontWeight: 600, color: C.heading, fontSize: 14 }}>{p.titre}</Typography>
                        <Typography variant="caption">{p.promoteur}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {p.cote === "gauche" ? "Gauche" : "Droite"} · slide {p.rang}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{periode(p.du, p.au)}</TableCell>
                  <TableCell>
                    <Facultes f={p.facultes} />
                  </TableCell>
                  <TableCell>
                    <Etat e={p.etat} />
                    {p.source === "promoteur" && !p.notifie_le && (
                      <Chip size="small" icon={<WhatsApp />} label="À notifier" color="success" variant="outlined" onClick={() => onNotifier({ p, decision: p.statut === "refuse" ? "refuse" : "publie" })} sx={{ ml: 0.75 }} />
                    )}
                  </TableCell>
                  <TableCell align="right">{p.vues.toLocaleString("fr-FR")}</TableCell>
                  <TableCell align="right">
                    {p.clics}
                    {p.vues > 0 && <Typography variant="caption"> ({((p.clics / p.vues) * 100).toFixed(1)} %)</Typography>}
                  </TableCell>
                  <TableCell align="right">
                    {p.modifiable && (
                      <IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, p })} aria-label="Actions">
                        <MoreVertRounded fontSize="small" />
                      </IconButton>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu && menu.p.statut !== "refuse" && (
          <MenuItem
            onClick={() => {
              onModifier(menu.p);
              setMenu(null);
            }}
          >
            <ListItemIcon>
              <EditOutlined fontSize="small" />
            </ListItemIcon>
            Modifier
          </MenuItem>
        )}
        {menu?.p.statut === "publie" && (
          <MenuItem onClick={() => agir(menu.p, "suspendre", "Publicité suspendue")}>
            <ListItemIcon>
              <PauseRounded fontSize="small" />
            </ListItemIcon>
            Suspendre
          </MenuItem>
        )}
        {menu?.p.statut === "suspendu" && (
          <MenuItem onClick={() => agir(menu.p, "reprendre", "Publicité remise en ligne")}>
            <ListItemIcon>
              <PlayArrowRounded fontSize="small" />
            </ListItemIcon>
            Reprendre
          </MenuItem>
        )}
        {menu?.p.source === "promoteur" && (
          <MenuItem
            onClick={() => {
              onNotifier({ p: menu.p, decision: menu.p.statut === "refuse" ? "refuse" : "publie" });
              setMenu(null);
            }}
          >
            <ListItemIcon>
              <WhatsApp fontSize="small" />
            </ListItemIcon>
            Notifier sur WhatsApp
          </MenuItem>
        )}
        {menu && (
          <MenuItem
            onClick={() => {
              setSuppr(menu.p);
              setMenu(null);
            }}
            sx={{ color: C.error }}
          >
            <ListItemIcon>
              <DeleteOutlineRounded fontSize="small" sx={{ color: C.error }} />
            </ListItemIcon>
            Supprimer
          </MenuItem>
        )}
      </Menu>
      <Confirmer
        ouvert={!!suppr}
        titre="Supprimer cette publicité ?"
        texte={`« ${suppr?.titre ?? ""} » sera retirée définitivement, avec ses statistiques.`}
        action="Supprimer"
        danger
        onClose={() => setSuppr(null)}
        onConfirmer={() => supprimer.mutateAsync(suppr!.id).then(() => toast("Publicité supprimée"))}
      />
    </>
  );
}

// ---------------------------------------------------------------- Annonces

interface AnnonceSaisie {
  id?: number;
  texte: string;
  du: string;
  au: string;
  actif: boolean;
  facultes: number[];
  image: File[];
  imageActuelle?: string;
}

function Annonces({ facultes, superadmin, creer, setCreer }: { facultes: FaculteCourte[]; superadmin: boolean; creer: boolean; setCreer: (v: boolean) => void }) {
  const toast = useToast();
  const liste = useGestion<Annonce[]>("/api/admin/vitrine/annonces").data ?? [];
  const [saisie, setSaisie] = useState<AnnonceSaisie | null>(null);
  const [suppr, setSuppr] = useState<Annonce | null>(null);
  const enregistrer = useAction((s: AnnonceSaisie) => {
    const fd = new FormData();
    fd.set("texte", s.texte.trim());
    fd.set("du", s.du);
    fd.set("au", s.au);
    fd.set("actif", String(s.actif));
    s.facultes.forEach((f) => fd.append("facultes", String(f)));
    if (s.image[0]) fd.set("image", s.image[0]);
    return api(s.id ? `/api/admin/vitrine/annonces/${s.id}` : "/api/admin/vitrine/annonces", { method: s.id ? "PATCH" : "POST", form: fd });
  });
  const supprimer = useAction((id: number) => api(`/api/admin/vitrine/annonces/${id}`, { method: "DELETE" }));
  const nouvelle = (): AnnonceSaisie => {
    const { du, au } = pubVide();
    return { texte: "", du, au, actif: true, facultes: superadmin ? [] : facultes.map((f) => f.id), image: [] };
  };
  const courante = saisie ?? (creer ? nouvelle() : null);
  const fermer = () => {
    setSaisie(null);
    setCreer(false);
  };
  const valide = courante && courante.texte.trim().length >= 3 && courante.du && courante.au >= courante.du && (courante.id || courante.image.length) && courante.facultes.length;

  return (
    <>
      {!liste.length ? (
        <Vide icon={<CampaignOutlined />} titre="Aucune annonce" texte="Les annonces défilent sur le ruban, sous l'en-tête de l'annuaire." />
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Annonce</TableCell>
                <TableCell>Période</TableCell>
                {superadmin && <TableCell>Facultés</TableCell>}
                <TableCell>État</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {liste.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell>
                    <Stack direction="row" gap={1.5} alignItems="center">
                      <Vignette id={a.image} ratio="1" largeur={40} />
                      <Typography sx={{ color: C.heading, fontWeight: 500, fontSize: 14 }}>{a.texte}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{periode(a.du, a.au)}</TableCell>
                  {superadmin && (
                    <TableCell>
                      <Facultes f={a.facultes} />
                    </TableCell>
                  )}
                  <TableCell>
                    <Etat e={a.etat} />
                    {a.par_superadmin && !superadmin && <Typography variant="caption" display="block">Par le super admin</Typography>}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {a.modifiable && (
                      <>
                        <IconButton size="small" aria-label="Modifier" onClick={() => setSaisie({ id: a.id, texte: a.texte, du: a.du, au: a.au, actif: a.actif, facultes: a.facultes.map((f) => f.id), image: [], imageActuelle: a.image })}>
                          <EditOutlined fontSize="small" />
                        </IconButton>
                        <IconButton size="small" aria-label="Supprimer" onClick={() => setSuppr(a)}>
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {courante && (
        <FormDialog
          ouvert
          titre={courante.id ? "Modifier l'annonce" : "Nouvelle annonce"}
          onClose={fermer}
          desactive={!valide}
          valider={courante.id ? "Enregistrer" : "Publier"}
          onValider={() => enregistrer.mutateAsync(courante).then(() => toast("Annonce enregistrée"))}
        >
          <Stack direction="row" gap={2} alignItems="stretch">
            {(courante.image[0] || courante.imageActuelle) && (
              <Box component="img" src={courante.image[0] ? URL.createObjectURL(courante.image[0]) : mediaUrl(courante.imageActuelle!, true)} alt="" sx={{ width: 84, height: 84, objectFit: "cover", borderRadius: 1.5, flexShrink: 0 }} />
            )}
            <Box flex={1}>
              <FileDrop image compact files={courante.image} onChange={(f) => setSaisie({ ...courante, image: f })} label={courante.imageActuelle ? "Remplacer l'image" : "Image de l'annonce *"} aide="Image carrée conseillée · JPG, PNG · 5 Mo max" />
            </Box>
          </Stack>
          <TextField
            label="Texte *"
            value={courante.texte}
            onChange={(e) => setSaisie({ ...courante, texte: e.target.value })}
            inputProps={{ maxLength: 140 }}
            helperText={`${courante.texte.length}/140 · court et direct, il défile sur une ligne`}
            placeholder="Ex. Les sujets SN du semestre 2 sont en ligne"
          />
          <Stack direction="row" gap={2}>
            <TextField size="small" type="date" label="Début *" value={courante.du} onChange={(e) => setSaisie({ ...courante, du: e.target.value })} InputLabelProps={{ shrink: true }} fullWidth />
            <TextField size="small" type="date" label="Fin *" value={courante.au} onChange={(e) => setSaisie({ ...courante, au: e.target.value })} InputLabelProps={{ shrink: true }} inputProps={{ min: courante.du }} fullWidth />
          </Stack>
          {superadmin && (
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600, color: C.heading, mb: 0.5 }}>
                Facultés ciblées *
              </Typography>
              <Box sx={{ border: `1px solid ${C.border}`, borderRadius: 1.5, maxHeight: 180, overflowY: "auto", px: 1.5 }}>
                {facultes.map((f) => (
                  <FormControlLabel
                    key={f.id}
                    sx={{ display: "flex" }}
                    label={`${f.nom} (${f.sigle})`}
                    control={<Checkbox size="small" checked={courante.facultes.includes(f.id)} onChange={(e) => setSaisie({ ...courante, facultes: e.target.checked ? [...courante.facultes, f.id] : courante.facultes.filter((x) => x !== f.id) })} />}
                  />
                ))}
              </Box>
            </Box>
          )}
          <FormControlLabel control={<Switch checked={courante.actif} onChange={(e) => setSaisie({ ...courante, actif: e.target.checked })} />} label="Active" />
        </FormDialog>
      )}
      <Confirmer
        ouvert={!!suppr}
        titre="Supprimer cette annonce ?"
        texte={`« ${suppr?.texte ?? ""} » ne sera plus affichée.`}
        action="Supprimer"
        danger
        onClose={() => setSuppr(null)}
        onConfirmer={() => supprimer.mutateAsync(suppr!.id).then(() => toast("Annonce supprimée"))}
      />
    </>
  );
}

// ---------------------------------------------------------------- Tarifs (super admin)

function Tarifs() {
  const toast = useToast();
  const t = useGestion<Record<string, Record<string, number>>>("/api/admin/vitrine/tarifs").data;
  const [v, setV] = useState<Record<string, Record<string, number>> | null>(null);
  const val = v ?? t;
  const enregistrer = useAction((x: Record<string, Record<string, number>>) =>
    api("/api/admin/vitrine/tarifs", { method: "PUT", json: Object.entries(x).flatMap(([cote, r]) => Object.entries(r).map(([rang, prix_jour]) => ({ cote, rang: Number(rang), prix_jour }))) }),
  );
  if (!val) return null;
  return (
    <Box sx={{ p: 3 }}>
      <Typography color="text.secondary" mb={2}>
        Prix par jour de diffusion, selon le côté et la slide. Laissez 0 pour la gratuité (offre de lancement).
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 3 }}>
        {(["gauche", "droite"] as const).map((cote) => (
          <Card key={cote} variant="outlined" sx={{ p: 2, boxShadow: "none" }}>
            <Typography variant="h6" mb={1.5}>
              {cote === "gauche" ? "Carrousel de gauche" : "Carrousel de droite"}
            </Typography>
            <Stack gap={1.5}>
              {[1, 2, 3, 4].map((r) => (
                <TextField
                  key={r}
                  size="small"
                  type="number"
                  label={`Slide ${r} — F CFA / jour`}
                  value={val[cote][r]}
                  inputProps={{ min: 0, step: 100 }}
                  onChange={(e) => setV({ ...val, [cote]: { ...val[cote], [r]: Math.max(0, Number(e.target.value)) } })}
                />
              ))}
            </Stack>
          </Card>
        ))}
      </Box>
      <Button variant="contained" sx={{ mt: 2.5 }} disabled={!v} onClick={() => enregistrer.mutateAsync(val).then(() => (setV(null), toast("Tarifs enregistrés")))}>
        Enregistrer les tarifs
      </Button>
    </Box>
  );
}

// ---------------------------------------------------------------- Page

export default function Vitrine() {
  useTitre("Annonces et publicités");
  const { moi } = useAuth();
  const superadmin = moi?.role === "superadmin";
  const [onglet, setOnglet] = useState(0);
  const [pub, setPub] = useState<Pub | "nouvelle" | null>(null);
  const [annonceNouvelle, setAnnonceNouvelle] = useState(false);
  const [notif, setNotif] = useState<{ p: Pub; decision: "publie" | "refuse"; motif?: string } | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const facultes = useGestion<FaculteCourte[]>("/api/admin/vitrine/facultes").data ?? [];
  const attente = useGestion<{ reservations: number }>("/api/admin/vitrine/compteur").data?.reservations ?? 0;

  const bouton =
    onglet === 1 ? (
      <Button variant="contained" startIcon={<AddRounded />} onClick={() => setPub("nouvelle")}>
        Nouvelle publicité
      </Button>
    ) : onglet === 2 ? (
      <Button variant="contained" startIcon={<AddRounded />} onClick={() => setAnnonceNouvelle(true)}>
        Nouvelle annonce
      </Button>
    ) : null;

  return (
    <>
      <PageTitle avant="Site public" titre="Annonces et publicités" actions={bouton} />
      <Typography color="text.secondary" mb={2}>
        {superadmin
          ? "Vous gérez la vitrine de toutes les facultés : choisissez les facultés ciblées de chaque annonce et publicité."
          : `Vitrine de ${moi?.faculte?.nom ?? "votre faculté"}. Les contenus du super admin y apparaissent aussi.`}{" "}
        Publicités : deux carrousels de 4 slides (5 s chacune), à gauche et à droite de la recherche.
      </Typography>
      <Card>
        <Tabs value={onglet} onChange={(_, v) => setOnglet(v)} variant="scrollable" sx={{ px: 2, borderBottom: `1px solid ${C.borderLight}` }}>
          <Tab label={<Badge badgeContent={attente} color="error" sx={{ pr: attente ? 1.5 : 0 }}>Réservations</Badge>} />
          <Tab label="Publicités" />
          <Tab label="Annonces" />
          {superadmin && <Tab label="Tarifs" />}
        </Tabs>
        {onglet === 0 && <Reservations onModifier={setPub} onNotifier={setNotif} onZoom={setZoom} />}
        {onglet === 1 && <Publicites onModifier={setPub} onNotifier={setNotif} onZoom={setZoom} />}
        {onglet === 2 && <Annonces facultes={facultes} superadmin={superadmin} creer={annonceNouvelle} setCreer={setAnnonceNouvelle} />}
        {onglet === 3 && superadmin && <Tarifs />}
      </Card>
      {pub && <PubDialog key={pub === "nouvelle" ? "n" : pub.id} pub={pub} facultes={facultes} superadmin={superadmin} onClose={() => setPub(null)} />}
      <Notifier cible={notif} onClose={() => setNotif(null)} />
      <Zoom id={zoom} onClose={() => setZoom(null)} />
    </>
  );
}
