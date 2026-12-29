/** Client HTTP : cookies de session, en-tête de faculté pour le super admin, messages d'erreur lisibles. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Le super admin choisit la faculté qu'il administre ; elle est envoyée dans X-Faculte. */
let faculteActive: number | null = null;
export const setFaculteActive = (id: number | null) => {
  faculteActive = id;
};

type Options = { method?: string; json?: unknown; form?: FormData; params?: Record<string, unknown> };

function query(params?: Record<string, unknown>) {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && v !== false) sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

function message(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    const d = detail[0] as { loc?: string[]; msg?: string };
    return `Champ « ${d.loc?.slice(-1)[0] ?? "?"} » : ${d.msg ?? "invalide"}`;
  }
  if (status === 0) return "Pas de connexion internet.";
  return `Erreur ${status}. Réessayez.`;
}

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.json !== undefined) headers["Content-Type"] = "application/json";
  if (faculteActive && (path.startsWith("/api/admin") || path.startsWith("/api/superadmin"))) {
    headers["X-Faculte"] = String(faculteActive);
  }
  let res: Response;
  try {
    res = await fetch(path + query(opts.params), {
      method: opts.method ?? (opts.json !== undefined || opts.form ? "POST" : "GET"),
      headers,
      body: opts.form ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, message(0, null));
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, message(res.status, body));
  return body as T;
}

export const fichierUrl = (id: string, telecharger = false) =>
  `/api/public/fichiers/${id}${telecharger ? "?telecharger=true" : ""}`;
export const fichierPriveUrl = (id: string) => `/api/admin/fichiers/${id}${faculteActive ? `?faculte=${faculteActive}` : ""}`;

export const libelleEpreuve = (e: { matiere: { code: string }; type: string; annee: string }) =>
  `${e.matiere.code} · ${e.type} ${e.annee}`;
