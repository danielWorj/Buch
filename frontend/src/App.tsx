import { Box, CircularProgress } from "@mui/material";
import { lazy, Suspense, type ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import PublicLayout from "./components/PublicLayout";
import Annuaire from "./pages/public/Annuaire";
import EpreuvePage from "./pages/public/EpreuvePage";
import Login from "./pages/public/Login";
import type { Role } from "./types";

// L'espace d'administration est chargé à part : l'annuaire public reste léger.
const AdminLayout = lazy(() => import("./components/AdminLayout"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const Epreuves = lazy(() => import("./pages/admin/Epreuves"));
const Depot = lazy(() => import("./pages/admin/Depot"));
const Propositions = lazy(() => import("./pages/admin/Propositions"));
const Signalements = lazy(() => import("./pages/admin/Signalements"));
const Referentiel = lazy(() => import("./pages/admin/Referentiel"));
const Comptes = lazy(() => import("./pages/admin/Comptes"));
const Facultes = lazy(() => import("./pages/superadmin/Facultes"));
const Vitrine = lazy(() => import("./pages/admin/Vitrine"));

const Chargement = () => (
  <Box sx={{ display: "grid", placeItems: "center", minHeight: "50vh" }}>
    <CircularProgress />
  </Box>
);

/** Restreint une page à certains rôles ; les autres reviennent au tableau de bord. */
function Pour({ roles, children }: { roles: Role[]; children: ReactElement }) {
  const { moi } = useAuth();
  if (moi && !roles.includes(moi.role)) return <Navigate to="/admin" replace />;
  return children;
}

const ADMINS: Role[] = ["admin", "superadmin"];

export default function App() {
  return (
    <Suspense fallback={<Chargement />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Annuaire />} />
          <Route path="epreuves/:id" element={<EpreuvePage />} />
          <Route path="connexion" element={<Login />} />
        </Route>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="epreuves" element={<Epreuves />} />
          <Route path="depot" element={<Depot />} />
          <Route path="propositions" element={<Propositions />} />
          <Route path="signalements" element={<Signalements />} />
          <Route path="referentiel" element={<Pour roles={ADMINS}><Referentiel /></Pour>} />
          <Route path="delegues" element={<Pour roles={ADMINS}><Comptes key="delegue" role="delegue" /></Pour>} />
          <Route path="admins" element={<Pour roles={["superadmin"]}><Comptes key="admin" role="admin" /></Pour>} />
          <Route path="vitrine" element={<Pour roles={ADMINS}><Vitrine /></Pour>} />
          <Route path="facultes" element={<Pour roles={["superadmin"]}><Facultes /></Pour>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
