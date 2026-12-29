import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import CloudUploadOutlined from "@mui/icons-material/CloudUploadOutlined";
import { Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useRef, useState } from "react";
import { C } from "../theme";
import { taille } from "./ui";

/** Zone de dépôt : un PDF, ou plusieurs photos (assemblées en un seul PDF par le serveur). */
/** `image` : une seule image (flyer, image d'annonce). */
export function FileDrop({ files, onChange, label, erreur, compact, image, aide }: { files: File[]; onChange: (f: File[]) => void; label: string; erreur?: boolean; compact?: boolean; image?: boolean; aide?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const ok = files.length > 0;
  const couleur = erreur ? C.error : ok ? "#5bb42b" : survol ? C.primary : C.border;
  return (
    <Box
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        onChange(Array.from(e.dataTransfer.files).slice(0, image ? 1 : undefined));
      }}
      sx={{
        border: `2px ${ok ? "solid" : "dashed"} ${couleur}`,
        bgcolor: ok ? alpha("#71dd37", 0.12) : survol ? alpha(C.primary, 0.08) : "transparent",
        borderRadius: 2,
        p: compact ? 2 : 3.5,
        textAlign: "center",
        cursor: "pointer",
        transition: ".15s",
        "&:hover": { borderColor: ok ? couleur : C.primary },
      }}
    >
      <input
        ref={input}
        type="file"
        hidden
        multiple={!image}
        accept={image ? "image/jpeg,image/png,image/webp" : "application/pdf,image/jpeg,image/png,image/webp"}
        capture={undefined}
        onChange={(e) => onChange(Array.from(e.target.files ?? []))}
      />
      {ok ? (
        <>
          <CheckCircleRounded sx={{ color: "#5bb42b", fontSize: 32 }} />
          <Typography variant="body2" sx={{ fontWeight: 600, color: C.heading }}>
            {files.length === 1 || image ? files[0].name : `${files.length} photos (assemblées en un seul PDF)`}
          </Typography>
          <Typography variant="caption">
            {taille(files.reduce((s, f) => s + f.size, 0))} · cliquer pour remplacer
          </Typography>
        </>
      ) : (
        <>
          <CloudUploadOutlined sx={{ color: C.primary, fontSize: compact ? 32 : 44 }} />
          <Typography variant="body2" sx={{ fontWeight: 600, color: C.heading }}>
            {label}
          </Typography>
          <Typography variant="caption">{aide ?? (image ? "Image JPG, PNG ou WEBP · 5 Mo max" : "Un PDF, ou une photo par page (JPG, PNG) · 10 Mo max par fichier")}</Typography>
        </>
      )}
    </Box>
  );
}
