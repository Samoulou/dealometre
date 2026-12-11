// Lecture des verdicts par le site, au moment de la construction (pages statiques, D-008).
import { join } from "node:path";
import { stockage } from "../moteur/stockage.ts";
import type { Couleur, OffreVerifiee } from "../moteur/types.ts";

/** Dossier des verdicts ; les parcours de test pointent vers un jeu d'exemple. */
function racine(): string {
  return process.env.DEALOMETRE_DONNEES ?? join(process.cwd(), "donnees");
}

const ORDRE: Record<Couleur, number> = { vert: 0, jaune: 1, rouge: 2, blanc: 3 };

/** Trie 🟢 🟡 🔴 ⚪, puis du plus grand écart au plus petit. */
export function trierParVerdict(offres: OffreVerifiee[]): OffreVerifiee[] {
  const ecartMax = (o: OffreVerifiee) => Math.max(-Infinity, ...o.produits.map((p) => p.verdict.ecart ?? -Infinity));
  return [...offres].sort((a, b) => ORDRE[a.verdict.couleur] - ORDRE[b.verdict.couleur] || ecartMax(b) - ecartMax(a));
}

export function offresEnCours(maintenant = new Date()): { majLe: string; offres: OffreVerifiee[] } {
  const s = stockage(racine());
  const enCours = s.lireEnCours();
  const offres = enCours.ids
    .map((id) => s.lireOffre(id))
    .filter((o): o is OffreVerifiee => o !== null && (o.fin === null || new Date(o.fin) > maintenant));
  return { majLe: enCours.majLe, offres: trierParVerdict(offres) };
}

export function offre(id: string): OffreVerifiee | null {
  return stockage(racine()).lireOffre(id);
}

export function idsOffres(): string[] {
  return [...stockage(racine()).idsVerifies()];
}
