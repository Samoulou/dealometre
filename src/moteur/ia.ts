// L'IA du moteur (OpenRouter, D-004 et D-008) : comprendre l'offre et juger « même produit ».
// Le verdict lui-même reste un calcul sans IA (verdict.ts).
import { lireJson, type OptionsHttp } from "./http.ts";
import type { Page } from "./lecteur.ts";
import type { ContenuOffreQoqa, Correspondance, ProduitQoqa, ResultatPrix, TypeOffre, VarianteQoqa } from "./types.ts";

export const MODELE_PAR_DEFAUT = "anthropic/claude-haiku-5.5";

/** Une part de la variante comparée : un article d'un lot, ou le produit lui-même avec sa quantité (D-011). */
export interface Composant {
  requete: string;
  description: string;
  quantite: number;
  unite: string | null;
}

export interface AnalyseOffre {
  type: TypeOffre;
  /** La marque de l'offre, pour reconnaître sa boutique officielle. */
  marque: string | null;
  produits: { id: string; composants: Composant[]; bonus: string | null }[];
}

/** Ce qu'il faut chercher sur une page : un article à prix unitaire. */
export interface ArticleAPrixer {
  description: string;
  unite: string | null;
}

/** Un prix lu sur une page par l'IA, avec la phrase qui le porte. */
export interface PrixLu {
  article: number;
  page: number;
  titre: string;
  /** Prix affiché, en CHF, pour `unites` unités. */
  prix: number;
  unites: number;
  correspondance: Correspondance;
  raison: string;
  citation: string;
}

export type GenreExperience = "restaurant" | "hotel" | "spa" | "activite" | "autre";

export interface ElementPrestation {
  libelle: string;
  quantite: number;
  unite: string | null;
  /** Valeur faciale donnée par QoQa (un crédit de 180 CHF) ; null s'il faut la chercher. */
  valeur: number | null;
}

export interface AnalyseExperience {
  genre: GenreExperience;
  /** Conditions du bon qui comptent pour l'acheteur (validité, horaires, exclusions), reprises de l'offre. */
  conditions?: string[];
  /** Ce que le bon permet le week-end, en une phrase (« Samedi midi et soir ; pas le dimanche »). */
  weekend?: string | null;
  etablissement: string | null;
  requete: string | null;
  prestations: { produit: string; variante: string; elements: ElementPrestation[] }[];
}

export interface Jugement {
  index: number;
  correspondance: Correspondance;
  raison: string;
}

export interface Juge {
  analyser(offre: ContenuOffreQoqa, produits: ProduitQoqa[]): Promise<AnalyseOffre>;
  /** `consigne` : une autre consigne que celle des produits (les chambres d'hôtel, D-013). */
  juger(description: string, resultats: ResultatPrix[], consigne?: string): Promise<Jugement[]>;
  /** Lit sur des pages le prix des articles ; `etablissement` : seul le site de cet établissement compte. */
  lirePrix?(articles: ArticleAPrixer[], pages: Page[], etablissement: string | null): Promise<PrixLu[]>;
  /** `relecture` : seconde lecture, quand la première n'a reconnu aucune prestation. */
  analyserExperience?(offre: ContenuOffreQoqa, relecture?: boolean): Promise<AnalyseExperience>;
}

/** La variante que l'on compare : la moins chère encore en vente (sinon la moins chère tout court). */
export function varianteComparee(produit: ProduitQoqa): VarianteQoqa | null {
  const avecPrix = produit.variants.filter((v) => v.price !== null);
  const enVente = avecPrix.filter((v) => v.stock_status !== "sold_out");
  const base = enVente.length > 0 ? enVente : avecPrix;
  return base.length > 0 ? base.reduce((a, b) => ((b.price as number) < (a.price as number) ? b : a)) : null;
}

const TYPES: TypeOffre[] = ["marque", "producteur", "experience", "non_comparable"];
const CORRESPONDANCES: Correspondance[] = ["meme", "proche", "autre"];

