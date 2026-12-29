import ApartmentRounded from "@mui/icons-material/ApartmentRounded";
import CloudUploadOutlined from "@mui/icons-material/CloudUploadOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import DoneAllRounded from "@mui/icons-material/DoneAllRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import FlagOutlined from "@mui/icons-material/FlagOutlined";
import GroupsOutlined from "@mui/icons-material/GroupsOutlined";
import ScheduleRounded from "@mui/icons-material/ScheduleRounded";
import { Box, Button, Card, CardContent, Grid2 as Grid, LinearProgress, Stack, Tooltip, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { PageTitle, StatCard } from "../../components/ui";
import { useAdmin, useTitre } from "../../hooks";
import { C, tint } from "../../theme";

interface Stats {
  epreuves: number;
  corriges: number;
  propositions: number;
  signalements: number;
  telechargements: number;
  delegues: number;
  par_departement?: { nom: string; epreuves: number }[];
  couverture?: { annees: string[]; matieres: { id: number; code: string; intitule: string; annees: Record<string, string[]> }[] };
}

function Bienvenue({ titre, texte, action }: { titre: string; texte: string; action?: React.ReactNode }) {
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ color: C.primary, mb: 0.75 }}>
            {titre}
          </Typography>
          <Typography mb={action ? 1.75 : 0}>{texte}</Typography>
          {action}
        </Box>
      </CardContent>
    </Card>
  );
}

