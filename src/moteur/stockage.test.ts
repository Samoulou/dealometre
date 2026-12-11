import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { jourSuisse, stockage } from "./stockage";
import type { OffreVerifiee } from "./types";

const offre = (id: string): OffreVerifiee => ({
  id, titre: `Offre ${id}`, univers: "Sport", lien: `https://www.qoqa.ch/fr/offers/${id}`, prixMin: 10, prixMax: 20,
  debut: null, fin: null, type: "marque", produits: [], produitsNonVerifies: 0,
  verdict: { couleur: "blanc", confiance: null, reference: null, ecart: null, reserves: [] }, releveLe: "2026-12-11T09:00:00.000Z",
});

describe("stockage des verdicts", () => {
  it("enregistre les offres, la liste en cours, le jour et le journal", () => {
    const racine = mkdtempSync(join(tmpdir(), "donnees-"));
    const s = stockage(racine);
    const quand = new Date("2026-12-11T09:00:00Z");
    s.enregistrer([offre("1"), offre("2")], ["1", "2", "3"], quand, { enCours: 3, nouvelles: 2, erreurs: [], recherchesPrix: 4, appelsIa: 6 });
    expect([...s.idsVerifies()].sort()).toEqual(["1", "2"]);
    expect(s.lireEnCours().ids).toEqual(["1", "2"]); // l'offre 3 en erreur n'est pas affichée
    expect(s.lireOffre("1")?.titre).toBe("Offre 1");
    expect(JSON.parse(readFileSync(join(racine, "jours", "2026-12-11.json"), "utf8"))).toEqual(["1", "2"]);

    s.enregistrer([offre("3")], ["2", "3"], new Date("2026-12-11T19:00:00Z"), { enCours: 2, nouvelles: 1, erreurs: [], recherchesPrix: 1, appelsIa: 2 });
    expect(s.lireEnCours().ids).toEqual(["2", "3"]);
    expect(JSON.parse(readFileSync(join(racine, "jours", "2026-12-11.json"), "utf8"))).toEqual(["1", "2", "3"]);
    expect(JSON.parse(readFileSync(join(racine, "journal.json"), "utf8"))).toHaveLength(2);
  });

  it("refuse un identifiant qui n'est pas un nombre", () => {
    expect(stockage(tmpdir()).lireOffre("../etc")).toBeNull();
  });

  it("date les passages à l'heure suisse", () => {
    expect(jourSuisse(new Date("2026-12-11T23:30:00Z"))).toBe("2026-12-12");
  });
});
