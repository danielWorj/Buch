import type { Cote, Pub, PubPublique } from "../../types";

export const mediaUrl = (id: string, prive = false) => (prive ? `/api/admin/vitrine/medias/${id}` : `/api/public/medias/${id}`);

/** Lien « click-to-chat » : ouvre WhatsApp avec le message déjà rédigé. */
export const lienWhatsapp = (numero: string, texte: string) => `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`;

export const afficherNumero = (n: string) => (n.startsWith("237") && n.length === 12 ? `+237 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : `+${n}`);

export const dateFr = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export const emplacement = (cote: Cote, rang: number) => `${cote === "gauche" ? "à gauche" : "à droite"}, slide ${rang}`;

const envoyer = (url: string, body?: unknown) =>
  fetch(url, { method: "POST", keepalive: true, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(
    () => undefined,
  );

const vues = new Set<number>();
/** Une vue par publicité et par visite. */
export function compterVue(id: number) {
  if (vues.has(id)) return;
  vues.add(id);
  envoyer("/api/public/pubs/vues", { ids: [id] });
}

export function ouvrirSouscription(p: PubPublique) {
  if (!p.lien) return;
  envoyer(`/api/public/pubs/${p.id}/clic`);
  window.open(p.lien, "_blank", "noopener");
}

export function ouvrirWhatsapp(p: PubPublique) {
  if (!p.whatsapp) return;
  envoyer(`/api/public/pubs/${p.id}/clic`);
  window.open(lienWhatsapp(p.whatsapp, `Bonjour ${p.promoteur}, je vous contacte depuis Annalia au sujet de « ${p.titre} ».`), "_blank", "noopener");
}

/** Message de confirmation envoyé au promoteur (envoi semi-automatique depuis WhatsApp). */
export function messageDecision(p: Pub, decision: "publie" | "refuse", motif?: string | null) {
  if (decision === "publie")
    return (
      `Bonjour ${p.promoteur}, votre publicité « ${p.titre} » a été validée. ` +
      `Elle sera diffusée sur Annalia du ${dateFr(p.du)} au ${dateFr(p.au)} (${emplacement(p.cote, p.rang)}) ` +
      `pour : ${p.facultes.map((f) => f.sigle).join(", ")}. Merci de votre confiance !`
    );
  return (
    `Bonjour ${p.promoteur}, votre demande de publicité « ${p.titre} » n'a pas été retenue. ` +
    `Motif : ${motif ?? p.motif_refus ?? "non précisé"}. Vous pouvez soumettre une nouvelle demande sur Annalia.`
  );
}
