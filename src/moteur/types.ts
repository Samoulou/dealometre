// Types partagés du moteur Dealomètre (plan : docs/plans/mvp.md).

export type Couleur = "vert" | "jaune" | "rouge" | "blanc";
export type Confiance = "haute" | "moyenne" | "basse";
export type TypeOffre = "marque" | "producteur" | "experience" | "non_comparable";
export type Correspondance = "meme" | "proche" | "autre";

/** Une offre telle que l'API agents de QoQa la décrit (champs utiles seulement). */
export interface OffreQoqa {
  id: string;
  name: string;
  universe: string | null;
  sub_universes: string[];
  price_range_min: number | null;
  price_range_max: number | null;
  currency: string;
  started_at: string | null;
  ends_at: string | null;
  url_fr?: string | null;
  url?: string;
}

export interface VarianteQoqa {
  id: string;
  name: string | null;
  price: number | null;
  regular_price: number | null;
  stock_status: string;
}

export interface ProduitQoqa {
  id: string;
  name: string | null;
  collection: string | null;
  url: string | null;
  variants: VarianteQoqa[];
  content_markdown: string | null;
}

export interface ContenuOffreQoqa extends OffreQoqa {
  status: string;
  url: string;
  content_markdown: string;
  products: ProduitQoqa[];
}

/** Un résultat Google Shopping, prix déjà converti en nombre (CHF). */
export interface ResultatPrix {
  titre: string;
  marchand: string;
  prix: number;
  lien: string | null;
}

/** D'où vient un prix : Google Shopping, une page lue par l'IA, le site officiel d'un établissement, la valeur faciale d'un bon, ou Google Hotels à une date (D-013). */
export type SourcePreuve = "shopping" | "web" | "site" | "qoqa" | "hotel";

/** Un résultat avec le jugement porté dessus. */
export interface Preuve extends ResultatPrix {
  correspondance: Correspondance;
  raison: string;
  /** Boutique officielle de la marque : son prix public, souvent au-dessus du marché. */
  officiel?: boolean;
  /** Absent dans les verdicts d'avant D-011 : Google Shopping. */
  source?: SourcePreuve;
  /** Extrait exact de la page qui porte le prix (sources « web » et « site »). */
  citation?: string;
  /** Nombre d'unités couvertes par le prix lu (caisse de 6 : 6) ; le prix affiché est déjà ramené à l'unité. */
  unitesPrix?: number;
  /** Date d'arrivée du tarif d'hôtel relevé (source « hotel »), AAAA-MM-JJ. */
  date?: string;
}

/**
 * Une part de ce que QoQa vend (D-011) : un article d'un lot, une bouteille d'un carton,
 * un menu ou un accord mets-vins d'un bon. Son prix de référence est un prix à l'unité.
 */
export interface ComposantVerifie {
  description: string;
  quantite: number;
  /** Unité comptée : « bouteille », « personne », « article »… */
  unite?: string | null;
  /** Requête Google Shopping, ou recherche web ; null si aucune. */
  requete: string | null;
  preuves: Preuve[];
  ecartes: number;
}

export interface Verdict {
  couleur: Couleur;
  confiance: Confiance | null;
  /** Prix de référence retenu, en CHF ; null si aucun. */
  reference: number | null;
  /** (référence − prix QoQa) / référence ; positif = QoQa moins cher. */
  ecart: number | null;
  reserves: string[];
}

export interface ProduitVerifie {
  id: string;
  nom: string;
  prixQoqa: number | null;
  /** Prix « barré » annoncé par QoQa, pour information seulement. */
  prixBarreQoqa: number | null;
  requete: string | null;
  /** Ce que QoQa ajoute en plus du produit, d'après l'analyse ; null sinon. */
  bonus?: string | null;
  preuves: Preuve[];
  /** Nombre de résultats écartés d'office (occasion, étranger, marchand inconnu). */
  ecartes: number;
  /** Variante QoQa comparée (« 3 bouteilles », « Menu avec accord ») ; absente avant D-011. */
  variante?: string | null;
  /** Ce que contient la variante comparée, avec les preuves de chaque part (D-011). Absent avant D-011 : voir preuves. */
  composants?: ComposantVerifie[];
  verdict: Verdict;
}

export interface OffreVerifiee {
  id: string;
  titre: string;
  univers: string | null;
  lien: string;
  prixMin: number | null;
  prixMax: number | null;
  debut: string | null;
  fin: string | null;
  type: TypeOffre;
  produits: ProduitVerifie[];
  /** Produits de l'offre non vérifiés (au-delà de la limite par offre). */
  produitsNonVerifies: number;
  /** Expérience : ce que le bon permet le week-end, d'après ses horaires. */
  weekend?: string | null;
  verdict: Verdict;
  releveLe: string;
}
