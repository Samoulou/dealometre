// Le passage : collecte, prix de référence, verdict (plans : docs/plans/mvp.md, docs/plans/verification-approfondie.md).
import { ErreurAcces } from "./http.ts";
import { contenance, varianteComparee, type AnalyseExperience, type Composant, type Juge } from "./ia.ts";
import type { Lecteur, Page } from "./lecteur.ts";
import { estRetenu, statutMarchand } from "./marchands.ts";
import type { SourcePrix } from "./serper.ts";
import { PRODUITS_PAR_OFFRE } from "./seuils.ts";
import type { ComposantVerifie, ContenuOffreQoqa, OffreQoqa, OffreVerifiee, Preuve, ProduitQoqa, ProduitVerifie, TypeOffre, Verdict } from "./types.ts";
import { verdictComposants, verdictOffre, verdictProduit } from "./verdict.ts";
import { explorerSite, hote, pagesMarchandsSuisses, siteOfficiel, type RechercheWeb } from "./web.ts";

/** Résultats gardés au plus par produit pour le jugement de l'IA. */
const RESULTATS_JUGES = 20;
/** Un « même produit » à moins de 40 % du prix QoQa est suspect : on le traite comme « proche ». */
const PRIX_SUSPECT = 0.4;
/** Pages de marchands lues au plus par article, quand Google Shopping ne trouve pas le même produit. */
const PAGES_PAR_ARTICLE = 3;
/** Pages lues au plus sur le site officiel d'un établissement. */
const PAGES_PAR_ETABLISSEMENT = 6;

export function prixDuProduit(produit: ProduitQoqa): { prix: number | null; barre: number | null } {
  const variante = varianteComparee(produit);
  const barres = produit.variants.map((v) => v.regular_price).filter((p): p is number => p !== null);
  return { prix: variante?.price ?? null, barre: barres.length > 0 ? Math.min(...barres) : null };
}

function blanc(reserve: string): Verdict {
  return { couleur: "blanc", confiance: null, reference: null, ecart: null, reserves: [reserve] };
}

function produitBlanc(produit: ProduitQoqa, type: TypeOffre, verdict?: Verdict): ProduitVerifie {
  const { prix, barre } = prixDuProduit(produit);
  return {
    id: produit.id,
    nom: produit.name ?? "Produit",
    prixQoqa: prix,
    prixBarreQoqa: barre,
    requete: null,
    preuves: [],
    ecartes: 0,
    verdict: verdict ?? verdictProduit(type, prix, []),
  };
}

export interface Outils {
  source: SourcePrix;
  juge: Juge;
  /** Recherche web et lecture des pages (D-011) ; sans elles, Google Shopping seul. */
  web?: RechercheWeb;
  lecteur?: Lecteur;
}

function suspect(preuve: Preuve, prixUnitaireQoqa: number | null): Preuve {
  if (preuve.correspondance !== "meme" || prixUnitaireQoqa === null || preuve.prix >= prixUnitaireQoqa * PRIX_SUSPECT) return preuve;
  return { ...preuve, correspondance: "proche", raison: `Prix très inférieur à celui de QoQa : à vérifier. ${preuve.raison}` };
}

async function lirePages(urls: string[], lecteur: Lecteur): Promise<Page[]> {
  const pages: Page[] = [];
  for (const u of urls) {
    const p = await lecteur.lire(u);
    if (p) pages.push(p);
  }
  return pages;
}

