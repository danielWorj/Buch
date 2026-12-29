import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import ApartmentRounded from "@mui/icons-material/ApartmentRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import CloudUploadOutlined from "@mui/icons-material/CloudUploadOutlined";
import FlagOutlined from "@mui/icons-material/FlagOutlined";
import FolderOpenOutlined from "@mui/icons-material/FolderOpenOutlined";
import GroupsOutlined from "@mui/icons-material/GroupsOutlined";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import LanguageRounded from "@mui/icons-material/LanguageRounded";
import LogoutRounded from "@mui/icons-material/LogoutRounded";
import MenuRounded from "@mui/icons-material/MenuRounded";
import VerifiedUserOutlined from "@mui/icons-material/VerifiedUserOutlined";
import {
  Avatar,
  Badge,
  Box,
  Card,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Stack,
  SwipeableDrawer,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useState, type ReactElement } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useAuth } from "../auth";
import { useAdmin, useFacultes } from "../hooks";
import { C, tint } from "../theme";
import type { Role } from "../types";
import { BandeauHorsLigne, ToastProvider } from "./PublicLayout";
import { Logo } from "./ui";

interface Item {
  to: string;
  label: string;
  court?: string;
  icon: ReactElement;
  compteur?: "propositions" | "signalements" | "reservations";
  groupe: string;
}

const ITEMS: Record<string, Item> = {
  accueil: { to: "/admin", label: "Tableau de bord", court: "Accueil", icon: <HomeOutlined />, groupe: "Pilotage" },
  facultes: { to: "/admin/facultes", label: "Facultés", icon: <ApartmentRounded />, groupe: "Plateforme" },
  admins: { to: "/admin/admins", label: "Administrateurs", court: "Admins", icon: <AdminPanelSettingsOutlined />, groupe: "Plateforme" },
  propositions: { to: "/admin/propositions", label: "Propositions", icon: <VerifiedUserOutlined />, compteur: "propositions", groupe: "Contenus" },
  epreuves: { to: "/admin/epreuves", label: "Épreuves", icon: <FolderOpenOutlined />, groupe: "Contenus" },
  depot: { to: "/admin/depot", label: "Déposer des épreuves", court: "Déposer", icon: <CloudUploadOutlined />, groupe: "Contenus" },
  signalements: { to: "/admin/signalements", label: "Signalements", icon: <FlagOutlined />, compteur: "signalements", groupe: "Contenus" },
  referentiel: { to: "/admin/referentiel", label: "Référentiel", icon: <AccountTreeOutlined />, groupe: "Faculté" },
  delegues: { to: "/admin/delegues", label: "Délégués", icon: <GroupsOutlined />, groupe: "Faculté" },
  vitrine: { to: "/admin/vitrine", label: "Annonces et publicités", court: "Vitrine", icon: <CampaignOutlined />, compteur: "reservations", groupe: "Site public" },
};

/** 4 rubriques dans la barre du bas sur mobile ; les autres sont dans « Menu ». */
const MENUS: Record<Role, { principal: string[]; autres: string[] }> = {
  delegue: { principal: ["accueil", "depot", "epreuves", "propositions"], autres: ["signalements"] },
  admin: { principal: ["accueil", "propositions", "signalements", "epreuves"], autres: ["depot", "referentiel", "delegues", "vitrine"] },
  superadmin: { principal: ["accueil", "facultes", "propositions", "epreuves"], autres: ["vitrine", "signalements", "depot", "referentiel", "delegues", "admins"] },
};

function useCompteurs() {
  const { moi } = useAuth();
  const stats = useAdmin<{ propositions: number; signalements: number }>("/api/admin/stats").data;
  // Les réservations ne dépendent pas de la faculté choisie (le super admin voit toutes les facultés).
  const resa = useQuery({
    queryKey: ["admin", "vitrine", "/api/admin/vitrine/compteur"],
    queryFn: () => api<{ reservations: number }>("/api/admin/vitrine/compteur"),
    enabled: moi?.role === "admin" || moi?.role === "superadmin",
    networkMode: "online",
    staleTime: 30_000,
  }).data;
  return (k?: Item["compteur"]) => (k === "reservations" ? (resa?.reservations ?? 0) : k && stats ? stats[k] : 0);
}

