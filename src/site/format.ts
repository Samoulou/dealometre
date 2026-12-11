import type { Confiance, Correspondance, Couleur } from "../moteur/types.ts";

export const PASTILLE: Record<Couleur, string> = { vert: "🟢", jaune: "🟡", rouge: "🔴", blanc: "⚪" };

export const LIBELLE: Record<Couleur, string> = {
  vert: "Vraie affaire",
  jaune: "Correct, sans plus",
  rouge: "Moins cher ou équivalent ailleurs",
  blanc: "Invérifiable",
};

export const LIBELLE_CONFIANCE: Record<Confiance, string> = { haute: "Confiance haute", moyenne: "Confiance moyenne", basse: "Confiance basse" };

export const LIBELLE_CORRESPONDANCE: Record<Correspondance, string> = { meme: "Même produit", proche: "Produit proche", autre: "Autre" };

export function chf(n: number | null): string {
  if (n === null) return "—";
  return `${new Intl.NumberFormat("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} CHF`;
}

export function fourchette(min: number | null, max: number | null): string {
  if (min === null) return "prix non public";
  return max !== null && max !== min ? `de ${chf(min)} à ${chf(max)}` : chf(min);
}

/** Écart affiché du point de vue de l'acheteur : « 20 % moins cher » ou « 5 % plus cher ». */
export function ecart(e: number | null): string {
  if (e === null) return "—";
  const pourcent = Math.round(Math.abs(e) * 100);
  if (pourcent === 0) return "même prix";
  return e > 0 ? `${pourcent} % moins cher sur QoQa` : `${pourcent} % plus cher sur QoQa`;
}

export function dateHeure(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-CH", { timeZone: "Europe/Zurich", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
