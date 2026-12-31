import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "./api";
import { useAuth } from "./auth";
import { useSearchParams } from "react-router-dom";
import type { Compte, Epreuve, EpreuveDetail, Faculte, Page, Referentiel, Signalement, Vitrine } from "./types";

// ---------------------------------------------------------------- Public (conservé hors ligne)

export const useFacultes = () =>
  useQuery({ queryKey: ["public", "facultes"], queryFn: () => api<Faculte[]>("/api/public/facultes") });

export const useReferentielPublic = (faculteId: number | null) =>
  useQuery({
    queryKey: ["public", "referentiel", faculteId],
    queryFn: () => api<Referentiel>(`/api/public/facultes/${faculteId}/referentiel`),
    enabled: !!faculteId,
    staleTime: 10 * 60_000,
  });

export const useAnnees = (faculteId: number | null) =>
  useQuery({
    queryKey: ["public", "annees", faculteId],
    queryFn: () => api<string[]>("/api/public/annees", { params: { faculte_id: faculteId } }),
  });

export const useStatsPublic = (faculteId: number | null) =>
  useQuery({
    queryKey: ["public", "stats", faculteId],
    queryFn: () => api<{ epreuves: number; corriges: number }>("/api/public/stats", { params: { faculte_id: faculteId } }),
  });

const CLE_FAC = "annalia.faculte";

/** Faculté consultée sur le site public : paramètre d'URL, puis dernier choix, puis la première. */
export function useFaculteCourante(): number | null {
  const [sp] = useSearchParams();
  const facultes = useFacultes().data;
  let memo: string | null = null;
  try {
    memo = localStorage.getItem(CLE_FAC);
  } catch {
    /* navigation privée */
  }
  const id = Number(sp.get("faculte") ?? memo ?? facultes?.[0]?.id ?? 0) || null;
  return id;
}

export const useVitrine = (faculteId: number | null) =>
  useQuery({
    queryKey: ["public", "vitrine", faculteId],
    queryFn: () => api<Vitrine>("/api/public/vitrine", { params: { faculte_id: faculteId } }),
    enabled: !!faculteId,
    // Affichée tout de suite depuis le cache, puis rafraîchie à chaque visite
    staleTime: 0,
    refetchOnMount: "always",
  });

export type FiltresPublic = Record<string, string | number | boolean | undefined>;
const PAGE = 20;

export const useEpreuvesPubliques = (filtres: FiltresPublic) =>
  useInfiniteQuery({
    queryKey: ["public", "epreuves", filtres],
    queryFn: ({ pageParam }) =>
      api<Page<Epreuve>>("/api/public/epreuves", { params: { ...filtres, limit: PAGE, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const n = pages.reduce((s, p) => s + p.items.length, 0);
      return n < last.total ? n : undefined;
    },
    placeholderData: keepPreviousData,
  });

export const useEpreuvePublique = (id: number) =>
  useQuery({
    queryKey: ["public", "epreuve", id],
    queryFn: () => api<EpreuveDetail>(`/api/public/epreuves/${id}`),
  });

export const useEnseignantParDefaut = (matiereId: number | "", annee: string, sansCompte = true, saufId?: number) =>
  useQuery({
    queryKey: [sansCompte ? "public" : "admin", "ens-defaut", matiereId, annee, saufId],
    queryFn: () =>
      api<{ enseignant_id: number | null }>(sansCompte ? "/api/public/enseignant-par-defaut" : "/api/admin/enseignant-par-defaut", {
        params: { matiere_id: matiereId, annee, sauf_id: saufId },
      }),
    enabled: !!matiereId && /^\d{4}-\d{4}$/.test(annee),
  });

// ---------------------------------------------------------------- Administration (jamais conservé)

export function useAdmin<T>(path: string, params?: Record<string, unknown>, enabled = true) {
  const { faculteId } = useAuth();
  return useQuery({
    queryKey: ["admin", faculteId, path, params],
    queryFn: () => api<T>(path, { params }),
    enabled: enabled && !!faculteId,
    networkMode: "online",
    staleTime: 10_000,
  });
}

export const useReferentielAdmin = () => useAdmin<Referentiel>("/api/admin/referentiel");
export const useComptes = (role: "delegue" | "admin") => useAdmin<Compte[]>("/api/admin/utilisateurs", { role });
export const useSignalements = (statut: string) => useAdmin<Signalement[]>("/api/admin/signalements", { statut });

/** Mutation d'administration : rafraîchit l'espace admin et l'annuaire public après succès. */
export function useAction<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["public"] });
    },
  });
}

// ---------------------------------------------------------------- Divers

export function useEnLigne() {
  const [enLigne, setEnLigne] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setEnLigne(true);
    const off = () => setEnLigne(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return enLigne;
}

export function useDebounce<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useTitre(titre: string) {
  useEffect(() => {
    document.title = titre ? `${titre} — Annalia` : "Annalia — épreuves et corrigés";
  }, [titre]);
}
