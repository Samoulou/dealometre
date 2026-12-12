// Le passage : collecte, prix de référence, verdict (plans : docs/plans/mvp.md, docs/plans/verification-approfondie.md).
import { ErreurAcces } from "./http.ts";
import { datesDeSejour, lireValidite, memeEtablissement, plusJours, type SourceHotels, type TarifHotel } from "./hotels.ts";
import { CONSIGNE_CHAMBRE, contenance, varianteComparee, type AnalyseExperience, type Composant, type ElementPrestation, type Juge } from "./ia.ts";
import type { Lecteur, Page } from "./lecteur.ts";
import { estRetenu, societe, statutMarchand } from "./marchands.ts";
import type { SourcePrix } from "./serper.ts";
import { PRODUITS_PAR_OFFRE, SEUIL_VERT } from "./seuils.ts";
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
  /** Prix d'une nuitée à une date (D-013) ; sans elle, un hôtel se compare au seul site officiel. */
  hotels?: SourceHotels;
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

/** Nom QoQa du produit, raccourci, précédé de la marque : « Leki Gants de ski Hevon Zero ». */
export function requeteSecours(nom: string | null, marque: string | null): string | null {
  if (!nom) return null;
  const court = nom.split(/\s[–—-]\s|[,(|]/)[0].trim();
  if (court.length < 3) return null;
  const avecMarque = marque && !court.toLowerCase().includes(marque.toLowerCase()) ? `${marque} ${court}` : court;
  return avecMarque.split(/\s+/).slice(0, 7).join(" ");
}

/** La marque elle-même vend-elle ? Son prix public n'est pas un prix de marché (D-007). */
function estBoutiqueMarque(marchand: string, marque: string | null): boolean {
  if (statutMarchand(marchand) !== "suisse") return true;
  if (!marque || marque.trim().length < 3) return false;
  const n = marchand.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
  const m = marque.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return ` ${n} `.includes(` ${m} `);
}

/** Résultats Google Shopping d'une requête, jugés par l'IA. */
async function preuvesShopping(requete: string, c: Composant, prixUnitaireQoqa: number | null, marque: string | null, outils: Outils): Promise<{ preuves: Preuve[]; ecartes: number }> {
  const resultats = await outils.source.chercher(requete);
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
    let preuve: Preuve = { ...r, officiel: estBoutiqueMarque(r.marchand, marque), correspondance: j.correspondance, raison: j.raison, source: "shopping" };
    // Un vin ou un spiritueux sans contenance dans le titre peut être une demi-bouteille ou un magnum : pas une référence.
    const volumeTitre = contenance(r.titre);
    if (volume !== null && preuve.correspondance === "meme" && (volumeTitre === null || Math.abs(volumeTitre - volume) > 1)) {
      preuve = { ...preuve, correspondance: "proche", raison: `Contenance ${volumeTitre === null ? "non indiquée" : "différente"} chez le marchand. ${j.raison}` };
    }
    preuves.push(suspect(preuve, prixUnitaireQoqa));
  }
  return { preuves, ecartes: resultats.length - preuves.length };
}

/**
 * Prix d'un article : Google Shopping d'abord, puis une deuxième requête avec le nom QoQa
 * (« Leki Hevon Zero » trouve des bâtons, « Leki Gants de ski Hevon Zero » des gants) ;
 * enfin les pages des marchands suisses, si rien n'est trouvé ou si un seul vendeur ferait une vraie affaire.
 */