/** Prix d'un article : Google Shopping d'abord ; s'il ne trouve pas le même produit, les pages des marchands suisses. */
async function prixComposant(c: Composant, prixUnitaireQoqa: number | null, marque: string | null, outils: Outils): Promise<ComposantVerifie> {
  const resultats = await outils.source.chercher(c.requete);
  const vus = new Set<string>();
  const retenus = resultats
    .filter((r) => estRetenu(r.marchand, marque))
    .filter((r) => {
      // Une même annonce revient parfois plusieurs fois : on la garde une fois.
      const cle = `${r.marchand.toLowerCase()}|${r.titre.toLowerCase()}|${r.prix}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    })
    .slice(0, RESULTATS_JUGES);
  const jugements = await outils.juge.juger(c.description, retenus);
  const volume = contenance(c.description);
  const preuves: Preuve[] = [];
  for (const j of jugements) {
    if (j.correspondance === "autre") continue;
    const r = retenus[j.index];
    let preuve: Preuve = { ...r, officiel: statutMarchand(r.marchand) !== "suisse", correspondance: j.correspondance, raison: j.raison, source: "shopping" };
    // Un vin ou un spiritueux sans contenance dans le titre peut être une demi-bouteille ou un magnum : pas une référence.
    const volumeTitre = contenance(r.titre);
    if (volume !== null && preuve.correspondance === "meme" && (volumeTitre === null || Math.abs(volumeTitre - volume) > 1)) {
      preuve = { ...preuve, correspondance: "proche", raison: `Contenance ${volumeTitre === null ? "non indiquée" : "différente"} chez le marchand. ${j.raison}` };
    }
    preuves.push(suspect(preuve, prixUnitaireQoqa));
  }
  let ecartes = resultats.length - preuves.length;

  if (!preuves.some((p) => p.correspondance === "meme") && outils.web && outils.lecteur && outils.juge.lirePrix) {
    const urls = pagesMarchandsSuisses(await outils.web.chercher(c.description), PAGES_PAR_ARTICLE);
    const pages = await lirePages(urls, outils.lecteur);
    const lus = await outils.juge.lirePrix([{ description: c.description, unite: c.unite }], pages, null);
    const deja = new Set<string>();
    for (const lu of lus) {
      if (lu.correspondance === "autre") continue;
      const page = pages[lu.page];
      const marchand = hote(page.url);
      const prix = Math.round((lu.prix / lu.unites) * 100) / 100;
      if (deja.has(`${marchand}|${prix}`)) continue;
      deja.add(`${marchand}|${prix}`);
      const raison = lu.unites > 1 ? `${lu.prix} CHF les ${lu.unites}. ${lu.raison}` : lu.raison;
      preuves.push(suspect({ titre: lu.titre || c.description, marchand, prix, lien: page.url, correspondance: lu.correspondance, raison, source: "web", citation: lu.citation, unitesPrix: lu.unites }, prixUnitaireQoqa));
    }
    ecartes += Math.max(0, urls.length - lus.length);
  }
  preuves.sort((x, y) => x.prix - y.prix);
  return { description: c.description, quantite: c.quantite, unite: c.unite, requete: c.requete, preuves, ecartes };
}

/** Un produit de marque ou de producteur : la variante comparée, découpée en articles (D-011). */
async function verifierProduit(
  produit: ProduitQoqa,
  type: TypeOffre,
  a: { composants: Composant[]; bonus: string | null },
  marque: string | null,
  outils: Outils,
  cache: Map<string, Promise<ComposantVerifie>>,
  nomOffre: string,
): Promise<ProduitVerifie> {
  const variante = varianteComparee(produit);
  const { prix, barre } = prixDuProduit(produit);
  const unites = a.composants.reduce((s, c) => s + c.quantite, 0);
  const prixUnitaire = prix === null ? null : prix / unites;
  const composants: ComposantVerifie[] = [];
  for (const c of a.composants) {
    // Un article présent dans plusieurs produits (bouteille seule et dégustation) n'est cherché qu'une fois.
    const cle = `${c.requete.toLowerCase()}|${c.description.toLowerCase()}`;
    if (!cache.has(cle)) cache.set(cle, prixComposant(c, prixUnitaire, marque, outils));
    const trouve = await (cache.get(cle) as Promise<ComposantVerifie>);
    // Un prix par caisse plus grande que ce que vend QoQa (6 bouteilles contre 3) n'est pas le même achat.
    const preuves = trouve.preuves.map((x) =>
      (x.unitesPrix ?? 1) > c.quantite && x.correspondance === "meme"
        ? { ...x, correspondance: "proche" as const, raison: `Prix par lot de ${x.unitesPrix}, plus grand que celui de QoQa. ${x.raison}` }
        : x,
    );
    composants.push({ ...trouve, preuves, quantite: c.quantite, unite: c.unite });
  }
  const simple = composants.length === 1 && composants[0].quantite === 1;
  return {
    id: produit.id,
    nom: produit.name?.trim() || nomOffre,
    prixQoqa: prix,
    prixBarreQoqa: barre,
    variante: variante?.name ?? null,
    requete: simple ? composants[0].requete : null,
    bonus: a.bonus,
    preuves: simple ? composants[0].preuves : [],
    ecartes: composants.reduce((s, c) => s + c.ecartes, 0),
    composants,
    verdict: verdictComposants(type, prix, composants, a.bonus),
  };
}

const RAISON_AUTRE = "Forfait avec voyage, billets ou spectacle : comparaison pas encore en service.";

/** Une expérience : la même prestation sur le site officiel de l'établissement, et les avantages QoQa valorisés (D-011). */
async function verifierExperience(offre: ContenuOffreQoqa, outils: Outils): Promise<{ produits: ProduitVerifie[]; nonVerifies: number }> {
  const sansMethode = () => ({ produits: offre.products.slice(0, PRODUITS_PAR_OFFRE).map((p) => produitBlanc(p, "experience")), nonVerifies: Math.max(0, offre.products.length - PRODUITS_PAR_OFFRE) });
  if (!outils.web || !outils.lecteur || !outils.juge.analyserExperience || !outils.juge.lirePrix) return sansMethode();

  const ex: AnalyseExperience = await outils.juge.analyserExperience(offre);
  if (ex.prestations.length === 0) {
    const raison = ex.genre === "autre" ? RAISON_AUTRE : "Aucune prestation à comparer n'a été reconnue dans l'offre.";
    return { produits: offre.products.slice(0, PRODUITS_PAR_OFFRE).map((p) => produitBlanc(p, "experience", blanc(raison))), nonVerifies: Math.max(0, offre.products.length - PRODUITS_PAR_OFFRE) };
  }

  const site = siteOfficiel(await outils.web.chercher(ex.requete ?? ex.etablissement ?? offre.name));
  const pages = site ? await explorerSite(site.lien, outils.lecteur, PAGES_PAR_ETABLISSEMENT) : [];

  // Chaque élément à chercher une seule fois, même s'il revient dans plusieurs variantes.
  const articles: { description: string; unite: string | null }[] = [];
  const indexArticle = new Map<string, number>();
  for (const p of ex.prestations) {
    for (const e of p.elements) {
      const cle = `${e.libelle.toLowerCase()}|${e.unite ?? ""}`;
      if (e.valeur === null && !indexArticle.has(cle)) {
        indexArticle.set(cle, articles.length);
        articles.push({ description: e.libelle, unite: e.unite });
      }
    }
  }
  const lus = pages.length > 0 && articles.length > 0 ? await outils.juge.lirePrix(articles, pages, ex.etablissement) : [];

  const produits: ProduitVerifie[] = [];
  for (const p of ex.prestations) {
    const produit = offre.products.find((x) => x.id === p.produit) as ProduitQoqa;
    const variante = produit.variants.find((v) => v.id === p.variante);
    if (!variante) continue;
    const composants: ComposantVerifie[] = p.elements.map((e) => {
      if (e.valeur !== null) {
        const preuve: Preuve = { titre: "Valeur indiquée dans l'offre", marchand: "QoQa", prix: e.valeur, lien: null, correspondance: "meme", raison: "Crédit ou bon en francs compris dans l'offre, compté à sa valeur.", source: "qoqa" };
        return { description: e.libelle, quantite: e.quantite, unite: e.unite, requete: null, preuves: [preuve], ecartes: 0 };
      }
      const i = indexArticle.get(`${e.libelle.toLowerCase()}|${e.unite ?? ""}`) as number;
      const preuves: Preuve[] = lus
        .filter((l) => l.article === i && l.correspondance !== "autre")
        .map((l) => ({
          titre: l.titre || e.libelle,
          marchand: hote(pages[l.page].url),
          prix: Math.round((l.prix / l.unites) * 100) / 100,
          lien: pages[l.page].url,
          correspondance: l.correspondance,
          raison: l.raison,
          source: "site" as const,
          citation: l.citation,
        }))
        .sort((x, y) => x.prix - y.prix);
      return { description: e.libelle, quantite: e.quantite, unite: e.unite, requete: ex.requete, preuves, ecartes: 0 };
    });
    let verdict = verdictComposants("experience", variante.price, composants);
    if (pages.length === 0) {
      verdict = blanc(site ? `Le site ${hote(site.lien)} n'a pas pu être lu (fermé aux robots ou illisible).` : "Site officiel de l'établissement introuvable.");
    } else if (verdict.couleur === "blanc" && ex.genre === "hotel") {
      verdict = { ...verdict, reserves: [...verdict.reserves, "Le prix d'une nuitée dépend de la date : le site officiel n'affiche pas de tarif fixe lisible."] };
    }
    produits.push({
      id: `${produit.id}-${variante.id}`,
      nom: produit.name?.trim() || offre.name,
      prixQoqa: variante.price,
      prixBarreQoqa: variante.regular_price,
      variante: variante.name,
      requete: null,
      preuves: [],
      ecartes: 0,
      composants,
      verdict,
    });
  }
  const couverts = new Set(ex.prestations.map((p) => p.produit));
  return { produits, nonVerifies: offre.products.filter((p) => !couverts.has(p.id)).length };
}

