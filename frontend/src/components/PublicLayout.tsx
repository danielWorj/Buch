import CloudOffRounded from "@mui/icons-material/CloudOffRounded";
import GridViewRounded from "@mui/icons-material/GridViewRounded";
import LoginRounded from "@mui/icons-material/LoginRounded";
import { Alert, Box, Button, Container, Snackbar, Stack, Typography } from "@mui/material";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useEnLigne, useFaculteCourante, useVitrine } from "../hooks";
import { C } from "../theme";
import { Logo } from "./ui";
import { Ruban } from "./vitrine/Ruban";

const ToastCtx = createContext<(m: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <ToastCtx.Provider value={setMsg}>
      {children}
      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setMsg(null)} sx={{ color: "#fff" }}>
          {msg}
        </Alert>
      </Snackbar>
    </ToastCtx.Provider>
  );
}

export function BandeauHorsLigne() {
  const enLigne = useEnLigne();
  if (enLigne) return null;
  return (
    <Stack direction="row" gap={1} alignItems="center" justifyContent="center" sx={{ bgcolor: "#fff4d6", color: "#9a6b00", py: 0.75, px: 2, fontSize: 13 }}>
      <CloudOffRounded fontSize="small" />
      Hors ligne : vous consultez les épreuves déjà chargées. Vos envois partiront au retour du réseau.
    </Stack>
  );
}

export default function PublicLayout() {
  const { moi } = useAuth();
  const annonces = useVitrine(useFaculteCourante()).data?.annonces ?? [];
  const connexion = useLocation().pathname.startsWith("/connexion");
  return (
    <ToastProvider>
      <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Box component="header" sx={{ bgcolor: "#fff", boxShadow: `0 1px 0 ${C.borderLight}, 0 2px 6px rgba(67,89,113,.06)`, position: "sticky", top: 0, zIndex: 20 }}>
          <BandeauHorsLigne />
          <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", gap: 2, height: 68 }}>
            <Logo />
            <Box sx={{ flex: 1 }} />
            {moi ? (
              <Button variant="contained" component={Link} to="/admin" startIcon={<GridViewRounded />}>
                Mon espace
              </Button>
            ) : (
              <Button variant="contained" component={Link} to="/connexion" startIcon={<LoginRounded />}>
                Se connecter
              </Button>
            )}
          </Container>
          {!connexion && <Ruban annonces={annonces} />}
        </Box>
        <Container maxWidth="lg" component="main" sx={{ flex: 1 }}>
          <Outlet />
        </Container>
        <Container maxWidth="lg" component="footer" sx={{ py: 2.5, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
          <Typography variant="caption">© {new Date().getFullYear()} annalia — Annuaire des épreuves et corrigés</Typography>
          <Typography variant="caption">Contenus publiés avec l'accord des facultés</Typography>
        </Container>
      </Box>
    </ToastProvider>
  );
}