function Plateforme() {
  const { choisirFaculte } = useAuth();
  const stats = useQuery({ queryKey: ["admin", "super", "stats"], queryFn: () => api<Record<string, number>>("/api/superadmin/stats") }).data;
  const facs = useQuery({ queryKey: ["admin", "super", "facultes"], queryFn: () => api<{ id: number; nom: string; sigle: string; epreuves: number; en_attente: number; admins: number }[]>("/api/superadmin/facultes") }).data;
  return (
    <>
      <PageTitle avant="Plateforme" titre="Tableau de bord" actions={<Button variant="contained" component={Link} to="/admin/facultes" startIcon={<ApartmentRounded />}>Gérer les facultés</Button>} />
      <Grid container spacing={3} mb={3}>
        {[
          [<ApartmentRounded />, C.primary, "Facultés", stats?.facultes],
          [<DescriptionOutlined />, C.info, "Épreuves publiées", stats?.epreuves],
          [<ScheduleRounded />, C.warning, "Propositions en attente", stats?.en_attente],
          [<FlagOutlined />, C.error, "Signalements ouverts", stats?.signalements],
        ].map(([i, c, l, v]) => (
          <Grid key={l as string} size={{ xs: 6, lg: 3 }}>
            <StatCard icon={i} color={c as string} label={l as string} value={(v as number) ?? "…"} />
          </Grid>
        ))}
      </Grid>
      <Card>
        <CardContent>
          <Typography variant="h5" mb={2}>
            Facultés
          </Typography>
          {facs?.map((f) => (
            <Stack key={f.id} direction="row" alignItems="center" gap={2} sx={{ py: 1.25, borderTop: `1px solid ${C.borderLight}` }}>
              <Box sx={{ ...tint(C.primary), px: 1.25, py: 0.5, borderRadius: 1, fontWeight: 700, fontSize: 13 }}>{f.sigle}</Box>
              <Box flex={1} minWidth={0}>
                <Typography sx={{ fontWeight: 600, color: C.heading }}>{f.nom}</Typography>
                <Typography variant="caption">
                  {f.epreuves} épreuves · {f.en_attente} en attente · {f.admins} admin(s)
                </Typography>
              </Box>
              <Button size="small" variant="outlined" onClick={() => choisirFaculte(f.id)}>
                Administrer
              </Button>
            </Stack>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

function Couverture({ c }: { c: NonNullable<Stats["couverture"]> }) {
  return (
    <Card>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1} mb={1}>
          <Typography variant="h5">Couverture des épreuves de la classe</Typography>
          <Stack direction="row" gap={1.5} sx={{ fontSize: 12 }}>
            {[["#5bb42b", "CC et SN"], ["#d18d00", "Un seul"], [C.error, "Manquant"]].map(([col, l]) => (
              <Stack key={l} direction="row" gap={0.5} alignItems="center">
                <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: col }} />
                {l}
              </Stack>
            ))}
          </Stack>
        </Stack>
        <Typography variant="body2" color="text.secondary" mb={1.5}>
          Les cases rouges sont les sujets à rechercher en priorité.
        </Typography>
        {c.matieres.length === 0 && <Typography color="text.secondary">Aucune matière pour votre classe dans le référentiel.</Typography>}
        {c.matieres.map((m) => {
          const n = c.annees.reduce((s, a) => s + m.annees[a].length, 0);
          const pct = Math.round((n / (c.annees.length * 2)) * 100);
          return (
            <Box key={m.id} sx={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,2fr) 48px", gap: 1.75, alignItems: "center", py: 1 }}>
              <Box minWidth={0}>
                <Typography sx={{ fontWeight: 600, color: C.heading, fontSize: 14 }}>{m.code}</Typography>
                <Typography variant="caption" noWrap display="block">
                  {m.intitule}
                </Typography>
              </Box>
              <Stack direction="row" gap={0.5}>
                {c.annees.map((a) => {
                  const k = m.annees[a].length;
                  const col = k === 2 ? "#5bb42b" : k === 1 ? "#d18d00" : C.error;
                  return (
                    <Tooltip key={a} title={`${a} : ${k === 2 ? "CC et SN" : k === 1 ? `${m.annees[a][0]} seulement` : "aucun sujet"}`}>
                      <Box sx={{ ...tint(col), flex: 1, height: 24, borderRadius: 1, display: "grid", placeItems: "center", fontSize: 11, fontWeight: 600 }}>{a.slice(2, 4) + "-" + a.slice(7)}</Box>
                    </Tooltip>
                  );
                })}
              </Stack>
              <Typography sx={{ fontWeight: 600, fontSize: 13, color: pct >= 80 ? "#5bb42b" : pct >= 50 ? "#d18d00" : C.error }}>{pct} %</Typography>
            </Box>
          );
        })}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { moi, faculteId } = useAuth();
  useTitre("Tableau de bord");
  const stats = useAdmin<Stats>("/api/admin/stats").data;
  if (moi?.role === "superadmin" && !faculteId) return <Plateforme />;
  const delegue = moi?.role === "delegue";
  const max = Math.max(1, ...(stats?.par_departement?.map((d) => d.epreuves) ?? [1]));
  return (
    <>
      <PageTitle avant={delegue ? "Ma classe" : "Pilotage"} titre="Tableau de bord" actions={<Button variant="contained" component={Link} to="/admin/depot" startIcon={<CloudUploadOutlined />}>Déposer des épreuves</Button>} />
      <Bienvenue
        titre={`Bonjour ${moi?.nom.split(" ")[0]} 👋`}
        texte={
          delegue
            ? `Vous gérez la classe ${moi?.classe?.niveau.code} ${moi?.classe?.filiere.nom}. ${stats?.propositions ?? 0} proposition(s) d'étudiants attendent votre vérification.`
            : `${stats?.propositions ?? 0} proposition(s) à valider et ${stats?.signalements ?? 0} signalement(s) ouvert(s).`
        }
        action={
          (stats?.propositions ?? 0) > 0 && (
            <Button size="small" sx={tint(C.primary)} component={Link} to="/admin/propositions">
              Vérifier maintenant
            </Button>
          )
        }
      />
      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard icon={<DescriptionOutlined />} color={C.primary} label="Épreuves publiées" value={stats?.epreuves ?? "…"} />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard icon={<DoneAllRounded />} color="#5bb42b" label="Corrigés publiés" value={stats?.corriges ?? "…"} />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard icon={<ScheduleRounded />} color="#d18d00" label="À valider" value={stats?.propositions ?? "…"} />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          {delegue ? (
            <StatCard icon={<DownloadRounded />} color={C.info} label="Téléchargements" value={stats?.telechargements ?? "…"} />
          ) : (
            <StatCard icon={<GroupsOutlined />} color={C.info} label="Délégués actifs" value={stats?.delegues ?? "…"} />
          )}
        </Grid>
      </Grid>
      {stats?.couverture && <Couverture c={stats.couverture} />}
      {stats?.par_departement && (
        <Card>
          <CardContent>
            <Typography variant="h5" mb={2}>
              Épreuves publiées par département
            </Typography>
            {stats.par_departement.length === 0 && <Typography color="text.secondary">Ajoutez des départements dans le référentiel.</Typography>}
            {stats.par_departement.map((d) => (
              <Box key={d.nom} mb={1.75}>
                <Stack direction="row" justifyContent="space-between" mb={0.5}>
                  <Typography variant="body2" sx={{ color: C.heading, fontWeight: 500 }}>
                    {d.nom}
                  </Typography>
                  <Typography variant="body2">{d.epreuves}</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={(d.epreuves / max) * 100} sx={{ height: 8, borderRadius: 8, bgcolor: C.borderLight }} />
              </Box>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
