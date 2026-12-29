/** Années académiques proposées dans les formulaires (de septembre à août). */
export function anneesAcademiques(n = 8): string[] {
  const d = new Date();
  const debut = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return Array.from({ length: n }, (_, i) => `${debut - i}-${debut - i + 1}`);
}

export const MATRICULE_RE = /^\d{2}[A-Za-z]\d{3,6}$/;