async function prixComposant(c: Composant, prixUnitaireQoqa: number | null, marque: string | null, outils: Outils, secours: string | null = null): Promise<ComposantVerifie> {
  let { preuves, ecartes } = await preuvesShopping(c.requete, c, prixUnitaireQoqa, marque, outils);
  let requete = c.requete;
  const memes = () => preuves.filter((p) => p.correspondance === "meme");
  if (memes().length === 0 && secours && secours.toLowerCase() !== c.requete.toLowerCase()) {
    const second = await preuvesShopping(secours, c, prixUnitaireQoqa, marque, outils);
    if (second.preuves.some((p) => p.correspondance === "meme")) requete = secours;
    preuves = [...preuves, ...second.preuves];
    ecartes += second.ecartes;
  }
  // Avant de dire « vraie affaire », on cherche à la contredire : un prix plus bas sur les pages des marchands suisses
  // (Google Shopping ne montre pas tous les vendeurs ; faux 🟢 du jeu de test, 11.12.2026).
  const plusBas = memes().length > 0 ? Math.min(...memes().map((p) => p.prix)) : null;
  const vraieAffaireAConfirmer = plusBas !== null && prixUnitaireQoqa !== null && prixUnitaireQoqa <= plusBas * (1 - SEUIL_VERT);

  if ((memes().length === 0 || vraieAffaireAConfirmer) && outils.web && outils.lecteur && outils.juge.lirePrix) {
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
      if (preuves.some((p) => p.correspondance === "meme" && societe(p.marchand) === societe(marchand) && Math.abs(p.prix - prix) < 0.01)) continue;
      preuves.push(suspect({ titre: lu.titre || c.description, marchand, prix, lien: page.url, officiel: estBoutiqueMarque(marchand, marque), correspondance: lu.correspondance, raison, source: "web", citation: lu.citation, unitesPrix: lu.unites }, prixUnitaireQoqa));
    }
    ecartes += Math.max(0, urls.length - lus.length);
  }
  preuves.sort((x, y) => x.prix - y.prix);
  return { description: c.description, quantite: c.quantite, unite: c.unite, requete, preuves, ecartes };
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
    const secours = a.composants.length === 1 ? requeteSecours(produit.name, marque) : null;
    if (!cache.has(cle)) cache.set(cle, prixComposant(c, prixUnitaire, marque, outils, secours));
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

/** Dates relevées par séjour, et le minimum pour conclure (référence, section 3 : « 3 ou 4 dates »). */
const DATES_PAR_SEJOUR = 4;
const DATES_MINIMUM = 3;

const estNuit = (e: ElementPrestation) => /nuit/i.test(e.unite ?? "") || /\bnuit/i.test(e.libelle);
const estPetitDejeuner = (e: ElementPrestation) => /petit[- ]?d[ée]j|breakfast/i.test(e.libelle);

/** Ce que Google Hotels a permis de chiffrer pour une variante : la chambre (petit-déjeuner compris s'il l'est) ; null sinon. */
interface Sejour {
  composant: ComposantVerifie;
  /** Éléments de l'offre couverts par ce composant (la nuit, et le petit-déjeuner s'il est compris dans le tarif). */
  couverts: ElementPrestation[];
}

/** Nombre d'adultes du bon (« pour 2 personnes ») ; 2 par défaut. */
function adultes(texte: string): number {
  const m = texte.match(/pour (\d) (?:personnes|adultes)/i);
  return m ? Math.min(4, Math.max(1, Number(m[1]))) : 2;
}

/**
 * Un séjour à l'hôtel (D-013) : la même chambre, relevée sur Google Hotels à 4 dates de la validité du bon.
 * Par date, le tarif le plus bas de la même chambre, avec ou sans petit-déjeuner comme dans l'offre.
 */
