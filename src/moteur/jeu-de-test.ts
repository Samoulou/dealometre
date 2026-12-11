// Jeu de test des verdicts (référence, section 6) : rejouer le moteur sans frais et le noter.
// Les réponses Serper et OpenRouter sont enregistrées une fois, puis rejouées à l'identique.
import { createHash } from "node:crypto";
import type { Fetch } from "./http.ts";
import { reduireReponseGoogleHotels, type ReponseGoogleHotels } from "./hotels.ts";
import type { Couleur, OffreVerifiee } from "./types.ts";

/** Une réponse enregistrée, réduite aux champs que le moteur lit. */
export interface Enregistrement {
  /** Pour un humain : la requête Google Shopping, ou le type d'appel à l'IA. */
  resume: string;
  /** Réponse JSON réduite ; ou bien `texte` pour une page lue (HTML). */
  reponse?: unknown;
  texte?: string;
  /** Contenu binaire (PDF), en base64. */
  binaire?: string;
  typeContenu?: string;
  /** Statut HTTP s'il n'est pas 200 (robots.txt absent, page refusée). */
  status?: number;
}

function rejouer(e: Enregistrement): Response {
  const status = e.status ?? 200;
  if (e.binaire !== undefined) return new Response(Buffer.from(e.binaire, "base64"), { status, headers: { "Content-Type": e.typeContenu ?? "application/pdf" } });
  if (e.texte !== undefined) return new Response(e.texte, { status, headers: { "Content-Type": e.typeContenu ?? "text/html" } });
  return new Response(JSON.stringify(e.reponse), { status: 200, headers: { "Content-Type": "application/json" } });
}

export type Cassette = Record<string, Enregistrement>;

/** Réponse absente de la cassette, en mode rejeu : l'offre est à réenregistrer. */
export class ReponseManquante extends Error {}

/** Clé d'un appel : l'adresse et le corps, sans les en-têtes ni le paramètre api_key (donc sans la clé d'API). */
export function cleAppel(url: string, corps: string): string {
  return createHash("sha256").update(`${sansCle(url)}\n${corps}`).digest("hex").slice(0, 24);
}

/** SerpApi met la clé dans l'adresse : on la retire. Les autres adresses restent telles quelles. */
export function sansCle(url: string): string {
  if (!/[?&]api_key=/.test(url)) return url;
  const u = new URL(url);
  u.searchParams.delete("api_key");
  return u.toString();
}

function reduire(url: string, brut: unknown): unknown {
  if (url.includes("serper.dev/search")) {
    // Recherche web (D-011) : seuls le titre et l'adresse servent au moteur.
    const r = brut as { organic?: { title?: string; link?: string }[] };
    return { organic: (r.organic ?? []).map(({ title, link }) => ({ title, link })) };
  }
  if (url.includes("serper.dev")) {
    const r = brut as { shopping?: { title: string; source: string; price?: string; link?: string }[] };
    return { shopping: (r.shopping ?? []).map(({ title, source, price, link }) => ({ title, source, price, link })) };
  }
  if (url.includes("serpapi.com")) return reduireReponseGoogleHotels(brut as ReponseGoogleHotels);
  if (url.includes("openrouter.ai")) {
    const r = brut as { choices?: { message?: { content?: string } }[] };
    return { choices: (r.choices ?? []).map((c) => ({ message: { content: c.message?.content ?? "" } })) };
  }
  return brut;
}

function resumer(url: string, corps: string): string {
  if (url.includes("serpapi.com")) {
    const p = new URL(url).searchParams;
    return `google hotels : ${p.get("q")} ${p.get("check_in_date")}`;
  }
  try {
    const c = JSON.parse(corps) as { q?: string; messages?: { content: string }[] };
    if (c.q) return `${url.includes("/search") ? "web" : "shopping"} : ${c.q}`;
    const consigne = c.messages?.[0]?.content ?? "";
    return consigne.includes("vérifie si une offre") ? "ia : analyse de l'offre" : "ia : jugement même produit";
  } catch {
    return url;
  }
}

/**
 * Un fetch qui lit la cassette. En mode « enregistrer », un appel absent part vraiment
 * et sa réponse est ajoutée ; en mode « rejeu », il lève ReponseManquante.
 * `utilises` reçoit les clés lues, pour nettoyer la cassette des appels devenus inutiles.
 */
