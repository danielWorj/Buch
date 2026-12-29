import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import KeyRounded from "@mui/icons-material/KeyRounded";
import { Alert, Box, Button, Card, CardContent, InputAdornment, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { Logo } from "../../components/ui";
import { useTitre } from "../../hooks";

export default function Login() {
  useTitre("Connexion");
  const { moi, connecter } = useAuth();
  const nav = useNavigate();
  const retour = (useLocation().state as { retour?: string } | null)?.retour ?? "/admin";
  const [matricule, setMatricule] = useState("");
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  if (moi) return <Navigate to={retour} replace />;

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await connecter(matricule.trim(), code.trim());
      nav(retour, { replace: true });
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", px: 2, py: 3, background: "radial-gradient(circle at 10% 10%, rgba(105,108,255,.12), transparent 40%), radial-gradient(circle at 90% 90%, rgba(3,195,236,.1), transparent 40%)" }}>
      <Box sx={{ width: "100%", maxWidth: 440 }}>
        <Button component={Link} to="/" size="small" startIcon={<ChevronLeftRounded />} sx={{ mb: 1, px: 0.5 }}>
          Retour à l'annuaire
        </Button>
        <Card>
          <CardContent component="form" onSubmit={soumettre} sx={{ p: { xs: 3, sm: 4.5 } }}>
            <Box sx={{ display: "flex", justifyContent: "center", mb: 3 }}>
              <Logo />
            </Box>
            <Typography variant="h5" sx={{ fontSize: 20 }}>
              Connexion 👋
            </Typography>
            <Typography color="text.secondary" mb={3}>
              Espace des délégués et des administrateurs.
            </Typography>
            <TextField label="Matricule" value={matricule} onChange={(e) => setMatricule(e.target.value)} fullWidth autoComplete="username" sx={{ mb: 2 }} autoFocus />
            <TextField
              label="Code de connexion"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              fullWidth
              type="password"
              autoComplete="current-password"
              placeholder="Ex. FS-7KQ4-M9TZ"
              helperText="Code fourni par votre établissement à la création du compte."
              InputProps={{ startAdornment: <InputAdornment position="start"><KeyRounded fontSize="small" /></InputAdornment> }}
              sx={{ mb: 2.5 }}
            />
            {erreur && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {erreur}
              </Alert>
            )}
            <Button type="submit" variant="contained" fullWidth size="large" disabled={envoi || !matricule || !code}>
              {envoi ? "Connexion…" : "Se connecter"}
            </Button>
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