/** Lit le JSON rendu par le modèle, même entouré de texte ou de ```. */
export function extraireJson(texte: string): unknown {
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  if (debut < 0 || fin < debut) throw new Error("Réponse de l'IA sans JSON");
  return JSON.parse(texte.slice(debut, fin + 1));
}

const texte = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : null);

function entier(v: unknown, defaut: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= max ? n : defaut;
}

/** Contenance d'un liquide en centilitres (« 75 cl », « 0.75 l », « 1,5l », « 500 ml ») ; null si absente. */
export function contenance(texte: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(cl|ml|l|lt|litres?)\b/i.exec(texte);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  const unite = m[2].toLowerCase();
  const cl = unite === "cl" ? n : unite === "ml" ? n / 10 : n * 100;
  return cl > 0 && cl <= 2000 ? cl : null;
}

/** Quantité lue dans le nom d'une variante : « 3 bouteilles », « Lot de 2 », « 6 x 75 cl ». */
export function quantiteVariante(nom: string | null): number | null {
  if (!nom) return null;
  // « Lot de 3 sacs à poussière … inclus » : le lot désigne des accessoires offerts, pas le produit.
  const accessoires = /\b(inclus|incluses?|offerts?|offertes?|en plus|avec)\b|\+/i.test(nom) && !/^\s*\d/.test(nom);
  if (accessoires && !/\blot de \d{1,3}\s*(bouteilles?|btl\.?|canettes?|paires?|pi[eè]ces?|pcs|unit[ée]s?|magnums?)\b/i.test(nom)) return null;
  const m =
    /^\s*(\d{1,3})\s*(bouteilles?|btl\.?|flacons?|canettes?|boîtes?|paires?|pi[eè]ces?|pcs|unit[ée]s?|x\b|×)/i.exec(nom) ??
    /\blot de (\d{1,3})\b/i.exec(nom) ??
    /\b(\d{1,2})\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:cl|ml|l|g|kg)\b/i.exec(nom);
  const n = m ? Number(m[1]) : NaN;
  // Au-delà de 24, c'est une dimension ou une référence, pas une quantité (« 80x150cm »).
  return Number.isInteger(n) && n >= 1 && n <= 24 ? n : null;
}

export function validerAnalyse(brut: unknown, produits: ProduitQoqa[], variantes: Record<string, VarianteQoqa | null> = {}): AnalyseOffre {
  const objet = brut as { type?: unknown; marque?: unknown; produits?: unknown };
  const type = TYPES.includes(objet.type as TypeOffre) ? (objet.type as TypeOffre) : "non_comparable";
  const ids = new Set(produits.map((p) => p.id));
  const liste = Array.isArray(objet.produits) ? objet.produits : [];
  const resultat: AnalyseOffre["produits"] = [];
  for (const p of liste as { id?: unknown; requete?: unknown; description?: unknown; bonus?: unknown; composants?: unknown }[]) {
    if (typeof p?.id !== "string" || !ids.has(p.id)) continue;
    const bruts = Array.isArray(p.composants) && p.composants.length > 0 ? (p.composants as Record<string, unknown>[]) : [p as Record<string, unknown>];
    const composants: Composant[] = [];
    for (const c of bruts.slice(0, 6)) {
      const requete = texte(c?.requete, 120);
      if (!requete) continue;
      composants.push({ requete, description: texte(c.description, 300) ?? requete, quantite: entier(c.quantite, 1, 48), unite: texte(c.unite, 30) });
    }
    if (composants.length === 0 || composants.length !== bruts.slice(0, 6).length) continue;
    // Garde-fou : « 3 bouteilles » ne se compare jamais au prix d'une seule bouteille.
    const n = quantiteVariante(variantes[p.id]?.name ?? null);
    if (n !== null && n > 1 && composants.length === 1 && composants[0].quantite === 1) composants[0].quantite = n;
    resultat.push({ id: p.id, composants, bonus: texte(p.bonus, 150) });
  }
  const marque = texte(objet.marque, 60);
  return { type, marque, produits: resultat };
}