/** Tuile du menu mobile « autres rubriques » : icône sur fond doux, libellé sur deux lignes au plus. */
function Tuile({ it, on, n = 0, danger, onClick }: { it: Item; on?: boolean; n?: number; danger?: boolean; onClick: () => void }) {
  const couleur = danger ? C.error : C.primary;
  return (
    <Box
      component={it.to ? Link : "button"}
      to={it.to || undefined}
      onClick={onClick}
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1,
        textDecoration: "none",
        border: 0,
        bgcolor: "transparent",
        font: "inherit",
        p: 0,
        cursor: "pointer",
        position: "relative",
        minWidth: 0,
        color: danger ? C.error : on ? C.primary : C.heading,
        fontSize: 12,
        fontWeight: on ? 600 : 500,
        textAlign: "center",
        lineHeight: 1.25,
        "&:active .ico": { transform: "scale(.94)" },
      }}
    >
      <Box
        className="ico"
        sx={{
          width: 52,
          height: 52,
          borderRadius: "14px",
          display: "grid",
          placeItems: "center",
          bgcolor: on ? couleur : alpha(couleur, 0.1),
          color: on ? "#fff" : couleur,
          boxShadow: on ? `0 4px 12px ${alpha(couleur, 0.4)}` : "none",
          transition: ".15s",
          "& svg": { fontSize: 24 },
        }}
      >
        {it.icon}
      </Box>
      <Box component="span" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", maxWidth: "100%" }}>
        {/* Libellé complet sur deux lignes ; un mot unique trop long prend la forme courte */}
        {it.label.includes(" ") ? it.label : (it.court ?? it.label)}
      </Box>
      {n > 0 && (
        <Box component="span" sx={{ position: "absolute", top: -5, left: "calc(50% + 14px)", bgcolor: C.error, color: "#fff", fontSize: 10, fontWeight: 700, borderRadius: 10, px: 0.6, lineHeight: "16px", border: "2px solid #fff" }}>
          {n}
        </Box>
      )}
    </Box>
  );
}

