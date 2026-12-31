import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import EditNoteRounded from "@mui/icons-material/EditNoteRounded";
import OpenInFullRounded from "@mui/icons-material/OpenInFullRounded";
import WhatsApp from "@mui/icons-material/WhatsApp";
import { Box, Button, Card, Dialog, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { C, SHADOW } from "../../theme";
import type { PubPublique } from "../../types";
import { compterVue, mediaUrl, ouvrirSouscription, ouvrirWhatsapp } from "./outils";

export const DUREE_SLIDE = 5000;
const VERT_WHATSAPP = "#25d366";

/** Boutons d'action : Souscrire, Contacter (WhatsApp), ou les deux. */
export function ActionsPub({ p, grand, plein }: { p: PubPublique; grand?: boolean; plein?: boolean }) {
  const taille = grand ? "medium" : "small";
  const sous = p.souscription && p.lien;
  if (sous && p.whatsapp)
    return (
      <Stack direction="row" gap={0.75} alignItems="center">
        <Button size={taille} fullWidth={plein} variant="contained" startIcon={<EditNoteRounded />} onClick={() => ouvrirSouscription(p)}>
          Souscrire
        </Button>
        <Tooltip title="Contacter sur WhatsApp">
          <IconButton size={taille} onClick={() => ouvrirWhatsapp(p)} aria-label="Contacter sur WhatsApp" sx={{ bgcolor: VERT_WHATSAPP, color: "#fff", "&:hover": { bgcolor: "#1ebe5a" } }}>
            <WhatsApp fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    );
  if (sous)
    return (
      <Button size={taille} fullWidth={plein} variant="contained" startIcon={<EditNoteRounded />} onClick={() => ouvrirSouscription(p)}>
        Souscrire
      </Button>
    );
  return (
    <Button size={taille} fullWidth={plein} variant="contained" startIcon={<WhatsApp />} onClick={() => ouvrirWhatsapp(p)}>
      Contacter
    </Button>
  );
}

const Sponsorise = () => (
  <Typography component="span" sx={{ fontSize: 10, fontWeight: 600, letterSpacing: ".4px", textTransform: "uppercase", color: C.muted }}>
    Sponsorisé
  </Typography>
);

/**
 * Carrousel d'un emplacement publicitaire.
 * - `colonne` : à gauche ou à droite de la recherche (PC), affiche entière au format 4:5.
 * - `bande` : mobile et tablette, haut de l'affiche (logo et titre), plein écran au toucher.
 * Les slides tournent toutes les 5 s avec un fondu, et s'arrêtent au survol.
 */
export function Carrousel({ pubs, variante, onReserver }: { pubs: PubPublique[]; variante: "colonne" | "bande"; onReserver: () => void }) {
  const [i, setI] = useState(0);
  const [pause, setPause] = useState(false);
  const [zoom, setZoom] = useState<PubPublique | null>(null);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const n = pubs.length;
  const index = n ? i % n : 0;
  const cur = pubs[index];

  // Minuteur relancé à chaque changement de slide : un passage manuel redonne 5 s pleines à la suivante.
  useEffect(() => {
    if (n < 2 || pause || zoom || !visible) return;
    const t = setTimeout(() => setI((x) => x + 1), DUREE_SLIDE);
    return () => clearTimeout(t);
  }, [n, pause, zoom, visible, i]);

  const aller = (pas: number) => setI((x) => (((x % n) + pas) % n + n) % n);
  // Balayage horizontal sur écran tactile
  const debutToucher = useRef<number | null>(null);

  // Une vue n'est comptée que si l'emplacement est réellement à l'écran.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [n]);
  useEffect(() => {
    if (cur && visible) compterVue(cur.id);
  }, [cur, visible]);

  const colonne = variante === "colonne";
  const reserver = (
    <Button size="small" startIcon={<CampaignOutlined />} onClick={onReserver} sx={{ alignSelf: "center", mt: 0.75, fontSize: 12.5, color: C.muted, "&:hover": { color: C.primary } }}>
      Réserver cet espace
    </Button>
  );

  if (!n)
    return (
      <Box
        component="button"
        onClick={onReserver}
        sx={{
          width: "100%",
          border: `2px dashed ${C.border}`,
          borderRadius: 2,
          bgcolor: "rgba(255,255,255,.6)",
          font: "inherit",
          color: C.body,
          cursor: "pointer",
          display: "flex",
          flexDirection: colonne ? "column" : "row",
          alignItems: "center",
          justifyContent: "center",
          gap: colonne ? 1 : 1.5,
          textAlign: colonne ? "center" : "left",
          p: colonne ? 2.5 : 2,
          aspectRatio: colonne ? "4 / 5" : undefined,
          transition: ".15s",
          "&:hover": { borderColor: C.primary, color: C.primary },
        }}
      >
        <CampaignOutlined sx={{ fontSize: colonne ? 40 : 32, color: C.primary }} />
        <Box>
          <Typography sx={{ fontWeight: 600, color: C.heading, fontSize: 14 }}>Votre publicité ici</Typography>
          <Typography variant="caption" component="div">
            Touchez les étudiants de la faculté. Réserver l'espace →
          </Typography>
        </Box>
      </Box>
    );

  return (
    <Stack>
      <Card
        ref={ref}
        onMouseEnter={() => setPause(true)}
        onMouseLeave={() => setPause(false)}
        onFocus={() => setPause(true)}
        onBlur={() => setPause(false)}
        onKeyDown={(e) => {
          if (n < 2) return;
          if (e.key === "ArrowLeft") aller(-1);
          if (e.key === "ArrowRight") aller(1);
        }}
        sx={{
          overflow: "hidden",
          boxShadow: SHADOW,
          textAlign: "left",
          // Flèches visibles au survol (souris) ou en permanence sur écran tactile
          "&:hover .fleche, &:focus-within .fleche": { opacity: 1 },
          "@media (hover: none)": { "& .fleche": { opacity: 0.9 } },
        }}
        aria-roledescription="carrousel"
        aria-label="Publicités"
      >
        <Box sx={{ position: "relative", aspectRatio: colonne ? "4 / 5" : undefined, height: colonne ? undefined : 190, bgcolor: C.borderLight, cursor: "zoom-in" }}
          onClick={() => setZoom(cur)}
          onTouchStart={(e) => (debutToucher.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const d = debutToucher.current === null ? 0 : e.changedTouches[0].clientX - debutToucher.current;
            debutToucher.current = null;
            if (n > 1 && Math.abs(d) > 40) aller(d < 0 ? 1 : -1);
          }}
        >
          {pubs.map((p, k) => (
            <Box
              key={p.id}
              component="img"
              src={mediaUrl(p.flyer)}
              alt={`Publicité : ${p.titre}`}
              loading={k === 0 ? "eager" : "lazy"}
              aria-hidden={k !== index}
              sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", opacity: k === index ? 1 : 0, transition: "opacity .8s ease" }}
            />
          ))}
          {!colonne && (
            <Box title="Voir l'affiche" sx={{ position: "absolute", right: 8, bottom: 8, width: 28, height: 28, bgcolor: "rgba(0,0,0,.45)", color: "#fff", borderRadius: "50%", display: "grid", placeItems: "center", pointerEvents: "none" }}>
              <OpenInFullRounded sx={{ fontSize: 15 }} />
            </Box>
          )}
          {n > 1 &&
            ([-1, 1] as const).map((pas) => (
              <IconButton
                key={pas}
                className="fleche"
                size="small"
                aria-label={pas < 0 ? "Publicité précédente" : "Publicité suivante"}
                onClick={(e) => {
                  e.stopPropagation();
                  aller(pas);
                }}
                sx={{
                  position: "absolute",
                  top: "50%",
                  transform: "translateY(-50%)",
                  [pas < 0 ? "left" : "right"]: 6,
                  width: 30,
                  height: 30,
                  bgcolor: "rgba(255,255,255,.88)",
                  color: C.heading,
                  boxShadow: "0 1px 4px rgba(0,0,0,.25)",
                  opacity: 0,
                  transition: "opacity .2s, background-color .2s",
                  "&:hover": { bgcolor: "#fff" },
                  "&:focus-visible": { opacity: 1 },
                }}
              >
                {pas < 0 ? <ChevronLeftRounded fontSize="small" /> : <ChevronRightRounded fontSize="small" />}
              </IconButton>
            ))}
          {n > 1 && (
            <Stack direction="row" gap={0.6} sx={{ position: "absolute", left: 0, right: 0, bottom: colonne ? 8 : undefined, top: colonne ? undefined : 10, justifyContent: "center" }}>
              {pubs.map((p, k) => (
                <Box
                  key={p.id}
                  component="button"
                  aria-label={`Publicité ${k + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setI(k);
                  }}
                  sx={{ width: k === index ? 18 : 7, height: 7, p: 0, border: 0, borderRadius: 4, bgcolor: k === index ? "#fff" : "rgba(255,255,255,.6)", boxShadow: "0 0 3px rgba(0,0,0,.35)", cursor: "pointer", transition: "width .3s" }}
                />
              ))}
            </Stack>
          )}
        </Box>
        {colonne ? (
          <Stack gap={0.5} sx={{ px: 1.25, pt: 1, pb: 0.75 }}>
            <ActionsPub p={cur} plein />
            <Box textAlign="center">
              <Sponsorise />
            </Box>
          </Stack>
        ) : (
          <Stack direction="row" alignItems="center" gap={1.25} sx={{ px: 1.5, py: 1.1 }}>
            <Box flex={1} minWidth={0}>
              <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: C.heading }}>
                {cur.promoteur}
              </Typography>
              <Sponsorise />
            </Box>
            <ActionsPub p={cur} />
          </Stack>
        )}
      </Card>
      {reserver}

      <Dialog open={!!zoom} onClose={() => setZoom(null)} PaperProps={{ sx: { bgcolor: "transparent", boxShadow: "none", m: 1.5, alignItems: "center", overflow: "visible" } }}>
        {zoom && (
          <>
            <IconButton onClick={() => setZoom(null)} aria-label="Fermer" sx={{ position: "fixed", top: 12, right: 12, color: "#fff", bgcolor: "rgba(255,255,255,.15)", "&:hover": { bgcolor: "rgba(255,255,255,.25)" } }}>
              <CloseRounded />
            </IconButton>
            <Box component="img" src={mediaUrl(zoom.flyer)} alt={`Publicité : ${zoom.titre}`} sx={{ maxWidth: "min(520px, 100%)", maxHeight: "calc(100vh - 130px)", borderRadius: 2, boxShadow: "0 10px 40px rgba(0,0,0,.4)", display: "block" }} />
            <Box sx={{ mt: 1.75 }}>
              <ActionsPub p={zoom} grand />
            </Box>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
