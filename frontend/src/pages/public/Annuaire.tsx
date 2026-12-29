import AddRounded from "@mui/icons-material/AddRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import FilterAltOutlined from "@mui/icons-material/FilterAltOutlined";
import FindInPageOutlined from "@mui/icons-material/FindInPageOutlined";
import RestartAltRounded from "@mui/icons-material/RestartAltRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Fab,
  FormControlLabel,
  IconButton,
  InputBase,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  SwipeableDrawer,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ExamRow } from "../../components/ExamRow";
import { PropositionDialog } from "../../components/PropositionDialog";
import { useToast } from "../../components/PublicLayout";
import { Vide } from "../../components/ui";
import { Carrousel } from "../../components/vitrine/Carrousel";
import { ReservationDialog } from "../../components/vitrine/ReservationDialog";
import { useAnnees, useDebounce, useEpreuvesPubliques, useFaculteCourante, useFacultes, useReferentielPublic, useStatsPublic, useTitre, useVitrine } from "../../hooks";
import { C, SHADOW } from "../../theme";

const CLE_FAC = "annalia.faculte";
const FILTRES = ["departement_id", "niveau", "matiere_id", "enseignant_id", "annee", "type", "avec_corrige"] as const;

function memo(cle: string, valeur?: string) {
  try {
    if (valeur === undefined) return localStorage.getItem(cle);
    localStorage.setItem(cle, valeur);
  } catch {
    /* navigation privée */
  }
  return null;
}