export default function AdminLayout() {
  const { moi, chargement, deconnecter, faculteId, choisirFaculte } = useAuth();
  const mobile = useMediaQuery(useTheme().breakpoints.down("md"));
  const loc = useLocation();
  const nav = useNavigate();
  const compteur = useCompteurs();
  const facultes = useFacultes().data ?? [];
  const [menuUser, setMenuUser] = useState<HTMLElement | null>(null);
  const [sheet, setSheet] = useState(false);

  if (chargement) return null;
  if (!moi) return <Navigate to="/connexion" replace state={{ retour: loc.pathname + loc.search }} />;
  const menu = MENUS[moi.role];
  const tous = [...menu.principal, ...menu.autres].map((k) => ITEMS[k]);
  const actif = (to: string) => (to === "/" ? false : to === "/admin" ? loc.pathname === "/admin" : loc.pathname.startsWith(to));
  const sortir = async () => {
    await deconnecter();
    nav("/");
  };
  const initiales = moi.nom
    .split(/\s+/)
    .map((m) => m[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const sousTitre =
    moi.role === "superadmin" ? "Super administrateur" : moi.role === "admin" ? `Administrateur · ${moi.faculte?.sigle}` : `Délégué · ${moi.classe?.niveau.code} ${moi.classe?.filiere.nom}`;

  const lien = (it: Item) => (
    <ListItemButton
      key={it.to}
      component={Link}
      to={it.to}
      selected={actif(it.to)}
      onClick={() => setSheet(false)}
      sx={{
        mx: 2,
        my: 0.25,
        borderRadius: 1.5,
        color: C.body,
        "&.Mui-selected": { ...tint(C.primary), fontWeight: 600, "& svg": { color: C.primary } },
        "&.Mui-selected:hover": { bgcolor: alpha(C.primary, 0.2) },
      }}
    >
      <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}>{it.icon}</ListItemIcon>
      <ListItemText primary={it.label} primaryTypographyProps={{ fontSize: 14.5, fontWeight: "inherit" }} />
      {compteur(it.compteur) > 0 && (
        <Box component="span" sx={{ ml: 1, minWidth: 22, height: 22, px: 0.75, borderRadius: 11, bgcolor: C.error, color: "#fff", fontSize: 12, fontWeight: 600, display: "grid", placeItems: "center" }}>
          {compteur(it.compteur)}
        </Box>
      )}
    </ListItemButton>
  );

  const groupes = [...new Set(tous.map((i) => i.groupe))];
  const selecteurFaculte =
    moi.role === "superadmin" ? (
      <TextField select size="small" label="Faculté administrée" value={faculteId ?? ""} onChange={(e) => choisirFaculte(e.target.value ? Number(e.target.value) : null)} sx={{ minWidth: 220 }}>
        <MenuItem value="">
          <em>Aucune (vue plateforme)</em>
        </MenuItem>
        {facultes.map((f) => (
          <MenuItem key={f.id} value={f.id}>
            {f.sigle} — {f.nom}
          </MenuItem>
        ))}
      </TextField>
    ) : null;

  return (
    <ToastProvider>
      <Box sx={{ display: "flex", minHeight: "100vh" }}>
        {!mobile && (
          <Box component="aside" sx={{ width: 260, flexShrink: 0, bgcolor: "#fff", boxShadow: `0 0 0 1px ${C.borderLight}`, position: "sticky", top: 0, height: "100vh", display: "flex", flexDirection: "column" }}>
            <Box sx={{ px: 3, py: 2.5 }}>
              <Logo to="/admin" />
            </Box>
            <List sx={{ flex: 1, overflowY: "auto" }}>
              {groupes.map((g) => (
                <Box key={g}>
                  <ListSubheader sx={{ lineHeight: "32px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".5px", color: C.muted, px: 3.5, mt: 1 }}>{g}</ListSubheader>
                  {tous.filter((i) => i.groupe === g).map(lien)}
                </Box>
              ))}
              {!groupes.includes("Site public") && (
                <ListSubheader sx={{ lineHeight: "32px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".5px", color: C.muted, px: 3.5, mt: 1 }}>Site public</ListSubheader>
              )}
              {lien({ to: "/", label: "Voir l'annuaire", icon: <LanguageRounded />, groupe: "" })}
            </List>
          </Box>
        )}

        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", pb: { xs: "84px", md: 0 } }}>
          <BandeauHorsLigne />
          <Card sx={{ m: { xs: 1.5, md: 2 }, mb: 0, px: 2, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, position: "sticky", top: 12, zIndex: 20 }}>
            {mobile && <Logo to="/admin" />}
            {!mobile && moi.role !== "superadmin" && (
              <Box minWidth={0}>
                <Typography sx={{ fontWeight: 600, color: C.heading, lineHeight: 1.3 }} noWrap>
                  {moi.faculte?.nom}
                </Typography>
                <Typography variant="caption" noWrap component="div">
                  {sousTitre}
                </Typography>
              </Box>
            )}
            <Box flex={1} />
            {!mobile && selecteurFaculte}
            <IconButton onClick={(e) => setMenuUser(e.currentTarget)} sx={{ p: 0.25 }} aria-label="Mon compte">
              <Avatar sx={{ ...tint(C.primary), width: 38, height: 38, fontSize: 14, fontWeight: 600 }}>{initiales}</Avatar>
            </IconButton>
            <Menu anchorEl={menuUser} open={!!menuUser} onClose={() => setMenuUser(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
              <Box sx={{ px: 2, py: 1 }}>
                <Typography sx={{ fontWeight: 600, color: C.heading }}>{moi.nom}</Typography>
                <Typography variant="caption">{sousTitre}</Typography>
              </Box>
              <Divider />
              <MenuItem component={Link} to="/" onClick={() => setMenuUser(null)}>
                <ListItemIcon>
                  <LanguageRounded fontSize="small" />
                </ListItemIcon>
                Voir le site public
              </MenuItem>
              <MenuItem onClick={sortir} sx={{ color: C.error }}>
                <ListItemIcon>
                  <LogoutRounded fontSize="small" sx={{ color: C.error }} />
                </ListItemIcon>
                Se déconnecter
              </MenuItem>
            </Menu>
          </Card>
          {mobile && selecteurFaculte && <Box sx={{ px: 1.5, pt: 1.5 }}>{selecteurFaculte}</Box>}
          <Box component="main" sx={{ p: { xs: 2, md: 3 }, flex: 1 }}>
            <Outlet />
          </Box>
        </Box>

        {mobile && (
          <>
            <Box component="nav" sx={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 45, bgcolor: "#fff", boxShadow: "0 -2px 12px rgba(67,89,113,.14)", display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", px: 0.5, pt: 0.75, pb: "calc(6px + env(safe-area-inset-bottom))" }}>
              {menu.principal.map((k) => {
                const it = ITEMS[k];
                const on = actif(it.to);
                return (
                  <Box key={k} component={Link} to={it.to} sx={{ textDecoration: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 0.25, color: on ? C.primary : C.muted, fontSize: 11, fontWeight: on ? 600 : 500, minWidth: 0 }}>
                    <Badge badgeContent={compteur(it.compteur)} color="error" max={99}>
                      <Box sx={{ width: 46, height: 30, borderRadius: 4, display: "grid", placeItems: "center", bgcolor: on ? alpha(C.primary, 0.16) : "transparent" }}>{it.icon}</Box>
                    </Badge>
                    <Box component="span" sx={{ maxWidth: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {it.court ?? it.label}
                    </Box>
                  </Box>
                );
              })}
              {(() => {
                const on = menu.autres.some((k) => actif(ITEMS[k].to));
                return (
                  <Box component="button" onClick={() => setSheet(true)} sx={{ border: 0, bgcolor: "transparent", display: "flex", flexDirection: "column", alignItems: "center", gap: 0.25, font: "inherit", color: on ? C.primary : C.muted, fontSize: 11, fontWeight: on ? 600 : 500, cursor: "pointer", p: 0 }}>
                    <Box sx={{ width: 46, height: 30, borderRadius: 4, display: "grid", placeItems: "center", bgcolor: on ? alpha(C.primary, 0.16) : "transparent" }}>
                      <MenuRounded />
                    </Box>
                    <span>Menu</span>
                  </Box>
                );
              })()}
            </Box>
            <SwipeableDrawer anchor="bottom" open={sheet} onOpen={() => setSheet(true)} onClose={() => setSheet(false)} PaperProps={{ sx: { borderRadius: "16px 16px 0 0", maxHeight: "85vh", pb: "calc(12px + env(safe-area-inset-bottom))" } }}>
              <Box sx={{ width: 42, height: 4, borderRadius: 4, bgcolor: C.border, mx: "auto", mt: 1.25 }} />
              <Stack direction="row" alignItems="center" gap={1.5} sx={{ px: 2.5, py: 1.75, borderBottom: `1px solid ${C.borderLight}` }}>
                <Avatar sx={{ ...tint(C.primary), fontSize: 14, fontWeight: 600 }}>{initiales}</Avatar>
                <Box flex={1} minWidth={0}>
                  <Typography sx={{ fontWeight: 600, color: C.heading }}>{moi.nom}</Typography>
                  <Typography variant="caption">{sousTitre}</Typography>
                </Box>
                <IconButton onClick={() => setSheet(false)} aria-label="Fermer">
                  <CloseRounded />
                </IconButton>
              </Stack>
              <Typography sx={{ px: 2.5, pt: 2, fontSize: 12, fontWeight: 600, letterSpacing: ".6px", textTransform: "uppercase", color: C.muted }}>Rubriques</Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", rowGap: 2.25, columnGap: 0.75, px: 1.5, pt: 1.5, pb: 1 }}>
                {menu.autres.map((k) => (
                  <Tuile key={k} it={ITEMS[k]} on={actif(ITEMS[k].to)} n={compteur(ITEMS[k].compteur)} onClick={() => setSheet(false)} />
                ))}
                <Tuile it={{ to: "/", label: "Voir l'annuaire", icon: <LanguageRounded />, groupe: "" }} onClick={() => setSheet(false)} />
                <Tuile it={{ to: "", label: "Se déconnecter", icon: <LogoutRounded />, groupe: "" }} danger onClick={sortir} />
              </Box>
            </SwipeableDrawer>
          </>
        )}
      </Box>
    </ToastProvider>
  );
}

/** Pour le super admin : la page a besoin d'une faculté choisie. */
export function BesoinFaculte({ children }: { children: ReactElement }) {
  const { moi, faculteId } = useAuth();
  if (moi?.role === "superadmin" && !faculteId)
    return (
      <Card sx={{ p: 4, textAlign: "center" }}>
        <ApartmentRounded sx={{ fontSize: 48, color: C.border }} />
        <Typography variant="h6" mt={1}>
          Choisissez une faculté
        </Typography>
        <Typography color="text.secondary">Utilisez le sélecteur « Faculté administrée » en haut de la page.</Typography>
      </Card>
    );
  return children;
}