export function validerJugements(brut: unknown, nombre: number): Jugement[] {
  const liste = (brut as { jugements?: unknown })?.jugements;
  const jugements: Jugement[] = [];
  const vus = new Set<number>();
  for (const j of (Array.isArray(liste) ? liste : []) as { index?: unknown; correspondance?: unknown; raison?: unknown }[]) {
    if (typeof j?.index !== "number" || j.index < 0 || j.index >= nombre || vus.has(j.index)) continue;
    const correspondance = CORRESPONDANCES.includes(j.correspondance as Correspondance) ? (j.correspondance as Correspondance) : "autre";
    vus.add(j.index);
    jugements.push({ index: j.index, correspondance, raison: String(j.raison ?? "").slice(0, 200) });
  }
  return jugements;
}

function resumeProduits(produits: ProduitQoqa[], variantes: Record<string, VarianteQoqa | null>): string {
  return produits
    .map((p) => {
      const liste = p.variants.slice(0, 6).map((v) => `${v.name ?? "unique"} : ${v.price ?? "?"} CHF`).join(" ; ");
      const comparee = variantes[p.id];
      const contenu = (p.content_markdown ?? "").slice(0, 800);
      return `- id ${p.id} : ${p.name ?? "(sans nom)"}${p.collection ? ` (${p.collection})` : ""}\n  Variantes : ${liste}\n  Variante comparée : ${comparee ? `« ${comparee.name ?? "unique"} » à ${comparee.price} CHF` : "aucune"}\n  ${contenu}`;
    })
    .join("\n");
}

export const CONSIGNE_ANALYSE = `Tu aides un service suisse qui vérifie si une offre du jour est une vraie bonne affaire.
On te donne une offre et ses produits ; pour chaque produit, une « variante comparée » et son prix. Réponds en JSON seulement :
{"type": "marque" | "producteur" | "experience" | "non_comparable",
 "marque": "<la marque, ou null>",
 "produits": [{"id": "<id du produit>", "composants": [{"requete": "<requête Google Shopping>", "description": "<article exact>", "quantite": <nombre d'unités dans la variante comparée>, "unite": "<bouteille, article, paire…>"}], "bonus": "<ce que QoQa ajoute en plus, ou null>"}]}
- composants : ce que contient la variante comparée, article par article. Un produit seul : un composant, quantite 1. « 3 bouteilles » d'un vin : un composant, quantite 3. Un lot ou une dégustation « 2 bouteilles : 1 de chaque » : un composant par article, avec sa quantité. Un magnum : un composant « 150 cl », quantite 1. Ne compte jamais un lot comme un seul article. Mais un coffret, un set ou un pack vendu tel quel par la marque (coffret de 12 thés, set de 6 pièces) est un seul composant : ne le découpe pas.
- marque : produit d'une marque vendu par d'autres marchands (électronique, sport, maison, vêtements, spiritueux, vin de grande diffusion).
- producteur : vin ou produit alimentaire vendu surtout par son producteur.
- experience : hôtel, séjour, restaurant, spa, activité, concert.
- non_comparable : bon de réduction, ou produit qui n'existe que chez QoQa (sans marque ni nom de modèle). Un lot d'articles qui existent ailleurs n'est pas non_comparable : décris ses composants.
- requete : marque + nom du modèle, en 2 à 4 mots, comme un acheteur la taperait. Sans couleur, taille, matière ni type de produit, sauf s'ils font partie du nom du modèle (ex. « Leki Hevon Zero », « Birkenstock Boston », pas « Birkenstock Boston sabot cuir velours »). Une requête trop longue ne trouve plus le produit.
- description : marque, modèle, génération, millésime, contenance d'une unité, sans les accessoires offerts en plus.
- bonus : accessoires ou consommables que QoQa ajoute gratuitement au produit (ex. « 3 sacs et 10 flacons de nettoyant »), sinon null.
Pour une expérience ou un produit non comparable, renvoie "produits": [].`;