export default function Annuaire() {
  useTitre("");
  const toast = useToast();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  // À partir de 1200 px, les deux carrousels encadrent la recherche ; en dessous, ils passent dans la page.
  const large = useMediaQuery(theme.breakpoints.up("lg"));
  const [sp, setSp] = useSearchParams();
  const facultes = useFacultes().data;
  const faculteId = useFaculteCourante();
  const vitrine = useVitrine(faculteId).data;
  const [reserver, setReserver] = useState(false);
  const ref = useReferentielPublic(faculteId).data;
  const annees = useAnnees(faculteId).data ?? [];
  const stats = useStatsPublic(faculteId).data;
  const [q, setQ] = useState(sp.get("q") ?? "");
  const qDebounced = useDebounce(q, 300);
  const [sheet, setSheet] = useState(false);
  const [proposer, setProposer] = useState(false);
  const tri = sp.get("tri") ?? "recent";

  useEffect(() => {
    if (faculteId) memo(CLE_FAC, String(faculteId));
  }, [faculteId]);

  const maj = (k: string, v: string | null) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (v) n.set(k, v);
        else n.delete(k);
        if (k === "departement_id" || k === "niveau") n.delete("matiere_id");
        return n;
      },
      { replace: true },
    );
  useEffect(() => {
    if ((sp.get("q") ?? "") !== qDebounced) maj("q", qDebounced || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qDebounced]);

  const filtres = useMemo(() => {
    const f: Record<string, string | number | boolean | undefined> = { faculte_id: faculteId ?? undefined, q: sp.get("q") ?? undefined, tri };
    for (const k of FILTRES) if (sp.get(k)) f[k] = k === "avec_corrige" ? true : (sp.get(k) as string);
    return f;
  }, [sp, faculteId, tri]);
  const nbActifs = FILTRES.filter((k) => sp.get(k)).length;
  const liste = useEpreuvesPubliques(filtres);
  const items = liste.data?.pages.flatMap((p) => p.items) ?? [];
  const total = liste.data?.pages[0]?.total ?? 0;

  const niveauId = ref?.niveaux.find((n) => n.code === sp.get("niveau"))?.id;
  const depId = Number(sp.get("departement_id")) || null;
  const matieres = (ref?.matieres ?? []).filter((m) => (!niveauId || m.niveau_id === niveauId) && (!depId || m.departement_id === depId));
  const enseignants = (ref?.enseignants ?? []).filter((e) => !depId || e.departement_ids.includes(depId));

  const selectTri = (
    <TextField select size="small" value={tri} onChange={(e) => maj("tri", e.target.value === "recent" ? null : e.target.value)} label={mobile ? "Trier par" : undefined} fullWidth={mobile}>
      <MenuItem value="recent">Plus récentes</MenuItem>
      <MenuItem value="vues">Plus consultées</MenuItem>
    </TextField>
  );

  const panneau = (
    <Box>
      {mobile && <Box sx={{ width: 42, height: 4, borderRadius: 4, bgcolor: C.border, mx: "auto", mt: 1.25 }} />}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 3, pt: 2.5 }}>
        <Typography variant="h5">Filtres</Typography>
        <Stack direction="row" alignItems="center">
          <Button size="small" startIcon={<RestartAltRounded />} onClick={() => setSp(faculteId ? { faculte: String(faculteId) } : {}, { replace: true })}>
            Réinitialiser
          </Button>
          {mobile && (
            <IconButton onClick={() => setSheet(false)} aria-label="Fermer">
              <CloseRounded />
            </IconButton>
          )}
        </Stack>
      </Stack>
      <Stack gap={2} sx={{ p: 3, pt: 2 }}>
        {mobile && selectTri}
        {(facultes?.length ?? 0) > 1 && (
          <TextField select label="Faculté" size="small" value={faculteId ?? ""} onChange={(e) => setSp({ faculte: e.target.value }, { replace: true })}>
            {facultes!.map((f) => (
              <MenuItem key={f.id} value={f.id}>
                {f.nom}
              </MenuItem>
            ))}
          </TextField>
        )}
        <TextField select label="Département" size="small" value={sp.get("departement_id") ?? ""} onChange={(e) => maj("departement_id", e.target.value)}>
          <MenuItem value="">Tous les départements</MenuItem>
          {ref?.departements.map((d) => (
            <MenuItem key={d.id} value={String(d.id)}>
              {d.nom}
            </MenuItem>
          ))}
        </TextField>
        <TextField select label="Niveau" size="small" value={sp.get("niveau") ?? ""} onChange={(e) => maj("niveau", e.target.value)}>
          <MenuItem value="">Tous les niveaux</MenuItem>
          {ref?.niveaux.map((n) => (
            <MenuItem key={n.id} value={n.code}>
              {n.code}
            </MenuItem>
          ))}
        </TextField>
        <TextField select label="Matière" size="small" value={sp.get("matiere_id") ?? ""} onChange={(e) => maj("matiere_id", e.target.value)}>
          <MenuItem value="">Toutes les matières</MenuItem>
          {matieres.map((m) => (
            <MenuItem key={m.id} value={String(m.id)}>
              {m.code} — {m.intitule}
            </MenuItem>
          ))}
        </TextField>
        <TextField select label="Enseignant" size="small" value={sp.get("enseignant_id") ?? ""} onChange={(e) => maj("enseignant_id", e.target.value)}>
          <MenuItem value="">Tous les enseignants</MenuItem>
          {enseignants.map((e) => (
            <MenuItem key={e.id} value={String(e.id)}>
              {e.nom}
            </MenuItem>
          ))}
        </TextField>
        <TextField select label="Année académique" size="small" value={sp.get("annee") ?? ""} onChange={(e) => maj("annee", e.target.value)}>
          <MenuItem value="">Toutes les années</MenuItem>
          {annees.map((a) => (
            <MenuItem key={a} value={a}>
              {a}
            </MenuItem>
          ))}
        </TextField>
        <Box>
          <Typography variant="overline" display="block" mb={0.5}>
            Type d'épreuve
          </Typography>
          <ToggleButtonGroup exclusive size="small" color="primary" value={sp.get("type") ?? ""} onChange={(_, v) => v !== null && maj("type", v)}>
            <ToggleButton value="">Tous</ToggleButton>
            <ToggleButton value="CC">CC</ToggleButton>
            <ToggleButton value="SN">SN</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <FormControlLabel control={<Checkbox checked={!!sp.get("avec_corrige")} onChange={(e) => maj("avec_corrige", e.target.checked ? "1" : null)} />} label="Avec corrigé uniquement" />
      </Stack>
      {mobile && (
        <Box sx={{ position: "sticky", bottom: 0, bgcolor: "#fff", p: 2, borderTop: `1px solid ${C.borderLight}` }}>
          <Button variant="contained" fullWidth onClick={() => setSheet(false)}>
            Voir {total} épreuve{total > 1 ? "s" : ""}
          </Button>
        </Box>
      )}
    </Box>
  );

  return (
    <>
      <Box
        component="section"
        sx={{ pt: { xs: 3.5, md: 5.5 }, pb: { xs: 2.5, md: 4 }, display: "grid", gridTemplateColumns: large ? "220px minmax(0,1fr) 220px" : "minmax(0,1fr)", gap: 4, alignItems: "center" }}
      >
        {large && <Box>{vitrine && <Carrousel pubs={vitrine.gauche} variante="colonne" onReserver={() => setReserver(true)} />}</Box>}
        <Box sx={{ textAlign: "center", minWidth: 0 }}>
        <Typography component="h1" sx={{ fontSize: { xs: 24, md: 32 }, fontWeight: 600, color: C.heading, lineHeight: 1.25 }}>
          Les épreuves et corrigés{" "}
          <Box component="span" sx={{ color: C.primary }}>
            de votre université
          </Box>
        </Typography>
        <Typography color="text.secondary" sx={{ maxWidth: 620, mx: "auto", mt: 1.25 }}>
          Sujets de CC et de SN des années précédentes, classés par département et par matière. Accès libre, sans inscription.
        </Typography>
        <Paper
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            maj("q", q || null);
          }}
          sx={{ maxWidth: 700, mx: "auto", mt: 3, display: "flex", alignItems: "center", gap: 1, p: 1, pl: 2, boxShadow: SHADOW }}
        >
          <SearchRounded sx={{ color: C.muted }} />
          <InputBase value={q} onChange={(e) => setQ(e.target.value)} placeholder="Matière, code UE ou enseignant…" sx={{ flex: 1, fontSize: 16 }} inputProps={{ "aria-label": "Rechercher" }} />
          <Button type="submit" variant="contained" sx={{ minWidth: 0 }}>
            {mobile ? <SearchRounded /> : "Rechercher"}
          </Button>
        </Paper>
        {stats && (
          <Stack direction="row" justifyContent="center" gap={1.25} mt={2.25} sx={{ display: { xs: "none", md: "flex" } }}>
            {[
              [stats.epreuves, "épreuves"],
              [stats.corriges, "corrigés"],
              [ref?.departements.length ?? 0, "départements"],
              [annees.length, "années"],
            ].map(([n, l]) => (
              <Box key={l} sx={{ bgcolor: "#fff", borderRadius: 50, px: 1.75, py: 0.6, fontSize: 13, boxShadow: SHADOW }}>
                <b style={{ color: C.primary }}>{n}</b> {l}
              </Box>
            ))}
          </Stack>
        )}
        {!large && vitrine && (
          <Box sx={{ maxWidth: 700, mx: "auto", mt: 2 }}>
            <Carrousel pubs={vitrine.gauche} variante="bande" onReserver={() => setReserver(true)} />
          </Box>
        )}
        </Box>
        {large && <Box>{vitrine && <Carrousel pubs={vitrine.droite} variante="colonne" onReserver={() => setReserver(true)} />}</Box>}
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "280px minmax(0,1fr)" }, gap: 3, alignItems: "start", pb: 4 }}>
        {mobile ? (
          <SwipeableDrawer anchor="bottom" open={sheet} onOpen={() => setSheet(true)} onClose={() => setSheet(false)} PaperProps={{ sx: { borderRadius: "16px 16px 0 0", maxHeight: "85vh" } }}>
            {panneau}
          </SwipeableDrawer>
        ) : (
          <Card sx={{ position: "sticky", top: 88 }}>{panneau}</Card>
        )}

        <Card sx={{ containerType: "inline-size" }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1.5} sx={{ px: 3, py: 2 }}>
            <Typography variant="h6">
              {liste.isLoading ? "…" : `${total} épreuve${total > 1 ? "s" : ""}`}
            </Typography>
            {mobile ? (
              <Button variant="outlined" size="small" startIcon={<FilterAltOutlined />} onClick={() => setSheet(true)}>
                Filtres
                {nbActifs > 0 && <Badge badgeContent={nbActifs} color="primary" sx={{ ml: 1.5, "& .MuiBadge-badge": { position: "static", transform: "none" } }} />}
              </Button>
            ) : (
              <Box sx={{ width: 180 }}>{selectTri}</Box>
            )}
          </Stack>
          {liste.isLoading &&
            Array.from({ length: 5 }, (_, i) => (
              <Stack key={i} direction="row" gap={2} sx={{ px: 3, py: 2, borderTop: `1px solid ${C.borderLight}` }}>
                <Skeleton variant="rounded" width={44} height={52} />
                <Box flex={1}>
                  <Skeleton width="60%" />
                  <Skeleton width="40%" />
                </Box>
              </Stack>
            ))}
          {!liste.isLoading && items.length === 0 && (
            <Vide
              icon={<FindInPageOutlined />}
              titre={liste.isError ? "Impossible de charger les épreuves" : "Aucune épreuve trouvée"}
              texte={liste.isError ? "Vérifiez votre connexion." : "Élargissez les filtres, ou proposez ce sujet si vous l'avez."}
              action={
                <Button variant="outlined" size="small" startIcon={<AddRounded />} onClick={() => setProposer(true)}>
                  Proposer une épreuve
                </Button>
              }
            />
          )}
          {items.map((e, k) => (
            <Fragment key={e.id}>
              <ExamRow e={e} />
              {/* Mobile et tablette : le second carrousel s'insère après le 4ᵉ résultat (ou à la fin d'une liste courte). */}
              {!large && vitrine && (k === 3 || (k === items.length - 1 && items.length < 4)) && (
                <Box sx={{ px: { xs: 2, sm: 3 }, py: 1.75, borderTop: `1px solid ${C.borderLight}`, bgcolor: "rgba(105,108,255,.03)" }}>
                  <Carrousel pubs={vitrine.droite} variante="bande" onReserver={() => setReserver(true)} />
                </Box>
              )}
            </Fragment>
          ))}
          {liste.hasNextPage && (
            <Box sx={{ display: "flex", justifyContent: "center", p: 2, borderTop: `1px solid ${C.borderLight}` }}>
              <Button variant="outlined" onClick={() => liste.fetchNextPage()} disabled={liste.isFetchingNextPage}>
                Afficher plus ({total - items.length} restantes)
              </Button>
            </Box>
          )}
        </Card>
      </Box>

      <Fab color="primary" aria-label="Proposer une épreuve" onClick={() => setProposer(true)} sx={{ position: "fixed", right: { xs: 16, md: 24 }, bottom: { xs: 16, md: 24 }, width: 58, height: 58 }}>
        <AddRounded sx={{ fontSize: 32 }} />
      </Fab>
      <ReservationDialog key={faculteId ?? 0} ouvert={reserver} onClose={() => setReserver(false)} faculteId={faculteId} />
      <PropositionDialog ouvert={proposer} onClose={() => setProposer(false)} faculteId={faculteId} onEnvoye={toast} />
    </>
  );
}
