import { describe, expect, it } from "vitest";
import { libelleEpreuve } from "./api";
import { anneesAcademiques, MATRICULE_RE } from "./components/annees";

describe("années académiques", () => {
  it("produit des années consécutives au format AAAA-AAAA", () => {
    const a = anneesAcademiques(3);
    expect(a).toHaveLength(3);
    a.forEach((x) => expect(x).toMatch(/^(\d{4})-(\d{4})$/));
    const [d, f] = a[0].split("-").map(Number);
    expect(f - d).toBe(1);
  });
});

describe("matricule", () => {
  it("accepte le format de la faculté", () => {
    expect(MATRICULE_RE.test("21S4512")).toBe(true);
    expect(MATRICULE_RE.test("abc")).toBe(false);
  });
});

describe("libellé d'épreuve", () => {
  it("contient le code, le type et l'année", () => {
    const l = libelleEpreuve({ matiere: { id: 1, code: "INF201", intitule: "Algo" }, type: "CC", annee: "2024-2025" } as never);
    expect(l).toContain("INF201");
    expect(l).toContain("CC");
    expect(l).toContain("2024-2025");
  });
});
