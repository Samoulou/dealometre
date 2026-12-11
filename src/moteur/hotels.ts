// Prix d'une nuitée à une date donnée (D-013) : Google Hotels via l'API SerpApi.
// Le site officiel d'un hôtel n'affiche ses prix qu'après le choix d'une date : Google Hotels les donne, chambre par chambre.
import { lireJson, type OptionsHttp } from "./http.ts";

/** Un tarif relevé pour une chambre, une date et un vendeur. */
export interface TarifHotel {
  /** Date d'arrivée, AAAA-MM-JJ. */
  arrivee: string;
  /** Vendeur (Booking.com, site de l'hôtel…). */
  source: string;
  chambre: string;
  /** Prix du séjour entier, en CHF. */
  prix: number;
  petitDejeuner: boolean;
  annulable: boolean;
}

export interface ReleveHotel {
  /** Nom de l'établissement selon Google Hotels. */
  nom: string;
  /** Site de l'hôtel, quand Google le donne. */
  lien: string | null;
  tarifs: TarifHotel[];
}

/** Interface du moteur : changer de fournisseur ne touche que ce fichier. */
export interface SourceHotels {
  /** Tarifs de l'établissement pour ce séjour ; null si Google ne reconnaît pas un seul hôtel. */
  tarifs(etablissement: string, arrivee: string, depart: string, adultes: number): Promise<ReleveHotel | null>;
}

interface Tarif {
  breakfast_included?: boolean;
  free_cancellation?: boolean;
  total_rate?: { extracted_lowest?: number };
}

/** Réponse Google Hotels de SerpApi, champs lus seulement. */
export interface ReponseGoogleHotels {
  search_information?: { hotels_results_state?: string };
  name?: string;
  link?: string;
  featured_prices?: { source?: string; rooms?: ({ name?: string } & Tarif & { rates?: Tarif[] })[] }[];
}

export function lireReponseGoogleHotels(r: ReponseGoogleHotels, arrivee: string): ReleveHotel | null {
  // Une liste d'hôtels au lieu d'une fiche : Google n'a pas reconnu l'établissement.
  if (!r.name || !/property details/i.test(r.search_information?.hotels_results_state ?? "")) return null;
  const tarifs: TarifHotel[] = [];
  for (const offre of r.featured_prices ?? []) {
    for (const chambre of offre.rooms ?? []) {
      if (!chambre.name || !offre.source) continue;
      for (const t of chambre.rates?.length ? chambre.rates : [chambre]) {
        const prix = t.total_rate?.extracted_lowest;
        if (typeof prix !== "number" || !(prix > 0)) continue;
        tarifs.push({ arrivee, source: offre.source, chambre: chambre.name, prix, petitDejeuner: t.breakfast_included === true, annulable: t.free_cancellation === true });
      }
    }
  }
  return { nom: r.name, lien: r.link ?? null, tarifs };
}

/** Réduit une réponse aux champs lus, pour le jeu de test. */
export function reduireReponseGoogleHotels(r: ReponseGoogleHotels): ReponseGoogleHotels {
  const tarif = (t: Tarif): Tarif => ({ breakfast_included: t.breakfast_included, free_cancellation: t.free_cancellation, total_rate: { extracted_lowest: t.total_rate?.extracted_lowest } });
  return {
    search_information: { hotels_results_state: r.search_information?.hotels_results_state },
    name: r.name,
    link: r.link,
    featured_prices: (r.featured_prices ?? []).map((o) => ({
      source: o.source,
      rooms: (o.rooms ?? []).map((c) => ({ name: c.name, ...tarif(c), rates: (c.rates ?? []).map(tarif) })),
    })),
  };
}

export function sourceSerpApiHotels(cle: string, options: OptionsHttp = {}): SourceHotels {
  return {
    async tarifs(etablissement, arrivee, depart, adultes) {
      const p = new URLSearchParams({ engine: "google_hotels", q: etablissement, check_in_date: arrivee, check_out_date: depart, adults: String(adultes), currency: "CHF", gl: "ch", hl: "fr", api_key: cle });
      return lireReponseGoogleHotels(await lireJson<ReponseGoogleHotels>(`https://serpapi.com/search.json?${p}`, options), arrivee);
    },
  };
}

// --- Les dates du séjour ---

const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

export interface Periode {
  debut: string;
  fin: string;
}