export async function verifierOffre(offre: ContenuOffreQoqa, outils: Outils, maintenant: Date): Promise<OffreVerifiee> {
  const selection = offre.products.slice(0, PRODUITS_PAR_OFFRE);
  let type: TypeOffre = "experience";
  let analyse: Awaited<ReturnType<Juge["analyser"]>> = { type, marque: null, produits: [] };
  if (offre.universe !== "Expériences") {
    analyse = await outils.juge.analyser(offre, selection);
    type = analyse.type;
  }

  let produits: ProduitVerifie[] = [];
  let nonVerifies = Math.max(0, offre.products.length - selection.length);
  if (type === "experience") {
    ({ produits, nonVerifies } = await verifierExperience(offre, outils));
  } else {
    const cache = new Map<string, Promise<ComposantVerifie>>();
    for (const produit of selection) {
      const a = analyse.produits.find((p) => p.id === produit.id);
      if (type !== "marque" && type !== "producteur") {
        produits.push(produitBlanc(produit, "non_comparable"));
        continue;
      }
      if (!a) {
        produits.push(produitBlanc(produit, type, blanc("Produit non reconnu par l'analyse de l'offre : pas de recherche de prix.")));
        continue;
      }
      produits.push(await verifierProduit(produit, type, a, analyse.marque, outils, cache, offre.name));
    }
  }

  return {
    id: offre.id,
    titre: offre.name,
    univers: offre.universe,
    lien: offre.url,
    prixMin: offre.price_range_min,
    prixMax: offre.price_range_max,
    debut: offre.started_at,
    fin: offre.ends_at,
    type,
    produits,
    produitsNonVerifies: nonVerifies,
    verdict: verdictOffre(produits.map((p) => p.verdict)),
    releveLe: maintenant.toISOString(),
  };
}

