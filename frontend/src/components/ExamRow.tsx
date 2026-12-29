import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import LayersOutlined from "@mui/icons-material/LayersOutlined";
import PersonOutline from "@mui/icons-material/PersonOutline";
import PictureAsPdfRounded from "@mui/icons-material/PictureAsPdfRounded";
import ApartmentOutlined from "@mui/icons-material/ApartmentOutlined";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { fichierUrl } from "../api";
import { C, tint } from "../theme";
import type { Epreuve } from "../types";
import { CorrigeBadge, TypeBadge } from "./ui";

/**
 * Ligne d'épreuve. Elle s'adapte à la largeur de la liste (container query), pas à celle de l'écran :
 * quand la place manque, les badges passent sous le titre.
 */
export function ExamRow({ e }: { e: Epreuve }) {
  const nav = useNavigate();
  const couleur = e.type === "CC" ? C.primary : "#d18d00";
  return (
    <Box
      onClick={() => nav(`/epreuves/${e.id}`)}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 2,
        px: 3,
        py: 2,
        borderTop: `1px solid ${C.borderLight}`,
        cursor: "pointer",
        "&:hover": { bgcolor: "#fafafc" },
        "@container (max-width: 680px)": {
          flexWrap: "wrap",
          px: 2,
          rowGap: 0.5,
          "& .right": { width: "100%", justifyContent: "flex-start", pl: "60px" },
          "& .right .dl": { ml: "auto" },
        },
        "@container (max-width: 420px)": { "& .opt": { display: "none" }, "& .t": { whiteSpace: "normal" } },
      }}
    >
      <Box sx={{ ...tint(couleur), width: 44, height: 52, borderRadius: 1, display: "grid", placeItems: "center", position: "relative", flexShrink: 0 }}>
        <PictureAsPdfRounded />
        <Box
          component="span"
          sx={{ position: "absolute", bottom: -6, fontSize: 10, fontWeight: 700, bgcolor: "#fff", borderRadius: "3px", px: 0.5, boxShadow: "0 1px 3px rgba(0,0,0,.12)" }}
        >
          {e.type}
        </Box>
      </Box>
      <Box sx={{ flex: "1 1 calc(100% - 64px)", minWidth: 0 }}>
        <Typography className="t" sx={{ fontWeight: 600, color: C.heading, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {e.matiere.code} — {e.matiere.intitule}
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1.75, rowGap: 0.25, fontSize: 13, color: C.muted, mt: 0.25, "& span": { display: "inline-flex", alignItems: "center", gap: 0.5, whiteSpace: "nowrap" }, "& svg": { fontSize: 15 } }}>
          <span>
            <CalendarMonthOutlined />
            {e.annee}
          </span>
          <span className="opt">
            <ApartmentOutlined />
            {e.departement.nom}
          </span>
          <span>
            <LayersOutlined />
            {e.niveau.code}
            {e.matiere.semestre ? ` · ${e.matiere.semestre}` : ""}
          </span>
          {e.enseignant && (
            <span className="opt">
              <PersonOutline />
              {e.enseignant.nom}
            </span>
          )}
        </Box>
      </Box>
      <Box className="right" sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", justifyContent: "flex-end", flexShrink: 0 }}>
        <TypeBadge type={e.type} />
        <CorrigeBadge corrige={e.corrige} />
        <Tooltip title="Télécharger le sujet">
          <IconButton
            className="dl"
            size="small"
            color="primary"
            component="a"
            href={fichierUrl(e.fichier.id, true)}
            onClick={(ev) => ev.stopPropagation()}
            aria-label="Télécharger le sujet"
          >
            <DownloadRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
