import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import EditNoteRounded from "@mui/icons-material/EditNoteRounded";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import PersonOutlineRounded from "@mui/icons-material/PersonOutlineRounded";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import ViewCarouselOutlined from "@mui/icons-material/ViewCarouselOutlined";
import WhatsApp from "@mui/icons-material/WhatsApp";
import { Alert, Box, Checkbox, Chip, FormControlLabel, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, type ReactNode } from "react";
import { api } from "../../api";
import { C } from "../../theme";
import type { Cote, Disponibilites, FaculteCourte, Pub } from "../../types";
import { FileDrop } from "../FileDrop";
import { mediaUrl } from "./outils";

export interface PubSaisie {
  flyer: File[];
  titre: string;
  souscription: boolean;
  lien: string;
  contact_whatsapp: boolean;
  promoteur_nom: string;
  promoteur_whatsapp: string;
  facultes: number[];
  cote: Cote;
  rang: number | null;
  du: string;
  au: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const aujourdhui = () => iso(new Date());

export function pubVide(facultes: number[] = []): PubSaisie {
  const fin = new Date();
  fin.setDate(fin.getDate() + 30);
  return { flyer: [], titre: "", souscription: false, lien: "", contact_whatsapp: true, promoteur_nom: "", promoteur_whatsapp: "", facultes, cote: "gauche", rang: null, du: aujourdhui(), au: iso(fin) };
}

export function pubDepuis(p: Pub): PubSaisie {
  return {
    flyer: [],
    titre: p.titre,
    souscription: p.souscription,
    lien: p.lien ?? "",
    contact_whatsapp: p.contact_whatsapp,
    promoteur_nom: p.promoteur,
    promoteur_whatsapp: p.promoteur_whatsapp,
    facultes: p.facultes.map((f) => f.id),
    cote: p.cote,
    rang: p.rang,
    du: p.du,
    au: p.au,
  };
}

/** Premier problème bloquant, ou null si le formulaire est complet. */
export function problemePub(s: PubSaisie, flyerRequis: boolean): string | null {
  if (flyerRequis && !s.flyer.length) return "Ajoutez votre flyer.";
  if (s.titre.trim().length < 3) return "Indiquez le titre de la publicité.";
  if (!s.souscription && !s.contact_whatsapp) return "Choisissez au moins un objectif.";
  if (s.souscription && !/^https?:\/\/\S+\.\S+/.test(s.lien.trim())) return "Indiquez le lien d'inscription (https://…).";
  if (!s.du || !s.au || s.au < s.du) return "Vérifiez la période de diffusion.";
  if (!s.facultes.length) return "Choisissez au moins une faculté.";
  if (!s.rang) return "Choisissez la slide.";
  if (s.promoteur_nom.trim().length < 2) return "Indiquez le nom du promoteur.";
  if (s.promoteur_whatsapp.replace(/\D/g, "").length < 8) return "Indiquez un numéro WhatsApp valide.";
  return null;
}

export function formDataPub(s: PubSaisie): FormData {
  const fd = new FormData();
  if (s.flyer[0]) fd.set("flyer", s.flyer[0]);
  fd.set("titre", s.titre.trim());
  fd.set("souscription", String(s.souscription));
  if (s.souscription) fd.set("lien", s.lien.trim());
  fd.set("contact_whatsapp", String(s.contact_whatsapp));
  fd.set("promoteur_nom", s.promoteur_nom.trim());
  fd.set("promoteur_whatsapp", s.promoteur_whatsapp);
  s.facultes.forEach((f) => fd.append("facultes", String(f)));
  fd.set("cote", s.cote);
  fd.set("rang", String(s.rang));
  fd.set("du", s.du);
  fd.set("au", s.au);
  return fd;
}

function Section({ icone, titre, children, aide }: { icone: ReactNode; titre: string; children: ReactNode; aide?: string }) {
  return (
    <Box>
      <Stack direction="row" alignItems="center" gap={1} mb={1.25} sx={{ color: C.heading, "& svg": { fontSize: 20, color: C.primary } }}>
        {icone}
        <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{titre}</Typography>
      </Stack>
      {aide && (
        <Typography variant="caption" component="p" sx={{ mt: -0.75, mb: 1.25 }}>
          {aide}
        </Typography>
      )}
      <Stack gap={1.5}>{children}</Stack>
    </Box>
  );
}

function CaseObjectif({ coche, onChange, icone, titre, texte }: { coche: boolean; onChange: (v: boolean) => void; icone: ReactNode; titre: string; texte: string }) {
  return (
    <Box
      component="label"
      sx={{ flex: 1, display: "flex", gap: 1, alignItems: "flex-start", p: 1.25, borderRadius: 2, cursor: "pointer", border: `1.5px solid ${coche ? C.primary : C.border}`, bgcolor: coche ? alpha(C.primary, 0.06) : "#fff", transition: ".15s" }}
    >
      <Checkbox checked={coche} onChange={(e) => onChange(e.target.checked)} sx={{ p: 0.25 }} />
      <Box>
        <Stack direction="row" gap={0.75} alignItems="center" sx={{ fontWeight: 600, color: C.heading, fontSize: 14, "& svg": { fontSize: 18 } }}>
          {icone}
          {titre}
        </Stack>
        <Typography variant="caption">{texte}</Typography>
      </Box>
    </Box>
  );
}

const prix = (n: number) => `${n.toLocaleString("fr-FR")} F`;

/**
 * Champs d'une publicité : flyer, infos, objectif, période, facultés ciblées, emplacement (côté + slide), promoteur.
 * Utilisé par la réservation publique et par l'espace d'administration.
 */
export function PubChamps({
  valeur,
  onChange,
  facultes,
  dispoUrl,
  sautId,
  flyerActuel,
  facultesFixes,
  passeAutorise,
}: {
  valeur: PubSaisie;
  onChange: (s: PubSaisie) => void;
  facultes: FaculteCourte[];
  dispoUrl: string;
  sautId?: number;
  flyerActuel?: string;
  facultesFixes?: boolean;
  passeAutorise?: boolean;
}) {
  const s = valeur;
  const maj = (p: Partial<PubSaisie>) => onChange({ ...s, ...p });
  const periodeOk = !!s.du && !!s.au && s.au >= s.du;
  const dispo = useQuery({
    queryKey: ["dispo", dispoUrl, s.facultes, s.du, s.au, sautId],
    queryFn: () => api<Disponibilites>(dispoUrl, { params: { facultes: s.facultes.join(","), du: s.du, au: s.au, sauf_id: sautId } }),
    enabled: periodeOk && s.facultes.length > 0,
    networkMode: "online",
    staleTime: 15_000,
  }).data;
  const rangs = dispo?.[s.cote];
  const apercu = useMemo(() => (s.flyer[0] ? URL.createObjectURL(s.flyer[0]) : flyerActuel ? mediaUrl(flyerActuel, true) : null), [s.flyer, flyerActuel]);
  useEffect(() => () => void (s.flyer[0] && apercu && URL.revokeObjectURL(apercu)), [apercu, s.flyer]);

  // Une slide devenue indisponible (autre période, autres facultés) est désélectionnée.
  useEffect(() => {
    if (s.rang && rangs && !rangs.find((r) => r.rang === s.rang)?.libre) onChange({ ...s, rang: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangs]);

  const choisies = facultes.filter((f) => s.facultes.includes(f.id));
  const jours = periodeOk ? Math.round((Date.parse(s.au) - Date.parse(s.du)) / 86_400_000) + 1 : 0;
  const choix = rangs?.find((r) => r.rang === s.rang);

  return (
    <Stack gap={3}>
      <Section icone={<ImageOutlined />} titre="Le flyer" aide="Votre affiche telle quelle, avec votre logo. Format portrait (4:5) conseillé.">
        <Stack direction="row" gap={2} alignItems="stretch">
          {apercu && <Box component="img" src={apercu} alt="Aperçu du flyer" sx={{ width: 96, aspectRatio: "4 / 5", objectFit: "cover", objectPosition: "top", borderRadius: 1.5, boxShadow: "0 2px 6px rgba(67,89,113,.2)", flexShrink: 0 }} />}
          <Box flex={1}>
            <FileDrop image compact files={s.flyer} onChange={(f) => maj({ flyer: f })} label={flyerActuel ? "Remplacer le flyer" : "Déposez votre flyer"} />
          </Box>
        </Stack>
      </Section>

      <Section icone={<EditNoteRounded />} titre="La publicité">
        <TextField size="small" label="Titre *" value={s.titre} onChange={(e) => maj({ titre: e.target.value })} inputProps={{ maxLength: 120 }} placeholder="Ex. Prépa concours ENSP 2027" />
        <Typography variant="body2" sx={{ fontWeight: 600, color: C.heading, mb: -0.5 }}>
          Objectif attendu *
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.25}>
          <CaseObjectif coche={s.souscription} onChange={(v) => maj({ souscription: v })} icone={<EditNoteRounded />} titre="Souscriptions" texte="Bouton « Souscrire » vers votre page d'inscription." />
          <CaseObjectif coche={s.contact_whatsapp} onChange={(v) => maj({ contact_whatsapp: v })} icone={<WhatsApp />} titre="Messages WhatsApp" texte="Bouton « Contacter » qui ouvre une discussion avec vous." />
        </Stack>
        {s.souscription && <TextField size="small" label="Lien d'inscription *" value={s.lien} onChange={(e) => maj({ lien: e.target.value })} placeholder="https://" />}
      </Section>

      <Section icone={<CalendarMonthOutlined />} titre="Période de diffusion">
        <Stack direction="row" gap={2}>
          <TextField size="small" type="date" label="Début *" value={s.du} onChange={(e) => maj({ du: e.target.value })} InputLabelProps={{ shrink: true }} inputProps={{ min: passeAutorise ? undefined : aujourdhui() }} fullWidth />
          <TextField size="small" type="date" label="Fin *" value={s.au} onChange={(e) => maj({ au: e.target.value })} InputLabelProps={{ shrink: true }} inputProps={{ min: s.du }} fullWidth error={!!s.au && s.au < s.du} />
        </Stack>
        {jours > 0 && (
          <Typography variant="caption" sx={{ mt: -0.75 }}>
            {jours} jour{jours > 1 ? "s" : ""} de diffusion
          </Typography>
        )}
      </Section>

      <Section icone={<SchoolOutlined />} titre={facultesFixes ? "Faculté" : "Facultés ciblées *"}>
        {!facultesFixes && (
          <Box sx={{ border: `1px solid ${C.border}`, borderRadius: 1.5, maxHeight: 190, overflowY: "auto", px: 1.5, py: 0.5 }}>
            {facultes.length > 1 && (
              <FormControlLabel
                label={<b>Toutes les facultés</b>}
                control={<Checkbox size="small" checked={s.facultes.length === facultes.length} indeterminate={s.facultes.length > 0 && s.facultes.length < facultes.length} onChange={(e) => maj({ facultes: e.target.checked ? facultes.map((f) => f.id) : [] })} />}
                sx={{ display: "flex", borderBottom: `1px solid ${C.borderLight}` }}
              />
            )}
            {facultes.map((f) => (
              <FormControlLabel
                key={f.id}
                sx={{ display: "flex" }}
                label={
                  <span>
                    {f.nom} <span style={{ color: C.muted }}>({f.sigle})</span>
                  </span>
                }
                control={<Checkbox size="small" checked={s.facultes.includes(f.id)} onChange={(e) => maj({ facultes: e.target.checked ? [...s.facultes, f.id] : s.facultes.filter((x) => x !== f.id) })} />}
              />
            ))}
          </Box>
        )}
        {choisies.length > 0 && (
          <Box>
            {!facultesFixes && (
              <Typography variant="caption" component="div" mb={0.75}>
                {choisies.length} faculté{choisies.length > 1 ? "s" : ""} sélectionnée{choisies.length > 1 ? "s" : ""} :
              </Typography>
            )}
            <Stack direction="row" gap={0.75} flexWrap="wrap">
              {choisies.map((f) => (
                <Chip key={f.id} size="small" color="primary" variant="outlined" label={f.nom} onDelete={facultesFixes ? undefined : () => maj({ facultes: s.facultes.filter((x) => x !== f.id) })} />
              ))}
            </Stack>
          </Box>
        )}
      </Section>

      <Section icone={<ViewCarouselOutlined />} titre="Emplacement *" aide="Chaque côté est un carrousel de 4 slides qui tournent toutes les 5 secondes ; la slide 1 s'affiche en premier.">
        <ToggleButtonGroup exclusive fullWidth size="small" color="primary" value={s.cote} onChange={(_, v) => v && maj({ cote: v, rang: null })}>
          <ToggleButton value="gauche">À gauche de la recherche</ToggleButton>
          <ToggleButton value="droite">À droite de la recherche</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" sx={{ mt: -0.75 }}>
          Sur mobile : {s.cote === "gauche" ? "en haut de la page, sous la recherche" : "dans la liste, après le 4ᵉ résultat"}.
        </Typography>
        {!rangs ? (
          <Alert severity="info" sx={{ py: 0.25 }}>
            Choisissez la période et les facultés pour voir les slides disponibles.
          </Alert>
        ) : (
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1 }}>
            {rangs.map((r) => {
              const on = s.rang === r.rang;
              const tuile = (
                <Box
                  component="button"
                  type="button"
                  disabled={!r.libre}
                  onClick={() => maj({ rang: r.rang })}
                  sx={{
                    width: "100%",
                    font: "inherit",
                    p: 1.25,
                    borderRadius: 2,
                    cursor: r.libre ? "pointer" : "not-allowed",
                    border: `1.5px solid ${on ? C.primary : C.border}`,
                    bgcolor: on ? C.primary : r.libre ? "#fff" : C.borderLight,
                    color: on ? "#fff" : r.libre ? C.heading : C.muted,
                    textAlign: "center",
                    transition: ".15s",
                    "&:hover:enabled": { borderColor: C.primary },
                  }}
                >
                  <Box sx={{ fontWeight: 700, fontSize: 15 }}>Slide {r.rang}</Box>
                  <Box sx={{ fontSize: 11.5, opacity: 0.9 }}>{!r.libre ? "Réservée" : r.prix_jour ? `${prix(r.prix_jour)}/jour` : "Gratuit"}</Box>
                </Box>
              );
              return r.libre ? (
                <Box key={r.rang}>{tuile}</Box>
              ) : (
                <Tooltip key={r.rang} title={`Déjà réservée sur cette période (${r.pris_dans.join(", ")})`}>
                  <Box>{tuile}</Box>
                </Tooltip>
              );
            })}
          </Box>
        )}
        {dispo &&
          (dispo.gratuit ? (
            <Alert icon={<CheckCircleRounded />} severity="success" sx={{ py: 0.25 }}>
              Gratuit : offre de lancement.
            </Alert>
          ) : (
            choix && (
              <Alert severity="info" sx={{ py: 0.25 }}>
                Tarif : {prix(choix.prix_jour)} par jour, soit <b>{prix(choix.prix_jour * jours)}</b> pour {jours} jours.
              </Alert>
            )
          ))}
      </Section>

      <Section icone={<PersonOutlineRounded />} titre="Le promoteur">
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
          <TextField size="small" fullWidth label="Nom ou structure *" value={s.promoteur_nom} onChange={(e) => maj({ promoteur_nom: e.target.value })} inputProps={{ maxLength: 150 }} />
          <TextField
            size="small"
            fullWidth
            label="Numéro WhatsApp *"
            value={s.promoteur_whatsapp}
            onChange={(e) => maj({ promoteur_whatsapp: e.target.value })}
            placeholder="Ex. 693 23 99 20"
            inputProps={{ inputMode: "tel" }}
            InputProps={{ startAdornment: <WhatsApp sx={{ color: "#25d366", mr: 1, fontSize: 20 }} /> }}
            helperText="La confirmation de publication est envoyée sur ce numéro."
          />
        </Stack>
      </Section>
    </Stack>
  );
}