export const CONSIGNE_JUGEMENT = `Tu compares un produit à des résultats Google Shopping de marchands suisses.
Pour chaque résultat, dis si c'est :
- "meme" : même marque, même modèle, même génération, même contenance ou nombre d'unités. La couleur, la taille ou la largeur peuvent différer. Un titre moins précis que le produit (matière ou couleur non indiquée) qui nomme le même modèle compte comme "meme" : les marchands abrègent souvent leurs titres ;
- "proche" : le même modèle avec une petite différence qu'un acheteur accepterait à la place (génération voisine, autre écran ou verre, autre contenance ou lot) ;
- "autre" : autre type de produit (pantoufle au lieu de sabot, veste au lieu de gilet), autre matière annoncée (laine au lieu de cuir), édition spéciale ou professionnelle, accessoire, pièce détachée, ou doute.
Exemple : pour « Birkenstock Boston en cuir velours », « Birkenstock Boston Sabots » est "meme", « Boston laine » et « Boston LEOI slipper » sont "autre".
Dans le doute, choisis la catégorie la plus prudente. Réponds en JSON seulement :
{"jugements": [{"index": 0, "correspondance": "meme" | "proche" | "autre", "raison": "<une phrase>"}]}`;

export const CONSIGNE_CHAMBRE = `Tu compares la chambre d'hôtel d'une offre aux chambres du même hôtel vendues par des sites de réservation (Booking, Expedia, Hotels.com…).
Chaque site nomme les chambres à sa façon : il traduit (« Terrace Room » devient « Terrasse »), abrège (« Chambre, terrasse »), ou ajoute le type de lit. Les résultats sont groupés par site, du moins cher au plus cher.
Pour chaque chambre, dis si c'est :
- "meme" : la même catégorie de chambre, même si son nom est traduit ou abrégé. Sur un site, la chambre la moins chère dont le nom reprend le mot distinctif de celle de l'offre (« terrasse », « vue lac »…) est en général la même ;
- "proche" : une catégorie voisine plus haute (supérieure, deluxe, premium), de même capacité ;
- "autre" : suite, chambre familiale, logement de plusieurs chambres, capacité différente, ou doute réel.
Réponds en JSON seulement :
{"jugements": [{"index": 0, "correspondance": "meme" | "proche" | "autre", "raison": "<une phrase>"}]}`;

export const CONSIGNE_PRIX = `Tu lis des pages web pour trouver le prix d'articles précis, pour un service suisse qui vérifie les offres du jour.
On te donne une liste d'articles numérotés et des pages numérotées (adresse et texte). Pour chaque article, relève les prix affichés en CHF sur les pages.
Réponds en JSON seulement :
{"prix": [{"article": <numéro>, "page": <numéro>, "titre": "<nom de l'article sur la page>", "prix": <prix affiché en CHF>, "unites": <nombre d'unités couvertes par ce prix>, "correspondance": "meme" | "proche" | "autre", "raison": "<une phrase>", "citation": "<extrait exact de la page, 3 à 20 mots, qui contient le prix>"}]}
- prix : le nombre affiché, tel quel. unites : combien d'exemplaires de l'article, tel qu'il est décrit dans la liste, ce prix couvre. Un carton de 6 bouteilles à 180 CHF pour l'article « une bouteille » : unites 6. Un set de 6 pièces à 12.50 CHF pour l'article « set de 6 pièces » : unites 1. Un prix « par personne » pour un menu compté par personne : unites 1.
- meme : même article (même producteur, même cuvée, même millésime, même contenance ; même menu, même nombre de plats ; même chambre et même forfait). proche : millésime ou contenance voisins, menu voisin. autre : tout le reste.
- citation : copie exacte, caractère pour caractère, du passage de la page qui porte le prix. Sans citation exacte, ne mets pas le prix.
- Ignore les prix barrés, les prix en euros, les frais de port, les prix d'un autre article. N'invente rien : si le prix n'est pas sur les pages, ne mets rien pour cet article.`;

export const CONSIGNE_PRIX_ETABLISSEMENT = `
- Seules comptent les pages du site de l'établissement lui-même. Un menu « à l'aveugle » ou « du marché » n'est pas le même qu'un menu nommé autrement, sauf si le nombre de plats et le nom concordent.
- Un accord mets-vins s'écrit aussi « accord des vins », « accord mets et vins », « vins assortis » : prends celui du même menu. Le nombre de verres annoncé par l'offre peut manquer sur la carte, ce n'est pas une différence.
- Sur une carte, le prix suit souvent le nom du menu de quelques lignes, parfois écrit en lettres (« Cent quarante francs »).`;

