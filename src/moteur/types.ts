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

/** Un résultat avec le jugement porté dessus. */
export interface Preuve extends ResultatPrix {
  correspondance: Correspondance;
  raison: string;
  /** Boutique officielle de la marque : son prix public, souvent au-dessus du marché. */
  officiel?: boolean;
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
  verdict: Verdict;
  releveLe: string;
}