export function fetchEnregistre(
  cassette: Cassette,
  mode: "rejeu" | "enregistrer",
  utilises: Set<string>,
  vrai: Fetch = fetch,
  /** Reçoit les appels absents en rejeu, même si le moteur avale l'erreur (lecteur de pages). */
  manquants: Set<string> = new Set(),
): Fetch {
  return (async (entree: string | URL | Request, init?: RequestInit) => {
    const url = String(entree instanceof Request ? entree.url : entree);
    const corps = typeof init?.body === "string" ? init.body : "";
    const cle = cleAppel(url, corps);
    utilises.add(cle);
    const connu = cassette[cle];
    // Avant le 11.12.2026, la recherche web était enregistrée sans ses résultats : on la réenregistre.
    const webIncomplet = mode === "enregistrer" && url.includes("serper.dev/search") && !(connu?.reponse as { organic?: unknown } | undefined)?.organic;
    if (connu && !webIncomplet) return rejouer(connu);
    if (mode === "rejeu") {
      manquants.add(cle);
      if (process.env.JEU_DEBUG) console.error(`manquant : ${resumer(url, corps)}`);
      throw new ReponseManquante(`réponse non enregistrée (${resumer(url, corps)})`);
    }
    const methode = init?.method ?? "GET";
    let reponse: Response;
    try {
      reponse = await vrai(entree, init);
    } catch (erreur) {
      if (methode !== "GET") throw erreur;
      // Une page injoignable est enregistrée comme telle : sinon le rejeu réclame une réponse qui n'existe pas.
      cassette[cle] = { resume: `page : ${url}`, texte: "", typeContenu: "text/plain", status: 599 };
      return rejouer(cassette[cle]);
    }
    const typeContenu = reponse.headers.get("Content-Type") ?? "";
    if (!reponse.ok) {
      // Une erreur d'API (POST) n'est pas enregistrée : on la retentera. Une page en erreur l'est, comme le moteur l'a vue.
      if (methode !== "GET") return reponse;
      cassette[cle] = { resume: `page : ${url}`, texte: await reponse.text(), typeContenu, status: reponse.status };
      return rejouer(cassette[cle]);
    }
    if (/pdf|octet-stream/.test(typeContenu)) {
      cassette[cle] = { resume: `page : ${url}`, binaire: Buffer.from(await reponse.arrayBuffer()).toString("base64"), typeContenu };
      return rejouer(cassette[cle]);
    }
    const texte = await reponse.text();
    let json: unknown;
    try {
      json = typeContenu.includes("json") || corps !== "" ? JSON.parse(texte) : undefined;
    } catch {
      json = undefined;
    }
    cassette[cle] = json !== undefined ? { resume: resumer(url, corps), reponse: reduire(url, json) } : { resume: `page : ${url}`, texte, typeContenu };
    return rejouer(cassette[cle]);
  }) as Fetch;
}

// --- Le score ---

export interface CasAttendu {
  id: string;
  titre: string;
  attendu: Couleur;
  /** Verdicts attendus par produit ; un produit absent attend la couleur de l'offre. */
  produits: Record<string, { attendu: Couleur; note?: string }>;
}

export type Classe = "juste" | "manque" | "faux_rouge" | "faux_vert" | "erreur";

/**
 * Points d'un produit. Juste : +1. ⚪ au lieu d'une couleur : 0 (manqué, mais prudent).
 * 🔴 à tort : −3, la faute la plus grave. 🟢 à tort : −2. Autre mauvaise couleur : −1 (garde-fou 2).
 */
export function noter(attendu: Couleur, obtenu: Couleur): { points: number; classe: Classe } {
  if (attendu === obtenu) return { points: 1, classe: "juste" };
  if (obtenu === "blanc") return { points: 0, classe: "manque" };
  if (obtenu === "rouge") return { points: -3, classe: "faux_rouge" };
  if (obtenu === "vert") return { points: -2, classe: "faux_vert" };
  return { points: -1, classe: "erreur" };
}

export interface LigneScore {
  offre: string;
  produit: string;
  nom: string;
  attendu: Couleur;
  obtenu: Couleur;
  reference: number | null;
  points: number;
  classe: Classe;
}

export interface Score {
  /** Points sur le maximum, en pour cent (peut être négatif). */
  score: number;
  /** Verdicts colorés attendus que le moteur trouve justes. */
  couleursTrouvees: number;
  couleursAttendues: number;
  fauxRouges: number;
  fauxVerts: number;
  lignes: LigneScore[];
}

/**
 * Note le moteur produit par produit. Le périmètre est fixe : les produits nommés dans
 * les attendus, plus les `parOffre` premiers produits de l'offre, pour que deux scores
 * restent comparables même si le moteur vérifie un jour plus de produits.
 */
export function calculerScore(
  cas: CasAttendu[],
  produitsDuJeu: Record<string, { id: string; nom: string }[]>,
  resultats: Record<string, OffreVerifiee | undefined>,
  parOffre: number,
): Score {
  const lignes: LigneScore[] = [];
  for (const c of cas) {
    const perimetre = new Map<string, string>();
    for (const p of (produitsDuJeu[c.id] ?? []).slice(0, parOffre)) perimetre.set(p.id, p.nom);
    for (const id of Object.keys(c.produits)) {
      if (!perimetre.has(id)) perimetre.set(id, (produitsDuJeu[c.id] ?? []).find((p) => p.id === id)?.nom ?? id);
    }
    for (const [id, nom] of perimetre) {
      const attendu = c.produits[id]?.attendu ?? c.attendu;
      // Une expérience est vérifiée variante par variante (id « produit-variante ») : la première compte pour le produit.
      const produits = resultats[c.id]?.produits ?? [];
      const verifie = produits.find((p) => p.id === id) ?? produits.find((p) => p.id.startsWith(`${id}-`));
      const obtenu = verifie?.verdict.couleur ?? "blanc";
      lignes.push({ offre: c.id, produit: id, nom, attendu, obtenu, reference: verifie?.verdict.reference ?? null, ...noter(attendu, obtenu) });
    }
  }
  const points = lignes.reduce((s, l) => s + l.points, 0);
  const colores = lignes.filter((l) => l.attendu !== "blanc");
  return {
    score: lignes.length > 0 ? Math.round((1000 * points) / lignes.length) / 10 : 0,
    couleursTrouvees: colores.filter((l) => l.classe === "juste").length,
    couleursAttendues: colores.length,
    fauxRouges: lignes.filter((l) => l.classe === "faux_rouge").length,
    fauxVerts: lignes.filter((l) => l.classe === "faux_vert").length,
    lignes,
  };
}

/** Le meilleur score : d'abord le score, puis les couleurs trouvées. */
export function estEnRecul(nouveau: Pick<Score, "score" | "couleursTrouvees">, ancien: Pick<Score, "score" | "couleursTrouvees">): boolean {
  if (nouveau.score !== ancien.score) return nouveau.score < ancien.score;
  return nouveau.couleursTrouvees < ancien.couleursTrouvees;
}