async function prixSejour(
  offre: ContenuOffreQoqa,
  produit: ProduitQoqa,
  nomVariante: string | null,
  elements: ElementPrestation[],
  etablissement: string,
  outils: Outils,
  maintenant: Date,
): Promise<{ sejour: Sejour | null; reserve: string | null }> {
  const nuit = elements.find((e) => e.valeur === null && estNuit(e));
  if (!nuit || !outils.hotels) return { sejour: null, reserve: null };
  const validite = lireValidite(produit.content_markdown ?? "") ?? lireValidite(offre.content_markdown);
  if (!validite) return { sejour: null, reserve: "Validité du bon introuvable dans l'offre : pas de dates à comparer." };
  const nuits = nuit.quantite;
  const dates = datesDeSejour(validite, nuits, maintenant, DATES_PAR_SEJOUR);
  const nombre = adultes(`${nomVariante ?? ""} ${offre.content_markdown}`);
  const avecPetitDejeuner = elements.some((e) => e.valeur === null && estPetitDejeuner(e));

  const tarifs: TarifHotel[] = [];
  let lien: string | null = null;
  for (const d of dates) {
    const releve = await outils.hotels.tarifs(etablissement, d, plusJours(d, nuits), nombre);
    if (!releve || !memeEtablissement(releve.nom, etablissement)) continue;
    lien ??= releve.lien;
    tarifs.push(...releve.tarifs);
  }
  if (tarifs.length === 0) return { sejour: null, reserve: "Google Hotels ne donne pas de tarif par chambre pour cet établissement." };

  // L'IA dit quelles chambres sont la même que celle du bon, une fois pour toutes les dates.
  // Une chambre par site de réservation : chacun la nomme à sa façon (« Terrace Room » devient « Terrasse » chez l'un,
  // « Chambre, terrasse » chez l'autre). L'IA voit toutes les chambres d'un même site, triées par prix, pour s'y retrouver.
  const cle = (t: TarifHotel) => `${t.source}|${t.chambre}`;
  const chambres = [...new Map(tarifs.map((t) => [cle(t), t])).values()]
    .map((t) => ({ source: t.source, chambre: t.chambre, prix: Math.min(...tarifs.filter((x) => cle(x) === cle(t)).map((x) => x.prix)) }))
    .sort((a, b) => a.source.localeCompare(b.source) || a.prix - b.prix);
  const jugements = await outils.juge.juger(
    `Chambre « ${nuit.libelle} » de l'hôtel ${etablissement}, pour ${nombre} adultes`,
    chambres.map((c) => ({ titre: `chambre « ${c.chambre} »`, marchand: c.source, prix: c.prix, lien: null })),
    CONSIGNE_CHAMBRE,
  );
  const memes = new Set(jugements.filter((j) => j.correspondance === "meme").map((j) => `${chambres[j.index].source}|${chambres[j.index].chambre}`));

  const preuves: Preuve[] = [];
  for (const d of dates) {
    const candidats = tarifs.filter((t) => t.arrivee === d && memes.has(cle(t)) && t.petitDejeuner === avecPetitDejeuner);
    if (candidats.length === 0) continue;
    const t = candidats.reduce((a, b) => (b.prix < a.prix ? b : a));
    const jour = new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-CH", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    preuves.push({
      titre: `${t.chambre}, ${nombre} adultes, arrivée le ${jour}${avecPetitDejeuner ? ", petit-déjeuner compris" : ""}${t.annulable ? "" : ", non remboursable"}`,
      marchand: t.source,
      prix: Math.round((t.prix / nuits) * 100) / 100,
      lien,
      correspondance: "meme",
      raison: "Même chambre selon l'IA ; tarif le plus bas du jour sur Google Hotels.",
      source: "hotel",
      date: d,
    });
  }
  if (preuves.length < DATES_MINIMUM) {
    return { sejour: null, reserve: `Prix de la même chambre trouvé pour ${preuves.length} date(s) sur ${dates.length} : pas assez pour conclure.` };
  }
  const couverts = elements.filter((e) => e === nuit || (avecPetitDejeuner && e.valeur === null && estPetitDejeuner(e)));
  return {
    sejour: {
      composant: {
        description: `${nuit.libelle}${avecPetitDejeuner ? `, petit-déjeuner compris pour ${nombre}` : ""}`,
        quantite: nuits,
        unite: "nuit",
        requete: etablissement,
        preuves,
        ecartes: 0,
      },
      couverts,
    },
    reserve: null,
  };
}

const RAISON_AUTRE = "Forfait avec voyage, billets ou spectacle : comparaison pas encore en service.";