export const CONSIGNE_EXPERIENCE = `Tu aides un service suisse qui vérifie si une offre d'expérience (restaurant, hôtel, spa, activité) est une vraie bonne affaire.
On te donne l'offre et ses produits, chacun avec ses variantes (id et prix). Pour chaque variante, décompose ce que le bon contient en éléments qui ont un prix sur le site de l'établissement.
Réponds en JSON seulement :
{"genre": "restaurant" | "hotel" | "spa" | "activite" | "autre",
 "etablissement": "<nom exact de l'établissement>",
 "requete": "<recherche Google pour trouver son site officiel : nom et ville>",
 "conditions": ["<condition du bon qui compte pour l'acheteur>"],
 "weekend": "<quand le bon vaut le week-end, en une phrase courte, ou null>",
 "prestations": [{"produit": "<id du produit>", "variante": "<id de la variante>", "elements": [{"libelle": "<élément, avec le nom exact du menu, de la chambre, du soin ou de l'activité>", "quantite": <nombre>, "unite": "personne" | "nuit" | "forfait" | "<autre>", "valeur": <valeur en CHF donnée par l'offre, ou null>}]}]}
- Un menu pour 2 : un élément « Menu X (4 plats) », quantite 2, unite personne. L'accord mets-vins : un élément de plus, nommé d'après son menu (« Accord mets-vins du Menu X »), quantite 2. Ce qui est compris dans le menu sur le site (mignardises, amuse-bouche) n'est pas un élément à part.
- Un soin ou un spa : un élément par soin, avec sa durée (« Massage aux huiles 60 min »), quantite = nombre de personnes ; une entrée au spa seule : « Entrée au spa, journée ». Une activité : « <activité> <durée ou nombre de tours> », quantite = nombre de participants.
- Si le bon n'est valable qu'à un créneau plus étroit que les heures d'ouverture (midi seulement, semaine seulement, basse saison), ajoute-le au libellé (« Menu X, midi ») : on le comparera au prix de ce créneau.
- weekend : pour un restaurant, un spa ou une activité, dis en une phrase courte ce que le bon permet le vendredi soir, le samedi (midi, soir) et le dimanche, d'après les horaires du bon (« Samedi midi et soir ; pas le dimanche », « Pas valable le week-end »). null si l'offre ne dit rien des jours.
- conditions : au plus 4 phrases courtes, reprises de l'offre : validité, jours et horaires du bon, exclusions, ce qui n'est pas compris (boissons, suppléments). Rien d'inventé.
- Un crédit ou un bon en francs compris dans l'offre (crédit de 180 CHF au spa) : un élément avec sa valeur. Tout le reste : valeur null.
- N'ajoute pas ce qui est compris d'office dans le prix public de la prestation : accès au spa des clients de l'hôtel, parking ou wifi gratuits, petit-déjeuner si la chambre l'inclut déjà, mignardises du menu.
- genre autre : concert, voyage, billets, forfait avec transport. Pour autre, renvoie "prestations": [].`;

export const CONSIGNE_PRIX_SPIRITUEUX = `
- Spiritueux : un producteur appelle parfois « liqueur » ce que l'offre appelle « eau-de-vie », ou l'inverse. Même producteur, même nom, même contenance et même degré : c'est le même article ("meme"), surtout sur la boutique du producteur.`;

// Spiritueux : un nom de catégorie entier, ou un degré de 30 % vol et plus (un vin ou une bière restent en dessous).
const SPIRITUEUX = /eau[- ]de[- ]vie|\bliqueur|\bwhisk(e)?y\b|\brhum\b|\brum\b|\bgin\b|\bvodka\b|\bcognac\b|\barmagnac\b|\bcalvados\b|\bgrappa\b|\bkirsch\b|\bwilliamine\b|\babricotine\b|\b[3-9]\d(?:[.,]\d)?\s?% ?vol\b/i;