export interface Validite extends Periode {
  exclusions: Periode[];
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const iso = (a: number, m: number, j: number) => `${a}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;

/** Lit « du 29 mars au 24 octobre 2027 » (l'année du début peut manquer) ; null sinon. */
export function lirePeriode(texte: string): Periode | null {
  const m = sansAccents(texte).match(/du (\d{1,2})(?:er)? ([a-z]+)(?: (\d{4}))? au (\d{1,2})(?:er)? ([a-z]+) (\d{4})/);
  if (!m) return null;
  const m1 = MOIS.indexOf(m[2]);
  const m2 = MOIS.indexOf(m[5]);
  if (m1 < 0 || m2 < 0) return null;
  const a2 = Number(m[6]);
  const a1 = m[3] ? Number(m[3]) : m1 > m2 ? a2 - 1 : a2;
  const debut = iso(a1, m1, Number(m[1]));
  const fin = iso(a2, m2, Number(m[4]));
  return debut <= fin ? { debut, fin } : null;
}

/** La validité du bon et ses dates d'exclusion, d'après la fiche QoQa ; null si elle n'est pas écrite. */
export function lireValidite(markdown: string): Validite | null {
  // Le texte qui suit un titre en gras (« **Validité (…)** »), jusqu'au titre suivant.
  const bloc = (titre: RegExp) => {
    const m = titre.exec(markdown);
    if (!m) return null;
    const suite = markdown.slice(m.index).replace(/^\*\*[^*]*\*\*/, "");
    const fin = suite.indexOf("**");
    return suite.slice(0, fin < 0 ? 400 : Math.min(fin, 400));
  };
  const v = bloc(/\*\*Validit/i);
  const periode = v ? lirePeriode(v) : null;
  if (!periode) return null;
  const e = bloc(/\*\*Dates? d.exclusion/i);
  const exclusions = e
    ? [...sansAccents(e).matchAll(/du \d{1,2}(?:er)? [a-z]+(?: \d{4})? au \d{1,2}(?:er)? [a-z]+ \d{4}/g)].map((x) => lirePeriode(x[0])).filter((p): p is Periode => p !== null)
    : [];
  return { ...periode, exclusions };
}

const JOUR = 86400000;
const versDate = (s: string) => new Date(`${s}T00:00:00Z`);
const versTexte = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Dates d'arrivée à vérifier : `nombre` mercredis répartis sur la validité, hors exclusions, au moins 7 jours après le relevé.
 * En semaine, parce que le week-end est souvent limité pour les bons, et plus cher : la référence reste prudente.
 */
export function datesDeSejour(validite: Validite, nuits: number, maintenant: Date, nombre = 4): string[] {
  const debut = Math.max(versDate(validite.debut).getTime(), versDate(versTexte(maintenant)).getTime() + 7 * JOUR);
  const fin = versDate(validite.fin).getTime() - nuits * JOUR;
  if (fin < debut) return [];
  const exclu = (t: number) => validite.exclusions.some((e) => t + nuits * JOUR > versDate(e.debut).getTime() && t <= versDate(e.fin).getTime());
  const dates: string[] = [];
  for (let i = 0; i < nombre; i++) {
    let t = debut + ((2 * i + 1) / (2 * nombre)) * (fin - debut);
    t = versDate(versTexte(new Date(t))).getTime();
    // Le mercredi suivant (getUTCDay : 3), libre d'exclusion ; sinon le précédent.
    let essai = t + (((3 - new Date(t).getUTCDay() + 7) % 7) * JOUR);
    while (essai <= fin && exclu(essai)) essai += 7 * JOUR;
    if (essai > fin) {
      essai = t - (((new Date(t).getUTCDay() - 3 + 7) % 7) * JOUR);
      while (essai >= debut && exclu(essai)) essai -= 7 * JOUR;
      if (essai < debut) continue;
    }
    const d = versTexte(new Date(essai));
    if (!dates.includes(d)) dates.push(d);
  }
  return dates;
}

export function plusJours(date: string, jours: number): string {
  return versTexte(new Date(versDate(date).getTime() + jours * JOUR));
}

/** Google a bien trouvé l'établissement de l'offre : les mots du nom se retrouvent (« Six Senses Crans-Montana »). */
export function memeEtablissement(trouve: string, cherche: string): boolean {
  const mots = (t: string) => sansAccents(t).split(/[^a-z0-9]+/).filter((m) => m.length > 2 && !["hotel", "the", "les", "des", "and", "spa", "resort"].includes(m));
  const a = new Set(mots(trouve));
  const b = mots(cherche);
  if (b.length === 0) return false;
  return b.filter((m) => a.has(m)).length / b.length >= 0.6;
}

/** Médiane d'une liste non vide. */
export function mediane(valeurs: number[]): number {
  const v = [...valeurs].sort((x, y) => x - y);
  const m = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[m] : (v[m - 1] + v[m]) / 2;
}