export interface Collecte {
  offresEnCours(): Promise<OffreQoqa[]>;
  contenuOffre(id: string): Promise<ContenuOffreQoqa>;
}

export interface BilanPassage {
  enCours: string[];
  nouvelles: OffreVerifiee[];
  erreurs: { id: string; message: string }[];
}

/**
 * Vérifie les offres en cours qui ne l'ont pas encore été.
 * Une offre en erreur n'est pas enregistrée : elle sera reprise au passage suivant.
 * Une clé refusée arrête tout le passage.
 */
export async function lancerPassage(collecte: Collecte, outils: Outils, dejaVerifiees: Set<string>, maintenant: Date): Promise<BilanPassage> {
  const offres = await collecte.offresEnCours();
  const bilan: BilanPassage = { enCours: offres.map((o) => o.id), nouvelles: [], erreurs: [] };
  for (const offre of offres) {
    if (dejaVerifiees.has(offre.id)) continue;
    try {
      const contenu = await collecte.contenuOffre(offre.id);
      bilan.nouvelles.push(await verifierOffre(contenu, outils, maintenant));
    } catch (erreur) {
      if (erreur instanceof ErreurAcces) throw erreur;
      bilan.erreurs.push({ id: offre.id, message: (erreur as Error).message });
    }
  }
  return bilan;
}
