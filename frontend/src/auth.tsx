import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, setFaculteActive } from "./api";
import type { Moi } from "./types";

interface AuthValue {
  moi: Moi | null;
  chargement: boolean;
  connecter: (matricule: string, code: string) => Promise<Moi>;
  deconnecter: () => Promise<void>;
  /** Faculté administrée : celle du compte, ou celle choisie par le super admin. */
  faculteId: number | null;
  choisirFaculte: (id: number | null) => void;
}

const Ctx = createContext<AuthValue | null>(null);
const CLE_FACULTE = "annalia.superadmin.faculte";

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      try {
        return await api<Moi>("/api/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
    meta: { persist: false },
  });
  const moi = me.data ?? null;

  const [choix, setChoix] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem(CLE_FACULTE);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  });
  const faculteId = moi?.role === "superadmin" ? choix : (moi?.faculte?.id ?? null);
  setFaculteActive(moi?.role === "superadmin" ? choix : null);

  useEffect(() => {
    if (moi?.role === "superadmin") qc.invalidateQueries({ queryKey: ["admin"] });
  }, [choix, moi?.role, qc]);

  const login = useMutation({
    mutationFn: (v: { matricule: string; code: string }) => api<Moi>("/api/auth/login", { json: v }),
    onSuccess: (data) => {
      qc.removeQueries({ queryKey: ["admin"] });
      qc.setQueryData(["auth", "me"], data);
    },
  });

  const value: AuthValue = {
    moi,
    // isPending (et non isLoading) : vrai aussi pendant la restauration du cache, avant le premier appel.
    chargement: me.isPending,
    connecter: (matricule, code) => login.mutateAsync({ matricule, code }),
    deconnecter: async () => {
      await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
      qc.setQueryData(["auth", "me"], null);
      qc.removeQueries({ queryKey: ["admin"] });
    },
    faculteId,
    choisirFaculte: (id) => {
      setChoix(id);
      setFaculteActive(id);
      try {
        if (id) localStorage.setItem(CLE_FACULTE, String(id));
        else localStorage.removeItem(CLE_FACULTE);
      } catch {
        /* stockage indisponible : choix non mémorisé */
      }
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth hors AuthProvider");
  return v;
}
