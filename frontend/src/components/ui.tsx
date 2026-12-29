import MenuBookRounded from "@mui/icons-material/MenuBookRounded";
import { Box, Card, CardContent, Stack, Typography, type SxProps } from "@mui/material";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { C, tint } from "../theme";
import type { Epreuve, Statut } from "../types";

export function Etiquette({ color, children, icon, sx }: { color: string; children: ReactNode; icon?: ReactNode; sx?: SxProps }) {
  return (
    <Box
      component="span"
      sx={{
        ...tint(color),
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        px: 1,
        py: 0.25,
        borderRadius: 1,
        fontSize: 12,
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: ".3px",
        whiteSpace: "nowrap",
        "& svg": { fontSize: 14 },
        ...sx,
      }}
    >
      {icon}
      {children}
    </Box>
  );
}

export const TypeBadge = ({ type }: { type: string }) => <Etiquette color={type === "CC" ? C.primary : "#d18d00"}>{type}</Etiquette>;

export function CorrigeBadge({ corrige }: { corrige: Epreuve["corrige"] }) {
  if (corrige === "officiel") return <Etiquette color="#5bb42b">Corrigé officiel</Etiquette>;
  if (corrige === "etudiant") return <Etiquette color="#02a4c7">Corrigé étudiant</Etiquette>;
  return <Etiquette color={C.secondary}>Sans corrigé</Etiquette>;
}

const STATUTS: Record<Statut, [string, string]> = {
  publie: ["Publié", "#5bb42b"],
  en_attente: ["En attente", "#d18d00"],
  refuse: ["Refusé", C.error],
  retire: ["Retiré", C.secondary],
};
export const StatutBadge = ({ statut }: { statut: Statut }) => <Etiquette color={STATUTS[statut][1]}>{STATUTS[statut][0]}</Etiquette>;

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={1.25} component={Link} to={to} sx={{ textDecoration: "none" }}>
      <Box
        sx={{
          width: 34,
          height: 34,
          borderRadius: "9px",
          bgcolor: C.primary,
          color: "#fff",
          display: "grid",
          placeItems: "center",
          boxShadow: "0 2px 6px rgba(105,108,255,.4)",
        }}
      >
        <MenuBookRounded fontSize="small" />
      </Box>
      <Typography sx={{ fontWeight: 700, fontSize: 22, color: C.heading }}>annalia</Typography>
    </Stack>
  );
}

export function PageTitle({ titre, avant, actions }: { titre: string; avant?: string; actions?: ReactNode }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={1.5} mb={3}>
      <Typography variant="h4">
        {avant && (
          <Box component="span" sx={{ color: C.muted, fontWeight: 400, fontSize: 15 }}>
            {avant} /{" "}
          </Box>
        )}
        {titre}
      </Typography>
      {actions && (
        <Stack direction="row" gap={1} flexWrap="wrap">
          {actions}
        </Stack>
      )}
    </Stack>
  );
}

export function StatCard({ icon, color, label, value, sub }: { icon: ReactNode; color: string; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: { xs: 1.25, sm: 2 }, alignItems: "flex-start", height: "100%" }}>
        <Box sx={{ ...tint(color), width: 42, height: 42, borderRadius: 1, display: "grid", placeItems: "center", flexShrink: 0 }}>{icon}</Box>
        <Box>
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography sx={{ fontSize: 24, fontWeight: 600, color: C.heading, lineHeight: 1.25 }}>{value}</Typography>
          {sub && <Typography variant="caption">{sub}</Typography>}
        </Box>
      </CardContent>
    </Card>
  );
}

export function Vide({ icon, titre, texte, action }: { icon: ReactNode; titre: string; texte?: string; action?: ReactNode }) {
  return (
    <Box sx={{ textAlign: "center", py: 6, px: 2, "& > svg": { fontSize: 54, color: C.border } }}>
      {icon}
      <Typography variant="h6" mt={1}>
        {titre}
      </Typography>
      {texte && (
        <Typography color="text.secondary" mt={0.5} mb={action ? 2 : 0}>
          {texte}
        </Typography>
      )}
      {action}
    </Box>
  );
}

export const taille = (o: number) => (o > 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);
export const dateCourte = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