/** Une expérience : la même prestation sur le site officiel de l'établissement, et les avantages QoQa valorisés (D-011). */
async function verifierExperience(offre: ContenuOffreQoqa, outils: Outils, maintenant: Date): Promise<{ produits: ProduitVerifie[]; nonVerifies: number; weekend?: string | null }> {
  const sansMethode = () => ({ produits: offre.products.slice(0, PRODUITS_PAR_OFFRE).map((p) => produitBlanc(p, "experience")), nonVerifies: Math.max(0, offre.products.length - PRODUITS_PAR_OFFRE) });
  if (!outils.web || !outils.lecteur || !outils.juge.analyserExperience || !outils.juge.lirePrix) return sansMethode();

  let ex: AnalyseExperience = await outils.juge.analyserExperience(offre);
  // L'analyse n'est pas toujours stable (Six Senses, 11.12.2026) : une seconde lecture si rien n'est reconnu.
  if (ex.prestations.length === 0 && ex.genre !== "autre") ex = await outils.juge.analyserExperience(offre, true);
  if (ex.prestations.length === 0) {
    const raison = ex.genre === "autre" ? RAISON_AUTRE : "Aucune prestation à comparer n'a été reconnue dans l'offre.";
    return { produits: offre.products.slice(0, PRODUITS_PAR_OFFRE).map((p) => produitBlanc(p, "experience", blanc(raison))), nonVerifies: Math.max(0, offre.products.length - PRODUITS_PAR_OFFRE) };
  }

  // Un hôtel : la chambre d'abord sur Google Hotels, à plusieurs dates (D-013).
  const sejours = new Map<string, { sejour: Sejour | null; reserve: string | null }>();
  if (ex.genre === "hotel" && outils.hotels && ex.etablissement) {
    for (const p of ex.prestations) {
      const produit = offre.products.find((x) => x.id === p.produit) as ProduitQoqa;
      const variante = produit.variants.find((v) => v.id === p.variante);
      sejours.set(p.variante, await prixSejour(offre, produit, variante?.name ?? null, p.elements, ex.etablissement, outils, maintenant));
    }
  }
  const couvert = (variante: string, e: ElementPrestation) => sejours.get(variante)?.sejour?.couverts.includes(e) ?? false;
  const resteAChercher = sejours.size === 0 || ex.prestations.some((p) => p.elements.some((e) => e.valeur === null && !couvert(p.variante, e)));

  const resultatsSite = resteAChercher ? await outils.web.chercher(ex.requete ?? ex.etablissement ?? offre.name) : [];
  const site = siteOfficiel(resultatsSite);
  const memeSite = site ? resultatsSite.map((r) => r.lien).filter((u) => u !== site.lien && hote(u) === hote(site.lien)) : [];
  const pages = site ? await explorerSite(site.lien, outils.lecteur, PAGES_PAR_ETABLISSEMENT, memeSite) : [];

  // Chaque élément à chercher une seule fois, même s'il revient dans plusieurs variantes.
  const articles: { description: string; unite: string | null }[] = [];
  const indexArticle = new Map<string, number>();
  for (const p of ex.prestations) {
    for (const e of p.elements) {
      const cle = `${e.libelle.toLowerCase()}|${e.unite ?? ""}`;
      if (e.valeur === null && !couvert(p.variante, e) && !indexArticle.has(cle)) {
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
    const sejour = sejours.get(p.variante);
    const composantElement = (e: ElementPrestation): ComposantVerifie => {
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
    };
    const composants: ComposantVerifie[] = [
      ...(sejour?.sejour ? [sejour.sejour.composant] : []),
      ...p.elements.filter((x) => !couvert(p.variante, x)).map(composantElement),
    ];
    let verdict = verdictComposants("experience", variante.price, composants);
    const conditions = ex.conditions && ex.conditions.length > 0 ? `Conditions du bon : ${ex.conditions.join(" ; ")}.` : null;
    if (pages.length === 0 && !sejour?.sejour) {
      verdict = blanc(site ? `Le site ${hote(site.lien)} n'a pas pu être lu (fermé aux robots ou illisible).` : "Site officiel de l'établissement introuvable.");
      if (sejour?.reserve) verdict.reserves.push(sejour.reserve);
    } else if (verdict.couleur === "blanc" && ex.genre === "hotel" && !sejour?.sejour) {
      const pourquoi = sejour?.reserve ?? "Le prix d'une nuitée dépend de la date : le site officiel n'affiche pas de tarif fixe lisible.";
      verdict = { ...verdict, reserves: [...verdict.reserves, pourquoi] };
    }
    if (conditions) verdict = { ...verdict, reserves: [...verdict.reserves, conditions] };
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
  return { produits, nonVerifies: offre.products.filter((p) => !couverts.has(p.id)).length, weekend: ex.weekend ?? null };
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
  let weekend: string | null | undefined;
  if (type === "experience") {
    ({ produits, nonVerifies, weekend } = await verifierExperience(offre, outils, maintenant));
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
    ...(weekend ? { weekend } : {}),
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