/** Consigne de lecture des prix : celle de base, plus les compléments utiles aux articles lus (D-011, D-017). */
export function consignePrix(descriptions: string[], etablissement?: string | null): string {
  let consigne = CONSIGNE_PRIX;
  if (etablissement) consigne += CONSIGNE_PRIX_ETABLISSEMENT;
  if (descriptions.some((d) => SPIRITUEUX.test(d))) consigne += CONSIGNE_PRIX_SPIRITUEUX;
  return consigne;
}

export function citationValide(citation: string, prix: number, page: Page): boolean {
  const norm = (t: string) => t.toLowerCase().normalize("NFC").replace(/[\s\u00a0]+/g, " ").replace(/[’‘]/g, "'").trim();
  const c = norm(citation);
  if (c.length < 3 || !norm(page.texte).includes(c)) return false;
  const nombres = [...c.matchAll(/\d[\d' ]*(?:[.,]\d{1,2})?/g)].map((m) => Number(m[0].replace(/[' ]/g, "").replace(",", ".")));
  // Un prix écrit en chiffres doit figurer dans la citation ; écrit en lettres (« Cent quarante francs »), la citation suffit.
  return nombres.length === 0 || nombres.some((n) => Math.abs(n - prix) < 0.01);
}

const INDISPONIBLE = /plus disponible|pas disponible|indisponible|nicht lieferbar|n'est plus (en vente|vendu)|épuisé|en rupture|rupture de stock|ausverkauft|nicht (mehr )?(verfügbar|erhältlich)|sold out|out of stock/i;

export function validerPrixLus(brut: unknown, articles: number, pages: Page[]): PrixLu[] {
  const liste = (brut as { prix?: unknown })?.prix;
  const lus: PrixLu[] = [];
  for (const p of (Array.isArray(liste) ? liste : []) as Record<string, unknown>[]) {
    const article = p?.article;
    const page = p?.page;
    if (typeof article !== "number" || !Number.isInteger(article) || article < 0 || article >= articles) continue;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 0 || page >= pages.length) continue;
    const prix = typeof p.prix === "number" ? p.prix : Number(p.prix);
    if (!Number.isFinite(prix) || prix <= 0 || prix > 100000) continue;
    const citation = texte(p.citation, 300);
    if (!citation || !citationValide(citation, prix, pages[page])) continue;
    const correspondance = CORRESPONDANCES.includes(p.correspondance as Correspondance) ? (p.correspondance as Correspondance) : "autre";
    // Disponibilité (D-017) : un article que la page dit indisponible ne fait pas de référence, que l'IA le dise dans sa raison
    // ou que l'extrait cité le porte (« CHF 53.90 Pas disponible à la vente »).
    if (INDISPONIBLE.test(`${p.raison ?? ""} ${citation}`)) continue;
    lus.push({ article, page, titre: texte(p.titre, 150) ?? "", prix, unites: entier(p.unites, 1, 48), correspondance, raison: texte(p.raison, 200) ?? "", citation });
  }
  return lus;
}

const GENRES: GenreExperience[] = ["restaurant", "hotel", "spa", "activite", "autre"];

export function validerExperience(brut: unknown, offre: ContenuOffreQoqa): AnalyseExperience {
  const o = brut as Record<string, unknown>;
  const genre = GENRES.includes(o?.genre as GenreExperience) ? (o.genre as GenreExperience) : "autre";
  const prestations: AnalyseExperience["prestations"] = [];
  const vues = new Set<string>();
  for (const p of (Array.isArray(o?.prestations) ? o.prestations : []) as Record<string, unknown>[]) {
    const produit = offre.products.find((x) => x.id === p?.produit);
    const variante = produit?.variants.find((v) => v.id === p?.variante);
    if (!produit || !variante || vues.has(variante.id)) continue;
    const elements: ElementPrestation[] = [];
    for (const e of (Array.isArray(p.elements) ? p.elements : []).slice(0, 6) as Record<string, unknown>[]) {
      const libelle = texte(e?.libelle, 150);
      if (!libelle) continue;
      const valeur = typeof e.valeur === "number" && e.valeur > 0 ? e.valeur : null;
      elements.push({ libelle, quantite: entier(e.quantite, 1, 20), unite: texte(e.unite, 30), valeur });
    }
    if (elements.length === 0) continue;
    vues.add(variante.id);
    prestations.push({ produit: produit.id, variante: variante.id, elements });
  }
  const conditions = (Array.isArray(o?.conditions) ? o.conditions : []).map((c) => texte(c, 160)).filter((c): c is string => c !== null).slice(0, 4);
  return { genre, etablissement: texte(o?.etablissement, 120), requete: texte(o?.requete, 150), conditions, weekend: genre === "hotel" ? null : texte(o?.weekend, 120), prestations: genre === "autre" ? [] : prestations };
}

