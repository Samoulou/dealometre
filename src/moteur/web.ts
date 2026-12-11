// Recherche web (D-006, D-011) : trouver la page d'un producteur, d'un caviste suisse ou d'un établissement.
// Serper, recherche Google en Suisse ; le prix est ensuite lu sur la page par l'IA (lecteur.ts, ia.ts).
import { lireJson, type OptionsHttp } from "./http.ts";
import type { Lecteur, Page } from "./lecteur.ts";
import { statutMarchand } from "./marchands.ts";

export interface ResultatWeb {
  titre: string;
  lien: string;
}

export interface RechercheWeb {
  chercher(requete: string): Promise<ResultatWeb[]>;
}

interface ReponseSerperWeb {
  organic?: { title?: string; link?: string }[];
}

export function lireReponseSerperWeb(reponse: ReponseSerperWeb): ResultatWeb[] {
  return (reponse.organic ?? [])
    .filter((r): r is { title?: string; link: string } => typeof r.link === "string" && /^https?:\/\//.test(r.link))
    .map((r) => ({ titre: r.title ?? "", lien: r.link }));
}

export function rechercheSerper(cle: string, options: OptionsHttp = {}): RechercheWeb {
  return {
    async chercher(requete) {
      const reponse = await lireJson<ReponseSerperWeb>("https://google.serper.dev/search", {
        ...options,
        init: {
          method: "POST",
          headers: { "X-API-KEY": cle, "Content-Type": "application/json" },
          body: JSON.stringify({ q: requete, gl: "ch", hl: "fr", num: 10 }),
        },
      });
      return lireReponseSerperWeb(reponse);
    },
  };
}

/** Sites qui ne vendent pas eux-mêmes : annuaires, avis, réseaux, comparateurs, et QoQa. */
const PAS_UN_VENDEUR = [
  "qoqa", "tripadvisor", "thefork", "lafourchette", "facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest",
  "x.com", "twitter", "wikipedia", "gaultmillau", "guide.michelin", "michelin", "falstaff", "booking.com", "expedia", "hotels.com",
  "trivago", "kayak", "agoda", "holidaycheck", "google.", "local.ch", "search.ch", "myswitzerland", "yelp", "vivino", "wine-searcher",
  "toppreise", "idealo", "comparis", "jamesedition", "groupon", "smartbox", "wonderbox", "giftbox", "lastminute", "ebookers",
];

export function hote(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function estUnVendeur(url: string): boolean {
  const h = hote(url);
  return h !== "" && !PAS_UN_VENDEUR.some((m) => h.includes(m));
}

/** Pages de marchands suisses pour un produit : domaine suisse, ni occasion ni comparateur. */
export function pagesMarchandsSuisses(resultats: ResultatWeb[], maximum = 3): string[] {
  const vus = new Set<string>();
  const pages: string[] = [];
  for (const r of resultats) {
    const h = hote(r.lien);
    if (!estUnVendeur(r.lien) || vus.has(h) || statutMarchand(h) !== "suisse") continue;
    vus.add(h);
    pages.push(r.lien);
    if (pages.length >= maximum) break;
  }
  return pages;
}

/** Le site officiel d'un établissement : le premier résultat qui n'est ni un annuaire ni un réseau. */
export function siteOfficiel(resultats: ResultatWeb[]): ResultatWeb | null {
  return resultats.find((r) => estUnVendeur(r.lien)) ?? null;
}

const MOTS_UTILES = /carte|menu|tarif|prix|price|rates?\b|booking|r[ée]serv|buchen|tickets?\b|offres?\b|chambre|room|suite|spa\b|soins?\b|massage|forfait|package|s[ée]jour|bons?[-_ ]cadeaux?|gutschein|speisekarte|preise|zimmer/i;
const AUTRE_LANGUE = /(^|[/_-])(en|de|it|english|deutsch)([/_.-]|$)/i;
const INUTILE = /\.(jpe?g|png|gif|webp|svg|zip|docx?|xlsx?)$|\/(wp-admin|admin|login|panier|cart|checkout|compte|account)\b|mailto:|tel:/i;

/** Priorité d'un lien à lire sur le site officiel : une carte en PDF d'abord, puis les pages de menus et de tarifs. */
export function interetLien(url: string, texte: string): number {
  if (INUTILE.test(url)) return -1;
  let score = 0;
  const chemin = (() => {
    try {
      return decodeURIComponent(new URL(url).pathname);
    } catch {
      return url;
    }
  })();
  if (/\.pdf$/i.test(chemin)) score += 2;
  if (MOTS_UTILES.test(chemin) || MOTS_UTILES.test(texte)) score += 1;
  if (AUTRE_LANGUE.test(chemin)) score -= 3;
  return score;
}

/**
 * Lit le site officiel d'un établissement : la page trouvée, l'accueil, puis les liens les plus utiles
 * (cartes, menus, tarifs), du même site seulement, au plus `budget` pages.
 */
/**
 * `trouvees` : les autres pages du même site que Google a renvoyées (une page de réservation, par exemple) :
 * elles passent avant les liens découverts en lisant.
 */
export async function explorerSite(depart: string, lecteur: Lecteur, budget = 6, trouvees: string[] = []): Promise<Page[]> {
  const h = hote(depart);
  const pages: Page[] = [];
  const vus = new Set<string>();
  const file: { url: string; score: number }[] = [];
  const ajouter = (url: string, score: number) => {
    if (vus.has(url) || hote(url) !== h || score < 0) return;
    vus.add(url);
    file.push({ url, score });
  };
  ajouter(depart, 10);
  try {
    ajouter(new URL("/", depart).href, 9);
  } catch {
    // adresse illisible : seule la page de départ
  }
  // Au plus 2 pages utiles (tarifs, réservation), en plus du budget : elles ne prennent pas la place de la carte.
  const utiles = trouvees.filter((u) => hote(u) === h && u !== depart && interetLien(u, "") > 0).slice(0, 2);
  for (const u of utiles) ajouter(u, 8);
  budget += utiles.length;
  while (file.length > 0 && pages.length < budget) {
    file.sort((a, b) => b.score - a.score);
    const prochain = file.shift() as { url: string; score: number };
    const page = await lecteur.lire(prochain.url);
    if (!page) continue;
    pages.push(page);
    for (const l of page.liens) {
      const score = interetLien(l.url, l.texte);
      if (score > 0) ajouter(l.url, score);
    }
  }
  return pages;
}
