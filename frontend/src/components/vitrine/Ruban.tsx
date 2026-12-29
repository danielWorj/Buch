import { keyframes } from "@emotion/react";
import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { Box, Dialog, IconButton, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useState } from "react";
import { C } from "../../theme";
import type { AnnoncePublique } from "../../types";
import { mediaUrl } from "./outils";

const defilement = keyframes`to { transform: translateX(-50%); }`;

/** Ruban d'annonces sous l'en-tête : défilement continu, pause au survol, ouverture au clic. */
export function Ruban({ annonces }: { annonces: AnnoncePublique[] }) {
  const [ouverte, setOuverte] = useState<AnnoncePublique | null>(null);
  if (!annonces.length) return null;
  const duree = Math.max(24, annonces.length * 10);

  // Le contenu est doublé : la piste glisse de la moitié de sa largeur et reboucle sans saut.
  const items = [...annonces, ...annonces].map((a, i) => (
    <Box
      key={`${a.id}-${i}`}
      component="button"
      className="annonce"
      aria-hidden={i >= annonces.length}
      tabIndex={i >= annonces.length ? -1 : 0}
      onClick={() => setOuverte(a)}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        px: { xs: 2.5, sm: 3.5 },
        border: 0,
        bgcolor: "transparent",
        font: "inherit",
        fontSize: { xs: 13, sm: 14 },
        fontWeight: 500,
        color: C.heading,
        whiteSpace: "nowrap",
        cursor: "pointer",
        position: "relative",
        "&:hover, &:focus-visible": { color: C.primary, outline: "none" },
      }}
    >
      <Box component="img" src={mediaUrl(a.image)} alt="" loading="lazy" sx={{ width: { xs: 26, sm: 30 }, height: { xs: 26, sm: 30 }, borderRadius: "7px", objectFit: "cover", flexShrink: 0 }} />
      {a.texte}
    </Box>
  ));

  return (
    <Box sx={{ display: "flex", height: { xs: 40, sm: 44 }, bgcolor: "#fff", borderTop: `1px solid ${C.borderLight}`, overflow: "hidden" }}>
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          pl: { xs: 2, sm: "max(24px, calc((100vw - 1200px) / 2 + 24px))" },
          pr: { xs: 1.5, sm: 2.25 },
          bgcolor: alpha(C.primary, 0.14),
          color: C.primary,
          fontSize: 13,
          fontWeight: 600,
          position: "relative",
          zIndex: 1,
          "&::after": {
            content: '""',
            position: "absolute",
            right: -14,
            top: 0,
            borderStyle: "solid",
            borderWidth: { xs: "20px 0 20px 14px", sm: "22px 0 22px 14px" },
            borderColor: `transparent transparent transparent ${alpha(C.primary, 0.14)}`,
          },
        }}
      >
        <CampaignOutlined fontSize="small" />
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
          Annonces
        </Box>
      </Box>
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          maskImage: "linear-gradient(90deg, transparent, #000 32px, #000 calc(100% - 32px), transparent)",
          "&:hover .piste, &:focus-within .piste": { animationPlayState: "paused" },
          "& .annonce + .annonce::before": { content: '""', position: "absolute", left: 0, width: 5, height: 5, borderRadius: "50%", bgcolor: C.border },
        }}
      >
        <Box
          className="piste"
          sx={{
            display: "flex",
            width: "max-content",
            height: "100%",
            animation: `${defilement} ${duree}s linear infinite`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}
        >
          {items}
        </Box>
      </Box>

      <Dialog open={!!ouverte} onClose={() => setOuverte(null)} maxWidth="xs" fullWidth>
        {ouverte && (
          <Box sx={{ position: "relative" }}>
            <IconButton onClick={() => setOuverte(null)} aria-label="Fermer" sx={{ position: "absolute", top: 8, right: 8, bgcolor: "rgba(255,255,255,.85)", "&:hover": { bgcolor: "#fff" } }}>
              <CloseRounded />
            </IconButton>
            <Box component="img" src={mediaUrl(ouverte.image)} alt="" sx={{ width: "100%", maxHeight: 320, objectFit: "cover", display: "block" }} />
            <Box sx={{ p: 2.5 }}>
              <Typography variant="overline" sx={{ color: C.primary }}>
                Annonce
              </Typography>
              <Typography sx={{ fontSize: 17, fontWeight: 600, color: C.heading }}>{ouverte.texte}</Typography>
            </Box>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