function textePages(pages: Page[]): string {
  // Partage la place entre les pages : environ 40 000 signes en tout.
  const part = Math.floor(40000 / Math.max(1, pages.length));
  return pages.map((p, i) => `[Page ${i}] ${p.url}\n${p.texte.slice(0, part)}`).join("\n\n");
}

export function jugeOpenRouter(cle: string, modele = MODELE_PAR_DEFAUT, options: OptionsHttp = {}): Juge {
  async function demander(consigne: string, contenu: string): Promise<unknown> {
    const reponse = await lireJson<{ choices: { message: { content: string } }[] }>(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        ...options,
        init: {
          method: "POST",
          headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: modele,
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: consigne },
              { role: "user", content: contenu },
            ],
          }),
        },
      },
    );
    return extraireJson(reponse.choices[0]?.message?.content ?? "");
  }

  return {
    async analyser(offre, produits) {
      const variantes = Object.fromEntries(produits.map((p) => [p.id, varianteComparee(p)]));
      const contenu = `Offre : ${offre.name}\nUnivers : ${offre.universe ?? "?"} / ${offre.sub_universes.join(", ")}\n\nProduits :\n${resumeProduits(produits, variantes)}\n\nTexte de l'offre (extrait) :\n${offre.content_markdown.slice(0, 2500)}`;
      return validerAnalyse(await demander(CONSIGNE_ANALYSE, contenu), produits, variantes);
    },
    async lirePrix(articles, pages, etablissement) {
      if (articles.length === 0 || pages.length === 0) return [];
      const liste = articles.map((a, i) => `${i}. ${a.description}${a.unite ? ` (prix par ${a.unite})` : ""}`).join("\n");
      const consigne = consignePrix(articles.map((a) => a.description), etablissement);
      const qui = etablissement ? `Établissement : ${etablissement}\n\n` : "";
      return validerPrixLus(await demander(consigne, `${qui}Articles :\n${liste}\n\nPages :\n${textePages(pages)}`), articles.length, pages);
    },
    async analyserExperience(offre, relecture = false) {
      const produits = offre.products
        .slice(0, 6)
        .map((p) => `- produit ${p.id} : ${p.name ?? "(sans nom)"}\n  Variantes : ${p.variants.map((v) => `${v.id} « ${v.name ?? "unique"} » ${v.price ?? "?"} CHF`).join(" ; ")}\n  ${(p.content_markdown ?? "").slice(0, 1200)}`)
        .join("\n");
      const rappel = relecture ? "\n\nSeconde lecture : la première n'a reconnu aucune prestation. Relis le détail de chaque variante et décompose-la." : "";
      const contenu = `Offre : ${offre.name}\n\nProduits :\n${produits}\n\nTexte de l'offre (extrait) :\n${offre.content_markdown.slice(0, 3000)}${rappel}`;
      return validerExperience(await demander(CONSIGNE_EXPERIENCE, contenu), offre);
    },
    async juger(description, resultats, consigne = CONSIGNE_JUGEMENT) {
      if (resultats.length === 0) return [];
      const liste = resultats.map((r, i) => `${i}. ${r.titre} — ${r.marchand} — ${r.prix} CHF`).join("\n");
      return validerJugements(await demander(consigne, `Produit : ${description}\n\nRésultats :\n${liste}`), resultats.length);
    },
  };
}
